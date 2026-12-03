import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import {
  applicationChannel,
  companionStats,
  eventKindLabel,
  formatEventCountdown,
  looksLikeUrl,
  nextPipelineStage,
} from '../../../../domain/applicationCompanion'
import {
  STALE_DAYS,
  companyFromUrl,
  daysSince,
  fold,
  isOpen,
  isStale,
  lastActivity,
  sortApplications,
  sourceFromUrl,
  upcomingEvents,
  type ApplicationSort,
} from '../../../../domain/applicationFilters'
import {
  createApplication,
  findDuplicates,
  moveApplication,
  type Application,
  type ApplicationStatus,
} from '../../../../domain/applications'
import type { Cv, ResumeDocument } from '../../../../domain/model'
import { markApplicationSent, preparationStatuses, submissions } from '../../../../domain/submissions'
import { formatDay, relativeTime, todayYmd } from '../../../format'
import { safeExternalUrl } from '../../../externalUrl'
import { StatusPill, StatusSelect } from '../../applications/StatusPill'
import { AssistantRequest, EmptyState, ReaderLink, type AssistantContext, type Navigate } from '../ReaderShared'
import { WorkspaceIcon } from '../WorkspaceIcon'
import { ApplicationQuickModal, type ApplicationModalValues } from './ApplicationQuickModal'

type TrackerScope = 'all' | 'preparing' | 'active' | 'interviewing' | 'offers' | 'closed' | 'stale'
type ViewMode = 'list' | 'board'

const VIEW_STORAGE_KEY = 'rsm.applicationsView.v2'

function loadViewMode(): ViewMode {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === 'board' ? 'board' : 'list'
  } catch {
    return 'list'
  }
}

const assistantNewPrompt =
  'Quiero sumar una postulación en Retro Summer Memo. Chequeá primero si ya me postulé a esa empresa o aviso, creala en preparación o registrá el envío si ya apliqué, y si hace falta armemos el CV a medida. El aviso es: '

