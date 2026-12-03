import { updateProfileInfo } from './content'
import { reviewStatus, type Experience } from './experiences'
import type { ResumeDocument } from './model'

export type IntegrationSourceId = 'chatgpt' | 'claude' | 'grok' | 'gmail' | 'calendar'

export type CollaborationCategory =
  | 'career_update'
  | 'email_tracking'
  | 'application'
  | 'calendar_sync'
  | 'cv_instance'

export type CollaborationAction =
  | 'collected'
  | 'updated'
  | 'matched'
  | 'scheduled'
  | 'approved'
  | 'dismissed'
  | 'generated'
  | 'synced'

export type CollaborationStatus = 'applied' | 'pending' | 'needs_review' | 'dismissed'

export type CollaborationTarget =
  | { kind: 'application'; applicationId: string; label: string }
  | { kind: 'updates'; experienceId?: string; label: string }
  | { kind: 'career'; label: string }
  | { kind: 'cv'; cvId: string; versionId?: string; label: string }

export type CollaborationEvent = {
  id: string
  /** ISO timestamp. */
  at: string
  source: IntegrationSourceId
  /** Human-readable provenance: chat topic, email sender + subject, calendar event… */
  sourceContext: string
  category: CollaborationCategory
  action: CollaborationAction
  title: string
  summary: string
  status: CollaborationStatus
  meta?: string[]
  target?: CollaborationTarget
}

export type SourceStats = {
  count: number
  lastAt: string
}

export type CollaborationStats = {
  total: number
  last30Days: number
  careerUpdates: number
  emailsTracked: number
  applicationsAndAgenda: number
  pendingReview: number
  bySource: Record<IntegrationSourceId, SourceStats>
}

export const INTEGRATION_SOURCES: readonly IntegrationSourceId[] = ['chatgpt', 'claude', 'grok', 'gmail', 'calendar']

export const SOURCE_META: Record<
  IntegrationSourceId,
  {
    name: string
    provider: string
    channel: string
    tracksLabel: string
    href?: string
  }
> = {
  chatgpt: {
    name: 'ChatGPT',
    provider: 'OpenAI · MCP',
    channel: 'Asistente',
    tracksLabel: 'Recolección de logros, postulaciones y CVs',
    href: 'https://chatgpt.com',
  },
  claude: {
    name: 'Claude',
    provider: 'Anthropic · MCP',
    channel: 'Asistente',
    tracksLabel: 'Updates de carrera, revisión y CVs a medida',
    href: 'https://claude.ai',
  },
  grok: {
    name: 'Grok',
    provider: 'xAI · MCP',
    channel: 'Asistente',
    tracksLabel: 'Detección rápida de logros y skills',
    href: 'https://grok.com',
  },
  gmail: {
    name: 'Gmail',
    provider: 'Google · Email',
    channel: 'Email',
    tracksLabel: 'Seguimiento de respuestas, hilos y confirmaciones',
  },
  calendar: {
    name: 'Google Calendar',
    provider: 'Google · Agenda',
    channel: 'Agenda',
    tracksLabel: 'Entrevistas, calls y recordatorios vinculados',
  },
}

export function normalizeIntegrationSource(
  value: unknown,
  fallback: IntegrationSourceId = 'chatgpt',
): IntegrationSourceId {
  if (typeof value !== 'string') return fallback
  const key = value.trim().toLocaleLowerCase()
  if (!key) return fallback
  if (key.includes('claude') || key.includes('anthropic')) return 'claude'
  if (key.includes('grok') || key.includes('xai')) return 'grok'
  if (key.includes('gmail') || key.includes('mail') || key.includes('email')) return 'gmail'
  if (key.includes('cal') || key.includes('agenda') || key.includes('meet')) return 'calendar'
  if (key.includes('chatgpt') || key.includes('openai') || key.includes('gpt')) return 'chatgpt'
  return fallback
}

export function sourceDisplayName(source: IntegrationSourceId): string {
  return SOURCE_META[source].name
}

export function actionLabel(action: CollaborationAction): string {
  switch (action) {
    case 'collected':
      return 'Recolección'
    case 'updated':
      return 'Actualización'
    case 'matched':
      return 'Seguimiento detectado'
    case 'scheduled':
      return 'Agendado'
    case 'approved':
      return 'Incorporado'
    case 'dismissed':
      return 'Descartado'
    case 'generated':
      return 'CV generado'
    case 'synced':
      return 'Sincronización'
  }
}

