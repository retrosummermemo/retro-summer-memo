/**
 * Companion helpers for the job application tracker:
 * pipeline journey progression, funnel stats, follow-up nudges, URL checking, and stage-aware prompts.
 * Pure functions only — no I/O or UI imports.
 */

import {
  STALE_DAYS,
  daysSince,
  isOpen,
  isStale,
  lastActivity,
  sourceFromUrl,
  upcomingEvents,
} from './applicationFilters'
import type { Application, ApplicationEvent, ApplicationStatus } from './applications'
import type { Cv } from './model'

export type PipelinePartition = {
  /** Progressive journey stages in order: preparation -> active stages -> offer. */
  journey: ApplicationStatus[]
  /** Terminal non-offer outcomes: rejected, withdrawn. */
  closing: ApplicationStatus[]
}

export function partitionPipeline(statuses: ApplicationStatus[]): PipelinePartition {
  const journey: ApplicationStatus[] = []
  const closing: ApplicationStatus[] = []
  for (const status of statuses) {
    if (status.kind === 'considering') continue
    if (status.kind === 'rejected' || status.kind === 'withdrawn') closing.push(status)
    else journey.push(status)
  }
  return { journey, closing }
}

/** First ISO timestamp when each status was reached on this application. */
export function stageHistory(application: Application): Map<string, string> {
  const reached = new Map<string, string>()
  for (const event of application.events) {
    if (event.kind !== 'status' || !event.statusId) continue
    if (!reached.has(event.statusId)) reached.set(event.statusId, event.at)
  }
  if (application.statusId && !reached.has(application.statusId)) {
    reached.set(application.statusId, application.updatedAt || application.createdAt)
  }
  return reached
}

/** Next progressive stage in the pipeline when the application is still open and not yet an offer. */
export function nextPipelineStage(application: Application, statuses: ApplicationStatus[]): ApplicationStatus | undefined {
  const { journey } = partitionPipeline(statuses)
  const currentIndex = journey.findIndex((status) => status.id === application.statusId)
  if (currentIndex < 0) return undefined
  if (journey[currentIndex].kind === 'offer') return undefined
  return journey[currentIndex + 1]
}

export type UpcomingApplicationEvent = {
  application: Application
  event: ApplicationEvent
}

export type CompanionStats = {
  total: number
  preparing: number
  active: number
  /** Active applications that progressed past the first active ("sent") stage. */
  interviewing: number
  offers: number
  closed: number
  stale: number
  upcoming: UpcomingApplicationEvent[]
  /** Open applications needing a follow-up, ordered by longest silence first. */
  staleApplications: Application[]
  /** Applications sitting in preparation, ready to send. */
  preparingApplications: Application[]
}

export function companionStats(
  applications: Application[],
  statuses: ApplicationStatus[],
  now: Date = new Date(),
  staleDays = STALE_DAYS,
): CompanionStats {
  const statusById = new Map(statuses.map((status) => [status.id, status]))
  const firstActiveId = statuses.find((status) => status.kind === 'active')?.id

  let preparing = 0
  let active = 0
  let interviewing = 0
  let offers = 0
  let closed = 0
  const staleApplications: Application[] = []
  const preparingApplications: Application[] = []
  const upcoming: UpcomingApplicationEvent[] = []

  for (const application of applications) {
    const status = statusById.get(application.statusId)
    const kind = status?.kind ?? 'active'

    if (kind === 'preparation') {
      preparing += 1
      preparingApplications.push(application)
    } else if (kind === 'offer') {
      offers += 1
    } else if (kind === 'rejected' || kind === 'withdrawn') {
      closed += 1
    } else {
      active += 1
      if (firstActiveId && application.statusId !== firstActiveId) {
        interviewing += 1
      }
    }

    if (isStale(application, statusById, staleDays, now)) {
      staleApplications.push(application)
    }

    for (const event of upcomingEvents(application, now)) {
      upcoming.push({ application, event })
    }
  }

  upcoming.sort((left, right) => left.event.at.localeCompare(right.event.at))
  staleApplications.sort((left, right) => lastActivity(left, now).localeCompare(lastActivity(right, now)))
  preparingApplications.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))

  return {
    total: applications.length,
    preparing,
    active,
    interviewing,
    offers,
    closed,
    stale: staleApplications.length,
    upcoming,
    staleApplications,
    preparingApplications,
  }
}

export type CompanionNudge = {
  tone: 'prepare' | 'upcoming' | 'followup' | 'progress' | 'offer' | 'closed'
  label: string
  detail: string
}

