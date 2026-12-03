import { describe, expect, it } from 'vitest'
import { sampleDocument } from '../test/sample'
import {
  applicationChannel,
  buildStagePrompt,
  companionNudge,
  companionStats,
  formatEventCountdown,
  looksLikeUrl,
  nextPipelineStage,
  partitionPipeline,
  stageHistory,
} from './applicationCompanion'
import { sourceFromUrl } from './applicationFilters'
import {
  addApplicationEvent,
  createApplication,
  defaultApplicationStatuses,
  moveApplication,
  removeApplicationNote,
} from './applications'
import { markApplicationSent, submissions } from './submissions'

const statuses = defaultApplicationStatuses()
const at = (iso: string) => new Date(iso)

describe('sourceFromUrl & looksLikeUrl', () => {
  it('identifies well-known job boards and falls back to domain', () => {
    expect(sourceFromUrl('https://www.linkedin.com/jobs/view/4012345678')).toBe('LinkedIn')
    expect(sourceFromUrl('https://boards.greenhouse.io/acme/jobs/123')).toBe('Greenhouse')
    expect(sourceFromUrl('https://jobs.lever.co/acme/abc')).toBe('Lever')
    expect(sourceFromUrl('https://jobs.ashbyhq.com/acme/abc')).toBe('Ashby')
    expect(sourceFromUrl('https://www.getonbrd.com/jobs/programming-backend')).toBe('Get on Board')
    expect(sourceFromUrl('https://careers.mercadolibre.com/job/123')).toBe('Mercadolibre')
    expect(sourceFromUrl('')).toBe('')
  })

  it('detects URLs pasted into search without false positives on regular words', () => {
    expect(looksLikeUrl('https://www.linkedin.com/jobs/view/123')).toBe(true)
    expect(looksLikeUrl('jobs.lever.co/acme/abc')).toBe(true)
    expect(looksLikeUrl('senior backend')).toBe(false)
    expect(looksLikeUrl('acme.com')).toBe(false)
  })
})

describe('addApplicationEvent & removeApplicationNote', () => {
  it('adds typed future/past events sorted chronologically and keeps sent events immutable', () => {
    let app = createApplication({ company: 'Acme', title: 'Backend' }, statuses, at('2026-11-01T10:00:00.000Z'))
    app = addApplicationEvent(app, { kind: 'interview', at: '2026-11-10T15:00:00.000Z', text: 'Técnica con equipo' }, at('2026-11-02T10:00:00.000Z'))
    app = addApplicationEvent(app, { kind: 'call', at: '2026-11-05T13:00:00.000Z', text: 'Screening RRHH' }, at('2026-11-02T11:00:00.000Z'))

    expect(app.events.map((event) => event.kind)).toEqual(['status', 'call', 'interview'])
    const callId = app.events[1].id
    const removed = removeApplicationNote(app, callId, at('2026-11-03T10:00:00.000Z'))
    expect(removed.events.map((event) => event.kind)).toEqual(['status', 'interview'])
  })
})

describe('markApplicationSent', () => {
  it('marks an application as sent with a CV version and records channel', () => {
    const doc = sampleDocument()
    const preparing = createApplication({ company: 'Linear', title: 'Staff Engineer' }, doc.applicationStatuses, at('2026-11-20T10:00:00.000Z'))
    const withApp = { ...doc, applications: [...doc.applications, preparing] }

    const next = markApplicationSent(
      withApp,
      preparing.id,
      { sentOn: '2026-11-21', cvId: doc.cvs[0].id, versionId: 'v-1', channel: 'Ashby', note: 'Enviado con carta breve' },
      at('2026-11-21T14:00:00.000Z'),
    )
    const updated = next.applications.find((item) => item.id === preparing.id)!
    expect(updated.statusId).toBe('sent')
    expect(updated.appliedOn).toBe('2026-11-21')
    expect(applicationChannel(updated)).toBe('Ashby')
    expect(submissions(updated)).toEqual([{ cvId: doc.cvs[0].id, versionId: 'v-1', sentOn: '2026-11-21' }])
    expect(updated.events.some((event) => event.kind === 'note' && event.text === 'Enviado con carta breve')).toBe(true)
  })

  it('marks an application as sent without a tracked CV version and protects sent events from deletion', () => {
    const doc = sampleDocument()
    const preparing = createApplication({ company: 'Vercel', title: 'Frontend Engineer' }, doc.applicationStatuses, at('2026-11-20T10:00:00.000Z'))
    const withApp = { ...doc, applications: [...doc.applications, preparing] }

    const next = markApplicationSent(
      withApp,
      preparing.id,
      { sentOn: '2026-11-22', channel: 'LinkedIn Easy Apply' },
      at('2026-11-22T12:00:00.000Z'),
    )
    const updated = next.applications.find((item) => item.id === preparing.id)!
    expect(updated.statusId).toBe('sent')
    expect(updated.appliedOn).toBe('2026-11-22')
    expect(applicationChannel(updated)).toBe('LinkedIn Easy Apply')
    const sentEvent = updated.events.find((event) => event.kind === 'sent')!
    expect(sentEvent).toBeTruthy()
    expect(removeApplicationNote(updated, sentEvent.id)).toBe(updated)
  })
})

