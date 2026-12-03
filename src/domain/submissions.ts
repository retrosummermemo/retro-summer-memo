import { moveApplication, type Application, type ApplicationStatus } from './applications'
import type { ResumeDocument } from './model'

export type Submission = { cvId: string; versionId: string; sentOn: string }

/** Each actual submission is preserved in the existing event history, independently of the draft attachment. */
export function submissions(application: Application): Submission[] {
  return application.events.flatMap((event) => {
    const data = event.extra
    return event.kind === 'sent' && typeof data?.cvId === 'string' && typeof data.versionId === 'string' && typeof data.sentOn === 'string'
      ? [{ cvId: data.cvId, versionId: data.versionId, sentOn: data.sentOn }] : []
  })
}

export function preparationStatuses(statuses: ApplicationStatus[]): ApplicationStatus[] {
  if (statuses.some((status) => status.kind === 'preparation')) return statuses
  const id = statuses.some((status) => status.id === 'preparing') ? `preparing-${crypto.randomUUID()}` : 'preparing'
  return [{ id, name: 'En preparación', color: '#8a7355', kind: 'preparation' }, ...statuses]
}

export function recordSubmission(document: ResumeDocument, applicationId: string, sent: Submission, now = new Date()): ResumeDocument {
  const application = document.applications.find((item) => item.id === applicationId)
  if (!application) throw new Error('No existe la postulación.')
  const version = document.cvs.find((cv) => cv.id === sent.cvId)?.versions.find((item) => item.id === sent.versionId)
  if (!version || version.snapshot.placeholder) throw new Error('Indicá una versión generada existente, no latest ni un borrador vacío.')
  assertValidYmd(sent.sentOn)
  if (submissions(application).some((item) => item.cvId === sent.cvId && item.versionId === sent.versionId && item.sentOn === sent.sentOn)) return document
  const { statuses, status } = ensureSentStatus(document.applicationStatuses)
  // Logging an old submission must not move an interview or a closed process backwards.
  const isPreparing = statuses.find((item) => item.id === application.statusId)?.kind === 'preparation'
  const moved = isPreparing ? moveApplication(application, status.id, '', now) : application
  const updated: Application = {
    ...moved, appliedOn: application.appliedOn || sent.sentOn, updatedAt: now.toISOString(),
    events: [...moved.events, {
      id: crypto.randomUUID(), at: now.toISOString(), kind: 'sent', statusId: moved.statusId,
      text: `Envío registrado · ${sent.sentOn}`, extra: { ...sent },
    }],
  }
  return { ...document, applicationStatuses: statuses, applications: document.applications.map((item) => item.id === applicationId ? updated : item) }
}

export type MarkSentInput = {
  sentOn: string
  cvId?: string
  versionId?: string
  channel?: string
  note?: string
}

/**
 * Records that the user actually submitted an application — with an exact CV version when selected,
 * or directly (e.g. Easy Apply / external PDF) when no tracked CV version is attached yet.
 * Moves from preparation to "CV enviado" without moving already-advanced processes backwards.
 */
export function markApplicationSent(
  document: ResumeDocument,
  applicationId: string,
  input: MarkSentInput,
  now = new Date(),
): ResumeDocument {
  assertValidYmd(input.sentOn)
  const channel = input.channel?.trim()
  const note = input.note?.trim()

  if (input.cvId && input.versionId) {
    const withSubmission = recordSubmission(
      document,
      applicationId,
      { cvId: input.cvId, versionId: input.versionId, sentOn: input.sentOn },
      now,
    )
    if (!channel && !note) return withSubmission
    return {
      ...withSubmission,
      applications: withSubmission.applications.map((item) => {
        if (item.id !== applicationId) return item
        const extra = channel ? { ...item.extra, channel } : item.extra
        const events = note
          ? [...item.events, { id: crypto.randomUUID(), at: now.toISOString(), kind: 'note' as const, statusId: item.statusId, text: note }]
          : item.events
        return { ...item, ...(extra ? { extra } : {}), events, updatedAt: now.toISOString() }
      }),
    }
  }

  const application = document.applications.find((item) => item.id === applicationId)
  if (!application) throw new Error('No existe la postulación.')
  const { statuses, status } = ensureSentStatus(document.applicationStatuses)
  const isPreparing = statuses.find((item) => item.id === application.statusId)?.kind === 'preparation'
  const moved = isPreparing ? moveApplication(application, status.id, '', now) : application
  const at = now.toISOString()
  const sentText = channel ? `Envío registrado por ${channel} · ${input.sentOn}` : `Envío registrado · ${input.sentOn}`
  const extra = channel ? { ...moved.extra, channel } : moved.extra
  const addedEvents = [
    {
      id: crypto.randomUUID(),
      at,
      kind: 'sent' as const,
      statusId: moved.statusId,
      text: sentText,
      extra: { sentOn: input.sentOn, ...(channel ? { channel } : {}) },
    },
    ...(note ? [{ id: crypto.randomUUID(), at, kind: 'note' as const, statusId: moved.statusId, text: note }] : []),
  ]
  const updated: Application = {
    ...moved,
    appliedOn: moved.appliedOn || input.sentOn,
    ...(extra ? { extra } : {}),
    updatedAt: at,
    events: [...moved.events, ...addedEvents],
  }
  return {
    ...document,
    applicationStatuses: statuses,
    applications: document.applications.map((item) => (item.id === applicationId ? updated : item)),
  }
}

function assertValidYmd(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new Error('Indicá la fecha real de envío en formato YYYY-MM-DD.')
  }
}

function ensureSentStatus(statuses: ApplicationStatus[]): { statuses: ApplicationStatus[]; status: ApplicationStatus } {
  const existing = statuses.find((item) => item.id === 'sent' && item.kind === 'active')
    ?? statuses.find((item) => item.kind === 'active')
  if (existing) return { statuses, status: existing }
  const created: ApplicationStatus = { id: `sent-${crypto.randomUUID()}`, name: 'CV enviado', color: '#6e7781', kind: 'active' }
  return { statuses: [...statuses, created], status: created }
}