/** Contextual guidance telling the user what matters right now for this application. */
export function companionNudge(
  application: Application,
  statuses: ApplicationStatus[],
  now: Date = new Date(),
  staleDays = STALE_DAYS,
): CompanionNudge {
  const statusById = new Map(statuses.map((status) => [status.id, status]))
  const status = statusById.get(application.statusId)
  const kind = status?.kind ?? 'active'

  if (kind === 'offer') {
    return {
      tone: 'offer',
      label: 'Oferta recibida',
      detail: 'Revisá condiciones, compensación y fechas límite antes de responder.',
    }
  }

  if (!isOpen(application, statusById)) {
    return {
      tone: 'closed',
      label: status?.name ?? 'Proceso cerrado',
      detail: 'Queda guardado en tu historial para recordar qué enviaste y no duplicar postulaciones.',
    }
  }

  const nextEvent = upcomingEvents(application, now)[0]
  if (nextEvent) {
    return {
      tone: 'upcoming',
      label: `Próximo: ${eventKindLabel(nextEvent.kind)} · ${formatEventCountdown(nextEvent.at, now)}`,
      detail: nextEvent.text || 'Tenés esta instancia agendada.',
    }
  }

  if (kind === 'preparation') {
    return {
      tone: 'prepare',
      label: 'Lista para aplicar',
      detail: 'Todavía figura en preparación. Cuando la envíes, registrá el envío y la versión del CV.',
    }
  }

  if (isStale(application, statusById, staleDays, now)) {
    const days = daysSince(lastActivity(application, now), now)
    return {
      tone: 'followup',
      label: `Sin novedades hace ${days} días`,
      detail: 'Buen momento para enviar un mensaje breve de seguimiento o actualizar el estado.',
    }
  }

  const next = nextPipelineStage(application, statuses)
  return {
    tone: 'progress',
    label: status ? `En curso · ${status.name}` : 'En curso',
    detail: next
      ? `Cuando tengas novedades, avanzá a «${next.name}» o agendá la próxima entrevista.`
      : 'Agregá notas o agendá eventos para mantener el proceso al día.',
  }
}

export const EVENT_KIND_LABELS: Record<string, string> = {
  interview: 'Entrevista',
  call: 'Llamada',
  challenge: 'Challenge',
  meeting: 'Reunión',
  task: 'Seguimiento',
  email: 'Mail',
  note: 'Nota',
  sent: 'Envío',
  status: 'Estado',
}

export function eventKindLabel(kind: string): string {
  return EVENT_KIND_LABELS[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1).replace(/[-_]+/g, ' ')
}

/** True when a search input looks like a job posting URL pasted to check duplicates. */
export function looksLikeUrl(raw: string): boolean {
  const value = raw.trim()
  if (!value || /\s/.test(value)) return false
  if (/^https?:\/\//i.test(value)) return true
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S+/i.test(value)
}

/** Channel/portal where the user applied: explicit extra field first, otherwise inferred from URL. */
export function applicationChannel(application: Application): string {
  const extra = application.extra
  if (extra) {
    for (const key of ['channel', 'canal', 'source', 'fuente', 'portal']) {
      const value = extra[key]
      if (typeof value === 'string' && value.trim()) return value.trim()
    }
  }
  return sourceFromUrl(application.url)
}

/** Friendly countdown for an upcoming event timestamp, in Spanish. */
export function formatEventCountdown(iso: string, now: Date = new Date()): string {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return ''
  const target = new Date(time)
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const diffDays = Math.round((startOfDay(target) - startOfDay(now)) / 86_400_000)
  const hhmm = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(target)

  if (diffDays <= 0) return `Hoy · ${hhmm}`
  if (diffDays === 1) return `Mañana · ${hhmm}`
  if (diffDays < 7) return `En ${diffDays} días · ${hhmm}`
  const day = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' }).format(target)
  return `${day} · ${hhmm}`
}

export type StagePrompt = {
  label: string
  prompt: string
}

/** Builds the most useful assistant prompt for the application's current stage. */
export function buildStagePrompt(
  application: Application,
  status: ApplicationStatus | undefined,
  cv: Cv | undefined,
  now: Date = new Date(),
  staleDays = STALE_DAYS,
): StagePrompt {
  const idContext = `(application_id=${application.id}${cv ? `, cv_id=${cv.id}` : ''})`
  const who = `${application.company || 'esta empresa'} — ${application.title || 'este puesto'}`
  const kind = status?.kind ?? 'active'

  if (kind === 'preparation') {
    return {
      label: 'Preparar CV con asistente',
      prompt: `Quiero preparar mi postulación para ${who} en Retro Summer Memo ${idContext}. Revisá mi trayectoria y el aviso guardado, armá o ajustá el CV a medida y decime qué puntos conviene destacar antes de enviarlo.`,
    }
  }

  const nextEvent = upcomingEvents(application, now)[0]
  if (nextEvent) {
    return {
      label: `Preparar ${eventKindLabel(nextEvent.kind).toLowerCase()}`,
      prompt: `Tengo una instancia próxima para ${who} en Retro Summer Memo ${idContext}: ${eventKindLabel(nextEvent.kind)} — "${nextEvent.text}". Consultá el aviso, el CV que envié y mis logros reales para ayudarme a prepararla (posibles preguntas, historias con métricas y preguntas inteligentes para hacerles).`,
    }
  }

  const days = daysSince(lastActivity(application, now), now)
  if (kind === 'active' && days >= staleDays) {
    return {
      label: 'Redactar follow-up',
      prompt: `Para mi postulación a ${who} en Retro Summer Memo ${idContext}, hace ${days} días que no tengo novedades (estado actual: ${status?.name ?? 'en curso'}). Ayudame a redactar un mensaje de seguimiento breve, profesional y natural, y dejalo listo para enviar.`,
    }
  }

  if (kind === 'offer') {
    return {
      label: 'Analizar oferta',
      prompt: `Recibí una oferta en ${who} en Retro Summer Memo ${idContext}. Ayudame a revisar los puntos clave a evaluar, preparar preguntas y pensar una estrategia de negociación.`,
    }
  }

  return {
    label: 'Acompañar en ChatGPT',
    prompt: `Quiero actualizar y revisar mi proceso con ${who} en Retro Summer Memo ${idContext}. Consultá su estado actual (${status?.name ?? 'activo'}) e historial antes de hacer cambios. Lo que pasó o necesito preparar es: `,
  }
}
