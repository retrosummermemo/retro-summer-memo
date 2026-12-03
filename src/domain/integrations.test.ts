import { describe, expect, it } from 'vitest'
import { addApplicationEvent, createApplication, defaultApplicationStatuses } from './applications'
import { saveExperience } from './content'
import {
  appendCollaborationEvents,
  buildCollaborationHistory,
  collaborationStats,
  createSampleCollaborationEvents,
  normalizeIntegrationSource,
  readStoredCollaborationEvents,
} from './integrations'
import { createEmptyDocument } from './model'

describe('integrations collaboration history', () => {
  it('normalizes source identifiers across assistants and Google tools', () => {
    expect(normalizeIntegrationSource('Claude Desktop')).toBe('claude')
    expect(normalizeIntegrationSource('OpenAI MCP')).toBe('chatgpt')
    expect(normalizeIntegrationSource('xai-grok')).toBe('grok')
    expect(normalizeIntegrationSource('gmail-sync')).toBe('gmail')
    expect(normalizeIntegrationSource('Google Calendar')).toBe('calendar')
    expect(normalizeIntegrationSource('unknown', 'claude')).toBe('claude')
  })

  it('builds a unified collaboration timeline from bank updates, application emails, calendar interviews, and stored events', () => {
    const statuses = defaultApplicationStatuses()
    let doc = createEmptyDocument()

    doc = saveExperience(doc, {
      id: 'exp-1',
      text: 'Automaticé la validación de esquemas en el gateway API.',
      skills: ['TypeScript', 'OpenAPI'],
      extra: {
        reviewStatus: 'pending',
        detectedAt: '2026-11-30T15:00:00.000Z',
        source: 'claude',
        sourceContext: 'Chat en Claude · Cierre de Q4',
      },
    }).document

    let app = createApplication(
      { company: 'Stripe', title: 'Senior Frontend Engineer' },
      statuses,
      new Date('2026-11-28T10:00:00.000Z'),
    )
    app = addApplicationEvent(
      app,
      {
        kind: 'email',
        at: '2026-11-30T18:00:00.000Z',
        text: 'Recruiter confirmó paso a entrevista técnica.',
        extra: { source: 'gmail', from: 'recruiting@stripe.com', subject: 'Next steps' },
      },
      new Date('2026-11-30T18:00:00.000Z'),
    )
    app = addApplicationEvent(
      app,
      {
        kind: 'interview',
        at: '2026-12-01T14:00:00.000Z',
        text: 'System Design con el equipo Core.',
        extra: { source: 'calendar' },
      },
      new Date('2026-11-30T19:00:00.000Z'),
    )

    doc = { ...doc, applications: [app] }
    doc = appendCollaborationEvents(doc, [
      {
        id: 'sync-1',
        at: '2026-12-01T16:00:00.000Z',
        source: 'gmail',
        sourceContext: 'Revisión manual · Gmail',
        category: 'email_tracking',
        action: 'synced',
        title: 'Sincronización completada',
        summary: 'Se verificaron hilos activos.',
        status: 'applied',
      },
    ])

    const history = buildCollaborationHistory(doc)
    expect(history.length).toBeGreaterThanOrEqual(4)
    expect(history[0].id).toBe('sync-1')

    const emailEvent = history.find((item) => item.category === 'email_tracking' && item.action === 'matched')
    expect(emailEvent?.source).toBe('gmail')
    expect(emailEvent?.sourceContext).toContain('recruiting@stripe.com')
    expect(emailEvent?.target).toEqual({ kind: 'application', applicationId: app.id, label: 'Ver postulación' })

    const calendarEvent = history.find((item) => item.category === 'calendar_sync')
    expect(calendarEvent?.source).toBe('calendar')

    const careerEvent = history.find((item) => item.category === 'career_update')
    expect(careerEvent?.source).toBe('claude')
    expect(careerEvent?.status).toBe('pending')

    const stats = collaborationStats(history, new Date('2026-12-01T18:00:00.000Z'))
    expect(stats.careerUpdates).toBe(1)
    expect(stats.emailsTracked).toBe(2)
    expect(stats.bySource.gmail.count).toBe(2)
    expect(stats.bySource.claude.count).toBe(1)
    expect(stats.bySource.calendar.count).toBe(1)
  })

  it('deduplicates appended collaboration events and links sample events to existing applications', () => {
    const statuses = defaultApplicationStatuses()
    const app = createApplication({ company: 'Acme', title: 'Staff Engineer' }, statuses, new Date('2026-11-29T12:00:00.000Z'))
    let doc = { ...createEmptyDocument(), applications: [app] }

    const samples = createSampleCollaborationEvents(doc, new Date('2026-12-01T18:00:00.000Z'))
    doc = appendCollaborationEvents(doc, samples)
    doc = appendCollaborationEvents(doc, samples)

    const stored = readStoredCollaborationEvents(doc)
    expect(stored).toHaveLength(samples.length)
    expect(stored.some((item) => item.target?.kind === 'application' && item.target.applicationId === app.id)).toBe(true)
  })
})