export function categoryLabel(category: CollaborationCategory): string {
  switch (category) {
    case 'career_update':
      return 'Update de carrera'
    case 'email_tracking':
      return 'Email'
    case 'application':
      return 'Postulación'
    case 'calendar_sync':
      return 'Agenda'
    case 'cv_instance':
      return 'Instancia de CV'
  }
}

export function statusLabel(status: CollaborationStatus): string {
  switch (status) {
    case 'applied':
      return 'Aplicado'
    case 'pending':
      return 'Por revisar'
    case 'needs_review':
      return 'Seguimiento activo'
    case 'dismissed':
      return 'Descartado'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readTarget(value: unknown): CollaborationTarget | undefined {
  if (!isRecord(value) || typeof value.kind !== 'string') return undefined
  const label = typeof value.label === 'string' && value.label.trim() ? value.label.trim() : ''
  if (value.kind === 'application' && typeof value.applicationId === 'string' && value.applicationId) {
    return { kind: 'application', applicationId: value.applicationId, label: label || 'Ver postulación' }
  }
  if (value.kind === 'updates') {
    return {
      kind: 'updates',
      ...(typeof value.experienceId === 'string' && value.experienceId ? { experienceId: value.experienceId } : {}),
      label: label || 'Revisar en Novedades',
    }
  }
  if (value.kind === 'career') {
    return { kind: 'career', label: label || 'Ver Master CV' }
  }
  if (value.kind === 'cv' && typeof value.cvId === 'string' && value.cvId) {
    return {
      kind: 'cv',
      cvId: value.cvId,
      ...(typeof value.versionId === 'string' && value.versionId ? { versionId: value.versionId } : {}),
      label: label || 'Abrir instancia',
    }
  }
  return undefined
}

const VALID_CATEGORIES = new Set<CollaborationCategory>([
  'career_update',
  'email_tracking',
  'application',
  'calendar_sync',
  'cv_instance',
])
const VALID_ACTIONS = new Set<CollaborationAction>([
  'collected',
  'updated',
  'matched',
  'scheduled',
  'approved',
  'dismissed',
  'generated',
  'synced',
])
const VALID_STATUSES = new Set<CollaborationStatus>(['applied', 'pending', 'needs_review', 'dismissed'])

export function readStoredCollaborationEvents(doc: ResumeDocument): CollaborationEvent[] {
  const raw = doc.profile.extra?.collaborationHistory
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const events: CollaborationEvent[] = []
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue
    if (typeof item.at !== 'string' || Number.isNaN(Date.parse(item.at))) continue
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    if (!title) continue
    seen.add(item.id)
    const category = VALID_CATEGORIES.has(item.category as CollaborationCategory)
      ? (item.category as CollaborationCategory)
      : 'career_update'
    const action = VALID_ACTIONS.has(item.action as CollaborationAction)
      ? (item.action as CollaborationAction)
      : 'updated'
    const status = VALID_STATUSES.has(item.status as CollaborationStatus)
      ? (item.status as CollaborationStatus)
      : 'applied'
    const meta = Array.isArray(item.meta)
      ? item.meta.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      : undefined
    const target = readTarget(item.target)
    events.push({
      id: item.id,
      at: item.at,
      source: normalizeIntegrationSource(item.source),
      sourceContext: typeof item.sourceContext === 'string' ? item.sourceContext.trim() : '',
      category,
      action,
      title,
      summary: typeof item.summary === 'string' ? item.summary.trim() : '',
      status,
      ...(meta && meta.length > 0 ? { meta } : {}),
      ...(target ? { target } : {}),
    })
  }
  return events.sort((a, b) => b.at.localeCompare(a.at))
}

export function appendCollaborationEvents(
  doc: ResumeDocument,
  incoming: CollaborationEvent[],
  maxEvents = 150,
): ResumeDocument {
  if (incoming.length === 0) return doc
  const existing = readStoredCollaborationEvents(doc)
  const byId = new Map<string, CollaborationEvent>()
  for (const event of existing) byId.set(event.id, event)
  for (const event of incoming) byId.set(event.id, event)
  const merged = [...byId.values()]
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
    .slice(0, maxEvents)
  return updateProfileInfo(doc, {
    extra: {
      ...(doc.profile.extra ?? {}),
      collaborationHistory: merged,
    },
  })
}

function bankItemProvenance(item: Experience): {
  source: IntegrationSourceId
  sourceContext: string
  at: string
  status: CollaborationStatus
  action: CollaborationAction
} | null {
  const status = reviewStatus(item)
  const detectedAt = typeof item.extra?.detectedAt === 'string' ? item.extra.detectedAt : ''
  const reviewedAt = typeof item.extra?.reviewedAt === 'string' ? item.extra.reviewedAt : ''
  const rawSource = item.extra?.source
  const hasIntegrationSignal = status === 'pending' || Boolean(detectedAt) || Boolean(reviewedAt) || typeof rawSource === 'string'
  if (!hasIntegrationSignal) return null

  const at = reviewedAt || detectedAt
  if (!at || Number.isNaN(Date.parse(at))) return null

  const source = normalizeIntegrationSource(rawSource, 'claude')
  const rawContext = typeof item.extra?.sourceContext === 'string' ? item.extra.sourceContext.trim() : ''
  const sourceContext = rawContext || `Conversación con ${sourceDisplayName(source)} (MCP)`

  if (status === 'pending') {
    return { source, sourceContext, at, status: 'pending', action: 'collected' }
  }
  if (status === 'dismissed') {
    return { source, sourceContext, at, status: 'dismissed', action: 'dismissed' }
  }
  return { source, sourceContext, at, status: 'applied', action: 'approved' }
}

/**
 * Unified collaboration timeline: combines persisted collaboration records with live signals
 * derived from Master CV updates, tracked application emails, calendar interviews, and CV versions.
 */
export function buildCollaborationHistory(doc: ResumeDocument): CollaborationEvent[] {
  const byId = new Map<string, CollaborationEvent>()

  for (const stored of readStoredCollaborationEvents(doc)) {
    byId.set(stored.id, stored)
  }

  // 1. Career updates & collected achievements (Master / Novedades)
  for (const item of doc.bank) {
    const id = `bank:${item.id}`
    if (byId.has(id)) continue
    const info = bankItemProvenance(item)
    if (!info) continue
    byId.set(id, {
      id,
      at: info.at,
      source: info.source,
      sourceContext: info.sourceContext,
      category: 'career_update',
      action: info.action,
      title:
        info.status === 'pending'
          ? 'Logro recolectado para Novedades'
          : info.status === 'dismissed'
            ? 'Novedad descartada'
            : 'Logro incorporado al Master CV',
      summary: item.text,
      status: info.status,
      ...(item.skills.length > 0 ? { meta: item.skills.slice(0, 4) } : {}),
      target:
        info.status === 'pending'
          ? { kind: 'updates', experienceId: item.id, label: 'Revisar en Novedades' }
          : { kind: 'career', label: 'Ver en Mi Perfil' },
    })
  }

  // 2. Application movements, email tracking & calendar sync
  const statusById = new Map(doc.applicationStatuses.map((status) => [status.id, status]))
  for (const app of doc.applications) {
    const appLabel = [app.company, app.title].filter(Boolean).join(' · ') || 'Postulación'
    for (const event of app.events) {
      if (!event.at || Number.isNaN(Date.parse(event.at))) continue
      const id = `app-event:${app.id}:${event.id}`
      if (byId.has(id)) continue

      const extraSource = event.extra?.source ?? app.extra?.source
      const extraContext = typeof event.extra?.sourceContext === 'string' ? event.extra.sourceContext.trim() : ''
      const statusName = statusById.get(event.statusId)?.name

      if (event.kind === 'email') {
        const sender = typeof event.extra?.from === 'string' ? event.extra.from.trim() : ''
        const subject = typeof event.extra?.subject === 'string' ? event.extra.subject.trim() : ''
        const context = extraContext || [sender && `De: ${sender}`, subject && `Asunto: ${subject}`].filter(Boolean).join(' · ') || `Hilo de email · ${app.company}`
        byId.set(id, {
          id,
          at: event.at,
          source: normalizeIntegrationSource(extraSource, 'gmail'),
          sourceContext: context,
          category: 'email_tracking',
          action: 'matched',
          title: `Email seguido · ${appLabel}`,
          summary: event.text || `Movimiento detectado en la conversación con ${app.company}.`,
          status: 'needs_review',
          meta: [statusName, 'Gmail sync'].filter((v): v is string => Boolean(v)),
          target: { kind: 'application', applicationId: app.id, label: 'Ver postulación' },
        })
        continue
      }

      if (event.kind === 'interview' || event.kind === 'call' || event.kind === 'meeting') {
        const kindTitle = event.kind === 'interview' ? 'Entrevista sincronizada' : event.kind === 'call' ? 'Call registrada' : 'Reunión sincronizada'
        byId.set(id, {
          id,
          at: event.at,
          source: normalizeIntegrationSource(extraSource, 'calendar'),
          sourceContext: extraContext || `Google Calendar · ${app.company}`,
          category: 'calendar_sync',
          action: 'scheduled',
          title: `${kindTitle} · ${appLabel}`,
          summary: event.text || `${kindTitle} vinculada al proceso en ${app.company}.`,
          status: 'applied',
          meta: [statusName, 'Agenda'].filter((v): v is string => Boolean(v)),
          target: { kind: 'application', applicationId: app.id, label: 'Ver postulación' },
        })
        continue
      }

      if (event.kind === 'status' || event.kind === 'sent') {
        const source = normalizeIntegrationSource(extraSource, 'chatgpt')
        byId.set(id, {
          id,
          at: event.at,
          source,
          sourceContext: extraContext || `${sourceDisplayName(source)} · Seguimiento de postulación`,
          category: 'application',
          action: 'updated',
          title:
            event.kind === 'sent'
              ? `Envío de CV registrado · ${appLabel}`
              : `Etapa actualizada a ${statusName || 'nuevo estado'} · ${appLabel}`,
          summary: event.text || `${app.company} pasó a ${statusName || 'una nueva etapa'}.`,
          status: 'applied',
          meta: [statusName].filter((v): v is string => Boolean(v)),
          target: { kind: 'application', applicationId: app.id, label: 'Ver postulación' },
        })
      }
    }
  }

  // 3. Tailored CV instances generated
  for (const cv of doc.cvs) {
    const cvLabel = [cv.title || cv.position || 'CV', cv.company].filter(Boolean).join(' · ')
    const source = normalizeIntegrationSource(cv.extra?.source, 'chatgpt')
    for (let index = 0; index < cv.versions.length; index += 1) {
      const version = cv.versions[index]
      if (!version.createdAt || Number.isNaN(Date.parse(version.createdAt)) || version.snapshot.placeholder) continue
      const id = `cv-version:${cv.id}:${version.id}`
      if (byId.has(id)) continue
      byId.set(id, {
        id,
        at: version.createdAt,
        source,
        sourceContext:
          typeof cv.extra?.sourceContext === 'string' && cv.extra.sourceContext.trim()
            ? cv.extra.sourceContext.trim()
            : `${sourceDisplayName(source)} · Generación de CV`,
        category: 'cv_instance',
        action: 'generated',
        title: `CV v${index + 1} generado · ${cvLabel}`,
        summary: cv.company
          ? `Versión adaptada para ${cv.position || cv.title} en ${cv.company}.`
          : `Nueva versión del CV ${cv.title || 'a medida'}.`,
        status: 'applied',
        meta: [`v${index + 1}`, cv.templateId].filter(Boolean),
        target: { kind: 'cv', cvId: cv.id, versionId: version.id, label: 'Abrir CV' },
      })
    }
  }

  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
}

export function collaborationStats(events: CollaborationEvent[], now: Date = new Date()): CollaborationStats {
  const cutoffMs = now.getTime() - 30 * 86_400_000
  const bySource: Record<IntegrationSourceId, SourceStats> = {
    chatgpt: { count: 0, lastAt: '' },
    claude: { count: 0, lastAt: '' },
    grok: { count: 0, lastAt: '' },
    gmail: { count: 0, lastAt: '' },
    calendar: { count: 0, lastAt: '' },
  }

  let last30Days = 0
  let careerUpdates = 0
  let emailsTracked = 0
  let applicationsAndAgenda = 0
  let pendingReview = 0

  for (const event of events) {
    const time = Date.parse(event.at)
    if (!Number.isNaN(time) && time >= cutoffMs) last30Days += 1
    if (event.category === 'career_update') careerUpdates += 1
    if (event.category === 'email_tracking') emailsTracked += 1
    if (event.category === 'application' || event.category === 'calendar_sync' || event.category === 'cv_instance') {
      applicationsAndAgenda += 1
    }
    if (event.status === 'pending' || event.status === 'needs_review') pendingReview += 1

    const bucket = bySource[event.source]
    bucket.count += 1
    if (!bucket.lastAt || event.at > bucket.lastAt) bucket.lastAt = event.at
  }

  return {
    total: events.length,
    last30Days,
    careerUpdates,
    emailsTracked,
    applicationsAndAgenda,
    pendingReview,
    bySource,
  }
}

/** Realistic sample activity covering career updates, Gmail email tracking, and application/calendar sync. */
export function createSampleCollaborationEvents(doc: ResumeDocument, now: Date = new Date()): CollaborationEvent[] {
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()
  const firstApp = doc.applications[0]
  const secondApp = doc.applications[1] ?? firstApp
  const firstCv = doc.cvs[0]

  const primaryCompany = firstApp?.company || 'Stripe'
  const primaryRole = firstApp?.title || 'Senior Frontend Engineer'
  const secondaryCompany = secondApp?.company && secondApp.company !== primaryCompany ? secondApp.company : 'Vercel'
  const secondaryRole = secondApp?.title && secondApp !== firstApp ? secondApp.title : 'Staff Product Engineer'

  return [
    {
      id: 'sample-collab-gmail-reply',
      at: hoursAgo(1.5),
      source: 'gmail',
      sourceContext: `De: recruiting@${primaryCompany.toLowerCase().replace(/[^a-z0-9]/g, '') || 'stripe'}.com · Asunto: Re: Next steps — ${primaryRole}`,
      category: 'email_tracking',
      action: 'matched',
      title: `Respuesta de recruiter detectada · ${primaryCompany}`,
      summary: 'Confirmaron disponibilidad para la entrevista técnica y compartieron los temas de System Design.',
      status: 'needs_review',
      meta: ['Respuesta recibida', 'Hilo vinculado', primaryCompany],
      target: firstApp
        ? { kind: 'application', applicationId: firstApp.id, label: 'Abrir postulación' }
        : { kind: 'career', label: 'Ver Postulaciones' },
    },
    {
      id: 'sample-collab-claude-achievement',
      at: hoursAgo(4),
      source: 'claude',
      sourceContext: 'Chat en Claude · "Resumen de impacto Q4 y métricas de performance"',
      category: 'career_update',
      action: 'collected',
      title: 'Nuevo logro recolectado para tu Master CV',
      summary: 'Reduje el tiempo de carga inicial en 42% migrando el bundle crítico y agregando caching incremental.',
      status: 'pending',
      meta: ['Performance', 'React', 'Web Vitals'],
      target: { kind: 'updates', label: 'Revisar en Novedades' },
    },
    {
      id: 'sample-collab-calendar-interview',
      at: hoursAgo(9),
      source: 'calendar',
      sourceContext: `Google Calendar · Entrevista técnica (${primaryCompany}) · Google Meet`,
      category: 'calendar_sync',
      action: 'scheduled',
      title: `Entrevista técnica sincronizada · ${primaryCompany}`,
      summary: 'Se vinculó el evento de calendario con la postulación y se agendó recordatorio 30 min antes.',
      status: 'applied',
      meta: ['Entrevista técnica', 'Google Meet', 'Recordatorio activo'],
      target: firstApp
        ? { kind: 'application', applicationId: firstApp.id, label: 'Preparar entrevista' }
        : { kind: 'career', label: 'Ver agenda' },
    },
    {
      id: 'sample-collab-chatgpt-app',
      at: hoursAgo(26),
      source: 'chatgpt',
      sourceContext: `ChatGPT (MCP) · "Armá mi CV y registrá esta búsqueda de ${secondaryCompany}"`,
      category: 'application',
      action: 'updated',
      title: `Postulación creada y CV adaptado · ${secondaryCompany}`,
      summary: `Se registró ${secondaryRole} en preparación y se generó una instancia alineada con los requisitos del aviso.`,
      status: 'applied',
      meta: ['En preparación', secondaryCompany, 'MCP'],
      target: firstCv
        ? { kind: 'cv', cvId: firstCv.id, label: 'Abrir instancia' }
        : { kind: 'career', label: 'Ver Master CV' },
    },
    {
      id: 'sample-collab-gmail-followup',
      at: hoursAgo(52),
      source: 'gmail',
      sourceContext: `Hilo: Postulación ${secondaryRole} · Sin respuesta hace 7 días`,
      category: 'email_tracking',
      action: 'synced',
      title: `Alerta de seguimiento sugerido · ${secondaryCompany}`,
      summary: 'Pasaron 7 días desde tu último correo con People. Sugerimos enviar un follow-up breve esta semana.',
      status: 'needs_review',
      meta: ['Follow-up', '7 días sin respuesta'],
      target: secondApp
        ? { kind: 'application', applicationId: secondApp.id, label: 'Ver postulación' }
        : { kind: 'career', label: 'Ver Postulaciones' },
    },
    {
      id: 'sample-collab-grok-skill',
      at: hoursAgo(78),
      source: 'grok',
      sourceContext: 'Chat en Grok · "Arquitectura de pipelines y observabilidad en prod"',
      category: 'career_update',
      action: 'approved',
      title: 'Actualización de skills incorporada al Master',
      summary: 'Se sumó experiencia práctica en OpenTelemetry y alertas de latencia p95 en producción.',
      status: 'applied',
      meta: ['OpenTelemetry', 'Observability', 'Master CV'],
      target: { kind: 'career', label: 'Ver en Mi Perfil' },
    },
  ]
}
