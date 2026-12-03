import { describe, expect, it } from 'vitest'
import { sampleDocument } from '../test/sample'
import { fromTables, toTables } from '../adapters/supabase/rows'
import { buildCvVersion } from './documentOps'
import { parseDocument } from './parse'
import { hasReaderRoute, readReaderRoute, readerLink } from './readerRoute'
import { preparationStatuses, recordSubmission, submissions } from './submissions'
import { createApplication, moveApplication } from './applications'

describe('reader version fidelity', () => {
  it('freezes presentation and posting across later changes and both storage round trips', () => {
    const initial = sampleDocument()
    const { document, versionId } = buildCvVersion(initial, initial.activeCvId, { versionId: 'frozen' })
    const original = structuredClone(document.cvs[0].versions.at(-1)!.snapshot)
    document.sections[1].name = 'Changed heading'
    document.cvs[0].templateId = 'timeline'
    document.cvs[0].fontSize = 14
    document.cvs[0].enabledSections = []
    document.cvs[0].posting = 'Different opportunity'
    for (const loaded of [parseDocument(JSON.parse(JSON.stringify(document))), fromTables(toTables(document))]) {
      const snapshot = loaded.cvs[0].versions.find((version) => version.id === versionId)!.snapshot
      expect(snapshot).toEqual(original)
      expect(snapshot.presentation!.enabledSections.length).toBeGreaterThan(0)
      expect(snapshot.presentation!.sections.find((section) => section.id === 'experience')!.name).toBe('Experiencia laboral')
    }
  })

  it('leaves legacy snapshots explicitly without frozen presentation', () => {
    const doc = fromTables(toTables(sampleDocument()))
    expect(doc.cvs[0].versions.find((version) => version.id === 'v-1')!.snapshot.presentation).toBeUndefined()
  })
})

describe('actual submissions', () => {
  it('records the exact version independently from future builds, survives storage and is idempotent', () => {
    const base = sampleDocument()
    const created = createApplication({ company: 'NewCo', title: 'Engineer' }, base.applicationStatuses)
    const doc = { ...base, applications: [...base.applications, created] }
    const sent = { cvId: doc.cvs[0].id, versionId: 'v-1', sentOn: '2026-11-27' }
    const recorded = recordSubmission(doc, created.id, sent)
    expect(recorded.applications.find((item) => item.id === created.id)).toMatchObject({ statusId: 'sent', appliedOn: '2026-11-27' })
    expect(recordSubmission(recorded, created.id, sent)).toBe(recorded)
    const rebuilt = buildCvVersion(recorded, sent.cvId).document
    const roundtrip = fromTables(toTables(rebuilt))
    expect(submissions(roundtrip.applications.find((item) => item.id === created.id)!)).toEqual([sent])
    expect(roundtrip.cvs[0].versions.at(-1)!.id).not.toBe(sent.versionId)
  })

  it('does not move an interview backwards when logging a past submission', () => {
    const doc = sampleDocument()
    const application = doc.applications[0]
    const next = recordSubmission(doc, application.id, { cvId: doc.cvs[0].id, versionId: 'v-1', sentOn: '2026-01-02' })
    expect(next.applications[0].statusId).toBe(application.statusId)
  })

  it('rejects missing versions, placeholders and invalid calendar dates', () => {
    const doc = sampleDocument()
    const sent = { cvId: doc.cvs[0].id, versionId: 'v-1', sentOn: '2026-02-30' }
    expect(() => recordSubmission(doc, doc.applications[0].id, sent)).toThrow(/fecha/)
    expect(() => recordSubmission(doc, doc.applications[0].id, { ...sent, sentOn: '2026-02-20', versionId: 'latest' })).toThrow(/versión/)
    const placeholder = doc.cvs[0].versions.find((version) => version.snapshot.placeholder)!
    expect(() => recordSubmission(doc, doc.applications[0].id, { ...sent, sentOn: '2026-02-20', versionId: placeholder.id })).toThrow(/versión/)
  })

  it('adds preparation to legacy pipelines without relabeling historical applications', () => {
    const doc = sampleDocument()
    const old = doc.applicationStatuses.filter((status) => status.kind !== 'preparation')
    const historical = moveApplication(doc.applications[0], 'sent')
    const statuses = preparationStatuses(old)
    expect(createApplication({ company: 'New', title: 'Role' }, statuses).statusId).toBe('preparing')
    expect(historical.statusId).toBe('sent')
    expect(preparationStatuses(statuses)).toBe(statuses)
  })
})

describe('links from the assistant', () => {
  it('keeps the landing and workspace distinct while accepting legacy application links', () => {
    expect(hasReaderRoute('')).toBe(false)
    expect(hasReaderRoute('?application=abc')).toBe(true)
    expect(hasReaderRoute(new URL(readerLink({ view: 'cvs' }, 'https://resume.example')).search)).toBe(true)
  })

  it('round trips exact entities and versions, including reserved characters', () => {
    const route = { view: 'cvs' as const, cvId: 'cv & 1', versionId: 'v/2#?' }
    expect(readReaderRoute(new URL(readerLink(route, 'https://resume.example')).search)).toEqual(route)
    const application = { view: 'applications' as const, applicationId: 'a/1' }
    expect(readReaderRoute(new URL(readerLink(application, 'https://resume.example')).search)).toEqual(application)
    expect(readReaderRoute(new URL(readerLink({ view: 'profile' }, 'https://resume.example')).search)).toEqual({ view: 'profile' })
    expect(readReaderRoute('?view=career')).toEqual({ view: 'career' })
    expect(readReaderRoute('?view=settings')).toEqual({ view: 'settings' })
    expect(readReaderRoute(new URL(readerLink({ view: 'settings' }, 'https://resume.example')).search)).toEqual({ view: 'settings' })
    expect(readReaderRoute('?view=unknown')).toEqual({ view: 'applications', applicationId: undefined })
  })
})