describe('companion pipeline, stats and nudges', () => {
  const now = at('2026-11-30T12:00:00.000Z')

  it('partitions pipeline into progressive journey and closing outcomes, and computes next stage', () => {
    const { journey, closing } = partitionPipeline(statuses)
    expect(journey.map((status) => status.id)).toEqual(['preparing', 'sent', 'accepted', 'hr-call', 'challenge', 'interview', 'offer'])
    expect(closing.map((status) => status.id)).toEqual(['rejected', 'withdrawn'])

    const app = createApplication({ company: 'Acme', title: 'Dev' }, statuses, at('2026-11-10T10:00:00.000Z'))
    expect(nextPipelineStage(app, statuses)?.id).toBe('sent')

    const offered = moveApplication(app, 'offer', '', at('2026-11-20T10:00:00.000Z'))
    expect(nextPipelineStage(offered, statuses)).toBeUndefined()
    expect(stageHistory(offered).has('preparing')).toBe(true)
    expect(stageHistory(offered).has('offer')).toBe(true)
  })

  it('computes funnel stats, upcoming events, and stage-aware nudges/prompts', () => {
    const prep = createApplication({ company: 'PrepCo', title: 'Backend' }, statuses, at('2026-11-29T10:00:00.000Z'))
    const stale = createApplication({ company: 'QuietCo', title: 'Fullstack', appliedOn: '2026-11-01' }, statuses, at('2026-11-01T10:00:00.000Z'))
    const interviewing = addApplicationEvent(
      moveApplication(
        createApplication({ company: 'ActiveCo', title: 'Staff Eng', appliedOn: '2026-11-15' }, statuses, at('2026-11-15T10:00:00.000Z')),
        'interview',
        '',
        at('2026-11-25T10:00:00.000Z'),
      ),
      { kind: 'interview', at: '2026-12-01T15:00:00.000Z', text: 'System design' },
      at('2026-11-26T10:00:00.000Z'),
    )
    const rejected = moveApplication(
      createApplication({ company: 'ClosedCo', title: 'Dev', appliedOn: '2026-11-05' }, statuses, at('2026-11-05T10:00:00.000Z')),
      'rejected',
      '',
      at('2026-11-12T10:00:00.000Z'),
    )

    const stats = companionStats([prep, stale, interviewing, rejected], statuses, now)
    expect(stats).toMatchObject({
      total: 4,
      preparing: 1,
      active: 2,
      interviewing: 1,
      offers: 0,
      closed: 1,
      stale: 1,
    })
    expect(stats.upcoming).toHaveLength(1)
    expect(stats.upcoming[0].application.company).toBe('ActiveCo')

    expect(companionNudge(prep, statuses, now).tone).toBe('prepare')
    expect(companionNudge(stale, statuses, now).tone).toBe('followup')
    expect(companionNudge(interviewing, statuses, now).tone).toBe('upcoming')
    expect(companionNudge(rejected, statuses, now).tone).toBe('closed')

    expect(buildStagePrompt(stale, statuses.find((s) => s.id === 'sent'), undefined, now).label).toContain('follow-up')
    expect(buildStagePrompt(interviewing, statuses.find((s) => s.id === 'interview'), undefined, now).label).toContain('entrevista')
    expect(formatEventCountdown('2026-12-01T15:00:00.000Z', now)).toContain('Mañana')
  })
})