export function ApplicationsTracker({
  document: doc,
  navigate,
  assistant,
  onUpdateDocument,
}: {
  document: ResumeDocument
  navigate: Navigate
  assistant: AssistantContext
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<TrackerScope>('all')
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])
  const [sort, setSort] = useState<ApplicationSort>('activity')
  const [view, setView] = useState<ViewMode>(loadViewMode)
  const [modal, setModal] = useState<{ open: true; prefillUrl?: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')
  const [now, setNow] = useState(() => new Date())
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, view)
    } catch {
      /* ignore */
    }
  }, [view])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || modal) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key.toLowerCase() === 'n') {
        event.preventDefault()
        setModal({ open: true })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal])

  const statuses = doc.applicationStatuses
  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses])
  const cvById = useMemo(() => new Map(doc.cvs.map((cv) => [cv.id, cv])), [doc.cvs])
  const firstActiveId = useMemo(() => statuses.find((status) => status.kind === 'active')?.id, [statuses])

  const stats = useMemo(() => companionStats(doc.applications, statuses, now), [doc.applications, statuses, now])

  const pastedUrl = looksLikeUrl(query) ? query.trim() : ''
  const urlMatches = useMemo(() => {
    if (!pastedUrl) return []
    const guessedCompany = companyFromUrl(pastedUrl)
    return findDuplicates(doc.applications, { company: guessedCompany, title: '', url: pastedUrl })
  }, [doc.applications, pastedUrl])

  const needle = fold(query.trim())

  const scopeMatches = useMemo(() => {
    return doc.applications.filter((application) => {
      const status = statusById.get(application.statusId)
      const kind = status?.kind ?? 'active'
      if (scope === 'preparing' && kind !== 'preparation') return false
      if (scope === 'active' && (kind === 'preparation' || kind === 'offer' || kind === 'rejected' || kind === 'withdrawn')) return false
      if (scope === 'interviewing' && (kind !== 'active' || application.statusId === firstActiveId)) return false
      if (scope === 'offers' && kind !== 'offer') return false
      if (scope === 'closed' && isOpen(application, statusById)) return false
      if (scope === 'stale' && !isStale(application, statusById, STALE_DAYS, now)) return false

      if (!needle || pastedUrl) return true
      const words = needle.split(/\s+/).filter(Boolean)
      const extraText = application.extra
        ? Object.values(application.extra).filter((value): value is string => typeof value === 'string')
        : []
      const notes = application.events.filter((event) => event.kind !== 'status').map((event) => event.text)
      const hay = fold(
        [
          application.company,
          application.title,
          application.location,
          application.url,
          applicationChannel(application),
          status?.name ?? '',
          application.appliedOn,
          ...extraText,
          ...notes,
        ].join(' '),
      )
      return words.every((word) => (word.startsWith('-') ? !hay.includes(word.slice(1)) : hay.includes(word)))
    })
  }, [doc.applications, statusById, firstActiveId, scope, needle, pastedUrl, now])

  const statusCounts = useMemo(() => {
    const map = new Map<string, number>(statuses.map((status) => [status.id, 0]))
    for (const application of scopeMatches) {
      map.set(application.statusId, (map.get(application.statusId) ?? 0) + 1)
    }
    return map
  }, [scopeMatches, statuses])

  const visible = useMemo(() => {
    const filtered = selectedStatuses.length
      ? scopeMatches.filter((application) => selectedStatuses.includes(application.statusId))
      : scopeMatches
    return sortApplications(filtered, sort)
  }, [scopeMatches, selectedStatuses, sort])

  const hasFilters = Boolean(query.trim()) || scope !== 'all' || selectedStatuses.length > 0

  function toggleStatusFilter(id: string) {
    setSelectedStatuses((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  function clearFilters() {
    setQuery('')
    setScope('all')
    setSelectedStatuses([])
  }

  function selectScope(nextScope: TrackerScope) {
    setScope((current) => (current === nextScope ? 'all' : nextScope))
    setSelectedStatuses([])
  }

  async function handleMove(applicationId: string, statusId: string) {
    const targetName = statusById.get(statusId)?.name ?? 'otra etapa'
    await onUpdateDocument((current) => ({
      ...current,
      applications: current.applications.map((item) =>
        item.id === applicationId ? moveApplication(item, statusId) : item,
      ),
    }))
    setToast(`Movida a «${targetName}»`)
  }

  async function handleQuickMarkSent(application: Application) {
    const today = todayYmd()
    const attachment = application.attachment
    const cv = attachment?.kind === 'cv' ? cvById.get(attachment.cvId) : undefined
    const version =
      attachment?.kind === 'cv'
        ? (attachment.versionId ? cv?.versions.find((item) => item.id === attachment.versionId) : cv?.versions.at(-1))
        : undefined
    const validVersion = version && !version.snapshot.placeholder ? version : undefined
    const channel = applicationChannel(application)

    await onUpdateDocument((current) =>
      markApplicationSent(current, application.id, {
        sentOn: today,
        ...(cv && validVersion ? { cvId: cv.id, versionId: validVersion.id } : {}),
        ...(channel ? { channel } : {}),
      }),
    )
    setToast(`Envío registrado para ${application.company}`)
  }

  async function handleCreate(values: ApplicationModalValues) {
    setSaving(true)
    try {
      const extra: Record<string, unknown> = {}
      if (values.channel.trim()) extra.channel = values.channel.trim()
      if (values.modality.trim()) extra.modality = values.modality.trim()
      if (values.salary.trim()) extra.salary = values.salary.trim()
      if (values.recruiter.trim()) extra.recruiter = values.recruiter.trim()

      let createdId = ''
      await onUpdateDocument((current) => {
        const nextStatuses = preparationStatuses(current.applicationStatuses)
        const base = createApplication(
          {
            company: values.company,
            title: values.title,
            url: values.url,
            location: values.location,
            posting: values.posting,
            appliedOn: values.stageMode === 'sent' ? values.appliedOn || todayYmd() : '',
            attachment: values.attachment,
            note: values.stageMode === 'preparing' ? values.note : '',
          },
          nextStatuses,
        )
        const withExtra: Application = Object.keys(extra).length > 0 ? { ...base, extra } : base
        createdId = withExtra.id
        let nextDoc: ResumeDocument = {
          ...current,
          applicationStatuses: nextStatuses,
          applications: [withExtra, ...current.applications],
        }

        if (values.stageMode === 'sent') {
          const sentOn = values.appliedOn || todayYmd()
          const attachment = values.attachment
          const cv = attachment?.kind === 'cv' ? current.cvs.find((item) => item.id === attachment.cvId) : undefined
          const version =
            attachment?.kind === 'cv'
              ? (attachment.versionId ? cv?.versions.find((item) => item.id === attachment.versionId) : cv?.versions.at(-1))
              : undefined
          const validVersion = version && !version.snapshot.placeholder ? version : undefined
          nextDoc = markApplicationSent(nextDoc, withExtra.id, {
            sentOn,
            ...(cv && validVersion ? { cvId: cv.id, versionId: validVersion.id } : {}),
            ...(values.channel.trim() ? { channel: values.channel.trim() } : {}),
            ...(values.note.trim() ? { note: values.note.trim() } : {}),
          })
        }

        return nextDoc
      })
      setModal(null)
      setQuery('')
      setToast(values.stageMode === 'sent' ? `Postulación enviada a ${values.company} registrada` : `${values.company} guardada en preparación`)
      if (createdId) navigate({ view: 'applications', applicationId: createdId })
    } finally {
      setSaving(false)
    }
  }

  const boardStatuses = useMemo(() => {
    return statuses.filter((status) => {
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(status.id)) return false
      if (scope === 'preparing') return status.kind === 'preparation'
      if (scope === 'active') return status.kind === 'active'
      if (scope === 'interviewing') return status.kind === 'active' && status.id !== firstActiveId
      if (scope === 'offers') return status.kind === 'offer'
      if (scope === 'closed') return status.kind === 'rejected' || status.kind === 'withdrawn'
      if (scope === 'stale') return status.kind === 'active'
      return true
    })
  }, [statuses, selectedStatuses, scope, firstActiveId])

  const showCompanionStrip = stats.upcoming.length > 0 || stats.staleApplications.length > 0 || stats.preparingApplications.length > 0

  return (
    <main className="reader-page tracker-page" id="reader-content" tabIndex={-1}>
      <div className="tracker-topbar">
        <div>
          <h1>Postulaciones</h1>
          <p className="tracker-subtitle">
            Registrá dónde enviaste, qué CV usaste y en qué instancia vas en cada búsqueda.
          </p>
        </div>
        <div className="tracker-topbar-actions">
          <ReaderLink to={{ view: 'settings' }} navigate={navigate} className="reader-button">
            <WorkspaceIcon name="settings" size={15} />
            Etapas
          </ReaderLink>
          <AssistantRequest label="Por chat" prompt={assistantNewPrompt} assistant={assistant} />
          <button
            type="button"
            className="reader-button is-primary"
            aria-keyshortcuts="n"
            title="Nueva postulación (N)"
            onClick={() => setModal({ open: true })}
          >
            <WorkspaceIcon name="plus" size={15} />
            Nueva postulación
          </button>
        </div>
      </div>

      {toast ? (
        <div className="tracker-toast" role="status" aria-live="polite">
          <WorkspaceIcon name="check" size={14} />
          <span>{toast}</span>
        </div>
      ) : null}

      {doc.applications.length > 0 ? (
        <>
          {/* Clickable process pulse strip */}
          <section className="tracker-pulse" aria-label="Resumen de tu búsqueda">
            <button
              type="button"
              className={`pulse-card${scope === 'preparing' ? ' is-selected' : ''}`}
              aria-pressed={scope === 'preparing'}
              onClick={() => selectScope('preparing')}
            >
              <span className="pulse-label">En preparación</span>
              <strong>{stats.preparing}</strong>
              <small>Listas para aplicar</small>
            </button>

            <button
              type="button"
              className={`pulse-card${scope === 'active' ? ' is-selected' : ''}`}
              aria-pressed={scope === 'active'}
              onClick={() => selectScope('active')}
            >
              <span className="pulse-label">En curso</span>
              <strong>{stats.active}</strong>
              <small>Postulaciones activas</small>
            </button>

            <button
              type="button"
              className={`pulse-card is-accent${scope === 'interviewing' ? ' is-selected' : ''}`}
              aria-pressed={scope === 'interviewing'}
              onClick={() => selectScope('interviewing')}
            >
              <span className="pulse-label">En instancias</span>
              <strong>{stats.interviewing}</strong>
              <small>Calls, challenges, entrevistas</small>
            </button>

            <button
              type="button"
              className={`pulse-card${stats.stale > 0 ? ' is-warn' : ''}${scope === 'stale' ? ' is-selected' : ''}`}
              aria-pressed={scope === 'stale'}
              onClick={() => selectScope('stale')}
            >
              <span className="pulse-label">Sin novedades +{STALE_DAYS}d</span>
              <strong>{stats.stale}</strong>
              <small>{stats.stale > 0 ? 'Para hacer follow-up' : 'Todo al día'}</small>
            </button>

            <button
              type="button"
              className={`pulse-card${stats.offers > 0 ? ' is-positive' : ''}${scope === 'offers' ? ' is-selected' : ''}`}
              aria-pressed={scope === 'offers'}
              onClick={() => selectScope('offers')}
            >
              <span className="pulse-label">Ofertas</span>
              <strong>{stats.offers}</strong>
              <small>{stats.closed > 0 ? `${stats.closed} cerradas` : 'Sin cerradas aún'}</small>
            </button>
          </section>

          {/* Companion daily guidance: upcoming schedule + action nudges */}
          {showCompanionStrip ? (
            <section className="tracker-companion-grid" aria-label="Agenda y acompañamiento">
              <div className="companion-card">
                <div className="companion-card-head">
                  <WorkspaceIcon name="calendar" size={15} />
                  <h2>Próximas instancias</h2>
                  {stats.upcoming.length > 0 ? <span className="companion-count">{stats.upcoming.length}</span> : null}
                </div>
                {stats.upcoming.length > 0 ? (
                  <ul className="companion-list">
                    {stats.upcoming.slice(0, 4).map(({ application, event }) => (
                      <li key={event.id}>
                        <ReaderLink
                          to={{ view: 'applications', applicationId: application.id }}
                          navigate={navigate}
                          className="companion-upcoming-row"
                        >
                          <span className="companion-countdown">{formatEventCountdown(event.at, now)}</span>
                          <div className="companion-row-main">
                            <strong>{application.company}</strong>
                            <span>
                              {eventKindLabel(event.kind)}
                              {event.text ? ` · ${event.text}` : ''}
                            </span>
                          </div>
                          <WorkspaceIcon name="chevron" size={14} />
                        </ReaderLink>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="companion-empty">
                    No tenés entrevistas ni entregas agendadas. Abrí una postulación para agendar la próxima instancia.
                  </p>
                )}
              </div>

              <div className="companion-card">
                <div className="companion-card-head">
                  <WorkspaceIcon name="clock" size={15} />
                  <h2>Para acompañar hoy</h2>
                </div>
                <ul className="companion-list">
                  {stats.preparingApplications.slice(0, 2).map((application) => (
                    <li key={`prep-${application.id}`} className="companion-nudge-row">
                      <ReaderLink
                        to={{ view: 'applications', applicationId: application.id }}
                        navigate={navigate}
                        className="companion-row-main"
                      >
                        <strong>{application.company}</strong>
                        <span>{application.title} · En preparación</span>
                      </ReaderLink>
                      <button
                        type="button"
                        className="companion-quick-btn"
                        onClick={() => void handleQuickMarkSent(application)}
                      >
                        <WorkspaceIcon name="send" size={13} />
                        Marcar enviada
                      </button>
                    </li>
                  ))}
                  {stats.staleApplications.slice(0, 3).map((application) => {
                    const quietDays = daysSince(lastActivity(application, now), now)
                    return (
                      <li key={`stale-${application.id}`} className="companion-nudge-row">
                        <ReaderLink
                          to={{ view: 'applications', applicationId: application.id }}
                          navigate={navigate}
                          className="companion-row-main"
                        >
                          <strong>{application.company}</strong>
                          <span>
                            {application.title} · <em className="is-warn-text">Hace {quietDays}d sin novedades</em>
                          </span>
                        </ReaderLink>
                        <ReaderLink
                          to={{ view: 'applications', applicationId: application.id }}
                          navigate={navigate}
                          className="companion-quick-link"
                        >
                          Follow-up →
                        </ReaderLink>
                      </li>
                    )
                  })}
                  {stats.preparingApplications.length === 0 && stats.staleApplications.length === 0 ? (
                    <li className="companion-empty">Sin pendientes urgentes. Tus procesos activos están al día.</li>
                  ) : null}
                </ul>
              </div>
            </section>
          ) : null}

          {/* Search + URL Duplicate Checker + Controls */}
          <div className="tracker-controls">
            <div className="tracker-search-wrap">
              <input
                ref={searchRef}
                type="search"
                className="career-search tracker-search-input"
                aria-label="Buscar postulaciones o verificar si ya aplicaste a un link"
                placeholder="Buscar empresa, puesto, portal, recruiter… o pegá un link para ver si ya aplicaste (/)"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            <div className="tracker-controls-right">
              <label className="tracker-sort-select">
                <span>Orden</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as ApplicationSort)}>
                  <option value="activity">Última actividad</option>
                  <option value="applied">Fecha de envío</option>
                  <option value="company">Empresa (A–Z)</option>
                </select>
              </label>

              <div className="tracker-view-switch" role="group" aria-label="Modo de vista">
                <button
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                >
                  <WorkspaceIcon name="list" size={14} />
                  Lista
                </button>
                <button
                  type="button"
                  aria-pressed={view === 'board'}
                  onClick={() => setView('board')}
                >
                  <WorkspaceIcon name="board" size={14} />
                  Tablero
                </button>
              </div>
            </div>
          </div>

          {/* Instant URL Duplicate Check Banner when user pastes a job link */}
          {pastedUrl ? (
            <section
              className={`url-check-banner ${urlMatches.length > 0 ? 'has-match' : 'is-clear'}`}
              role="status"
            >
              <div className="url-check-body">
                {urlMatches.length > 0 ? (
                  <>
                    <strong>
                      {urlMatches[0].reason === 'same-posting'
                        ? 'Ya te postulaste a este mismo aviso'
                        : `Ya tenés ${urlMatches.length} postulación${urlMatches.length === 1 ? '' : 'es'} en esta empresa`}
                    </strong>
                    <div className="url-check-matches">
                      {urlMatches.slice(0, 3).map(({ application }) => (
                        <ReaderLink
                          key={application.id}
                          to={{ view: 'applications', applicationId: application.id }}
                          navigate={navigate}
                          className="url-check-pill"
                        >
                          <span>
                            {application.company} — {application.title}
                          </span>
                          <StatusPill status={statusById.get(application.statusId)} />
                        </ReaderLink>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <strong>Todavía no aplicaste a este aviso</strong>
                    <p>
                      {[companyFromUrl(pastedUrl), sourceFromUrl(pastedUrl)].filter(Boolean).join(' · ') || 'No aparece en tu historial.'}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                className="reader-button is-primary"
                onClick={() => setModal({ open: true, prefillUrl: pastedUrl })}
              >
                <WorkspaceIcon name="plus" size={14} />
                {urlMatches.length > 0 ? 'Registrar igual' : 'Registrar esta postulación'}
              </button>
            </section>
          ) : null}

          {/* Scope + Stage Filter Chips */}
          <div className="tracker-filter-bar">
            <div className="hub-tabs" role="group" aria-label="Filtrar por grupo">
              {(
                [
                  ['all', `Todas (${stats.total})`],
                  ['preparing', `Preparación (${stats.preparing})`],
                  ['active', `En curso (${stats.active})`],
                  ['closed', `Cerradas (${stats.closed})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={scope === id}
                  onClick={() => {
                    setScope(id)
                    setSelectedStatuses([])
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {hasFilters ? (
              <button type="button" className="master-clear-btn" onClick={clearFilters}>
                Limpiar filtros
              </button>
            ) : null}
          </div>

          <div className="tracker-stage-chips" role="group" aria-label="Filtrar por etapa">
            {statuses.map((status) => {
              const count = statusCounts.get(status.id) ?? 0
              const active = selectedStatuses.includes(status.id)
              if (count === 0 && !active) return null
              return (
                <button
                  key={status.id}
                  type="button"
                  className={active ? 'stage-chip is-on' : 'stage-chip'}
                  aria-pressed={active}
                  style={{ '--status': status.color } as CSSProperties}
                  onClick={() => toggleStatusFilter(status.id)}
                >
                  <span className="status-dot" aria-hidden="true" />
                  <span>{status.name}</span>
                  <small>{count}</small>
                </button>
              )
            })}
          </div>

          {/* Results: List or Kanban Board */}
          {visible.length === 0 ? (
            <EmptyState icon="applications" title="Sin coincidencias">
              <p>Probá con otro término o limpiá los filtros activos.</p>
              <button type="button" className="reader-button" onClick={clearFilters}>
                Ver todas las postulaciones
              </button>
            </EmptyState>
          ) : view === 'list' ? (
            <ApplicationListView
              applications={visible}
              statuses={statuses}
              statusById={statusById}
              cvById={cvById}
              now={now}
              navigate={navigate}
              onMove={handleMove}
              onMarkSent={handleQuickMarkSent}
            />
          ) : (
            <ApplicationBoardView
              applications={visible}
              statuses={boardStatuses}
              allStatuses={statuses}
              statusById={statusById}
              cvById={cvById}
              now={now}
              navigate={navigate}
              onMove={handleMove}
            />
          )}
        </>
      ) : (
        <EmptyState icon="applications" title="Empezá a trackear tus postulaciones">
          <p>
            Guardá cada aviso donde aplicás o estás por aplicar. Te ayuda a saber dónde enviaste, qué versión del CV mandaste, en qué instancia vas y cuándo toca hacer seguimiento.
          </p>
          <div className="tracker-empty-actions">
            <button type="button" className="reader-button is-primary" onClick={() => setModal({ open: true })}>
              <WorkspaceIcon name="plus" size={15} />
              Cargar mi primera postulación
            </button>
            <AssistantRequest label="Cargar desde ChatGPT / Claude" prompt={assistantNewPrompt} assistant={assistant} />
          </div>
        </EmptyState>
      )}

      {modal ? (
        <ApplicationQuickModal
          initial={null}
          prefillUrl={modal.prefillUrl}
          applications={doc.applications}
          statuses={statuses}
          cvs={doc.cvs}
          saving={saving}
          onSubmit={handleCreate}
          onCancel={() => setModal(null)}
          onOpenExisting={(id) => {
            setModal(null)
            navigate({ view: 'applications', applicationId: id })
          }}
        />
      ) : null}
    </main>
  )
}

function ApplicationListView({
  applications,
  statuses,
  statusById,
  cvById,
  now,
  navigate,
  onMove,
  onMarkSent,
}: {
  applications: Application[]
  statuses: ApplicationStatus[]
  statusById: Map<string, ApplicationStatus>
  cvById: Map<string, Cv>
  now: Date
  navigate: Navigate
  onMove: (id: string, statusId: string) => Promise<void>
  onMarkSent: (application: Application) => Promise<void>
}) {
  return (
    <div className="tracker-list">
      {applications.map((application) => {
        const status = statusById.get(application.statusId)
        const isPrep = status?.kind === 'preparation'
        const channel = applicationChannel(application)
        const url = safeExternalUrl(application.url)
        const nextEvent = upcomingEvents(application, now)[0]
        const stale = isStale(application, statusById, STALE_DAYS, now)
        const quietDays = daysSince(lastActivity(application, now), now)
        const nextStage = nextPipelineStage(application, statuses)
        const sentList = submissions(application)
        const latestSent = sentList.at(-1)
        const sentCv = latestSent ? cvById.get(latestSent.cvId) : undefined
        const sentVerIndex = sentCv && latestSent ? sentCv.versions.findIndex((item) => item.id === latestSent.versionId) : -1
        const attachedCv = application.attachment?.kind === 'cv' ? cvById.get(application.attachment.cvId) : undefined

        return (
          <article key={application.id} className={`tracker-row${stale ? ' is-stale-row' : ''}`}>
            <div className="tracker-row-identity">
              <span className="hub-mark" aria-hidden="true">
                {(application.company || application.title || '?').slice(0, 1).toLocaleUpperCase()}
              </span>
              <div className="tracker-row-text">
                <div className="tracker-row-heading">
                  <ReaderLink
                    to={{ view: 'applications', applicationId: application.id }}
                    navigate={navigate}
                    className="hub-row-title"
                  >
                    {application.company || 'Sin empresa'}
                  </ReaderLink>
                  <span className="tracker-row-role">{application.title || 'Sin puesto'}</span>
                </div>
                <div className="tracker-row-meta">
                  {channel ? <span className="tracker-channel-pill">{channel}</span> : null}
                  {application.location ? <span>{application.location}</span> : null}
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="tracker-ext-link"
                      title="Abrir aviso original"
                    >
                      Aviso ↗
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="tracker-row-stage">
              <StatusSelect
                statuses={statuses}
                value={application.statusId}
                label={`Etapa de ${application.company}`}
                onChange={(nextId) => void onMove(application.id, nextId)}
              />
            </div>

            <div className="tracker-row-submission">
              {latestSent && sentCv && sentVerIndex >= 0 ? (
                <>
                  <span className="tracker-sent-badge">Enviado · {formatDay(latestSent.sentOn)}</span>
                  <ReaderLink
                    to={{ view: 'cvs', cvId: sentCv.id, versionId: latestSent.versionId }}
                    navigate={navigate}
                    className="tracker-cv-link"
                  >
                    {sentCv.title} · v{sentVerIndex + 1}
                  </ReaderLink>
                </>
              ) : application.appliedOn ? (
                <>
                  <span className="tracker-sent-badge">Enviado · {formatDay(application.appliedOn)}</span>
                  {attachedCv ? (
                    <small>{attachedCv.title}</small>
                  ) : (
                    <small className="tracker-muted-small">Sin versión de CV fija</small>
                  )}
                </>
              ) : (
                <>
                  <span className="tracker-draft-badge">Sin enviar</span>
                  {attachedCv ? <small>CV listo: {attachedCv.title}</small> : <small className="tracker-muted-small">Creada {relativeTime(application.createdAt, now)}</small>}
                </>
              )}
            </div>

            <div className="tracker-row-timing">
              {nextEvent ? (
                <span className="tracker-timing-upcoming" title={nextEvent.text}>
                  <strong>{formatEventCountdown(nextEvent.at, now)}</strong>
                  <small>{eventKindLabel(nextEvent.kind)}{nextEvent.text ? ` · ${nextEvent.text}` : ''}</small>
                </span>
              ) : stale ? (
                <span className="tracker-timing-stale">
                  <strong>Hace {quietDays}d sin novedades</strong>
                  <small>¿Hacés seguimiento?</small>
                </span>
              ) : (
                <span className="tracker-timing-normal">
                  <strong>{relativeTime(lastActivity(application, now), now) || 'Hoy'}</strong>
                  <small>Último movimiento</small>
                </span>
              )}
            </div>

            <div className="tracker-row-actions">
              {isPrep ? (
                <button
                  type="button"
                  className="tracker-action-btn is-send"
                  title="Registrar que la enviaste hoy"
                  onClick={() => void onMarkSent(application)}
                >
                  <WorkspaceIcon name="send" size={13} />
                  Enviada
                </button>
              ) : nextStage ? (
                <button
                  type="button"
                  className="tracker-action-btn"
                  title={`Avanzar a ${nextStage.name}`}
                  onClick={() => void onMove(application.id, nextStage.id)}
                >
                  Avanzar →
                </button>
              ) : null}
              <ReaderLink
                to={{ view: 'applications', applicationId: application.id }}
                navigate={navigate}
                className="hub-detail-link"
              >
                Abrir
              </ReaderLink>
            </div>
          </article>
        )
      })}
    </div>
  )
}

function ApplicationBoardView({
  applications,
  statuses,
  allStatuses,
  statusById,
  cvById,
  now,
  navigate,
  onMove,
}: {
  applications: Application[]
  statuses: ApplicationStatus[]
  allStatuses: ApplicationStatus[]
  statusById: Map<string, ApplicationStatus>
  cvById: Map<string, Cv>
  now: Date
  navigate: Navigate
  onMove: (id: string, statusId: string) => Promise<void>
}) {
  const [overStatusId, setOverStatusId] = useState<string | null>(null)
  const byStatus = useMemo(() => {
    const map = new Map<string, Application[]>(statuses.map((status) => [status.id, []]))
    for (const application of applications) {
      map.get(application.statusId)?.push(application)
    }
    return map
  }, [applications, statuses])

  function handleDrop(event: DragEvent, targetStatusId: string) {
    event.preventDefault()
    setOverStatusId(null)
    const id = event.dataTransfer.getData('text/x-rsm-application')
    if (id) void onMove(id, targetStatusId)
  }

  return (
    <div className="kanban-board">
      {statuses.map((status) => {
        const columnApps = byStatus.get(status.id) ?? []
        return (
          <section
            key={status.id}
            className={`kanban-column${overStatusId === status.id ? ' is-over' : ''}`}
            style={{ '--status': status.color } as CSSProperties}
            aria-label={status.name}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes('text/x-rsm-application')) return
              event.preventDefault()
              setOverStatusId(status.id)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverStatusId(null)
            }}
            onDrop={(event) => handleDrop(event, status.id)}
          >
            <header className="kanban-column-head">
              <span className="status-dot" aria-hidden="true" />
              <h2>{status.name}</h2>
              <small>{columnApps.length}</small>
            </header>

            <div className="kanban-cards">
              {columnApps.length === 0 ? (
                <p className="kanban-empty">Arrastrá acá</p>
              ) : (
                columnApps.map((application) => {
                  const channel = applicationChannel(application)
                  const nextEvent = upcomingEvents(application, now)[0]
                  const stale = isStale(application, statusById, STALE_DAYS, now)
                  const nextStage = nextPipelineStage(application, allStatuses)
                  const sent = submissions(application).at(-1)
                  const sentCv = sent ? cvById.get(sent.cvId) : undefined

                  return (
                    <article
                      key={application.id}
                      draggable
                      className={`kanban-card${stale ? ' is-stale' : ''}`}
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/x-rsm-application', application.id)
                        event.dataTransfer.effectAllowed = 'move'
                      }}
                    >
                      <ReaderLink
                        to={{ view: 'applications', applicationId: application.id }}
                        navigate={navigate}
                        className="kanban-card-link"
                      >
                        <strong>{application.company || 'Sin empresa'}</strong>
                        <span>{application.title || 'Sin puesto'}</span>
                      </ReaderLink>

                      <div className="kanban-card-tags">
                        {channel ? <span className="tracker-channel-pill">{channel}</span> : null}
                        {sentCv ? <span className="kanban-cv-tag">CV enviado</span> : application.appliedOn ? <span className="kanban-cv-tag">{formatDay(application.appliedOn)}</span> : null}
                      </div>

                      <div className="kanban-card-foot">
                        {nextEvent ? (
                          <span className="kanban-foot-upcoming">{formatEventCountdown(nextEvent.at, now)}</span>
                        ) : stale ? (
                          <span className="kanban-foot-stale">Hace {daysSince(lastActivity(application, now), now)}d</span>
                        ) : (
                          <span className="kanban-foot-muted">{relativeTime(lastActivity(application, now), now) || 'Hoy'}</span>
                        )}

                        {nextStage ? (
                          <button
                            type="button"
                            className="kanban-advance"
                            title={`Avanzar a ${nextStage.name}`}
                            onClick={() => void onMove(application.id, nextStage.id)}
                          >
                            {nextStage.name} →
                          </button>
                        ) : null}
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
