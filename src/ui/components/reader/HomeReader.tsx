import { useMemo, useState } from 'react'
import { upcomingEvents } from '../../../domain/applicationFilters'
import { personalExperiences, reviewStatus, type Experience, type ReviewDecision } from '../../../domain/experiences'
import { computeCvMatch } from '../../../domain/instanceMatch'
import { SOURCE_META, buildCollaborationHistory } from '../../../domain/integrations'
import type { ResumeDocument } from '../../../domain/model'
import { formatDateTime, relativeTime } from '../../format'
import { examplePortrait, exampleStripPhotos } from '../site/examplePhotos'
import { ReaderLink, type AssistantContext, type Navigate } from './ReaderShared'

type Props = {
  document: ResumeDocument
  assistant: AssistantContext
  verified: boolean
  navigate: Navigate
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
}

function MiniCvThumb() {
  return (
    <span className="home-cv-thumb" aria-hidden="true">
      <span className="home-cv-thumb-head" />
      <span className="home-cv-thumb-line" />
      <span className="home-cv-thumb-line is-short" />
      <span className="home-cv-thumb-line" />
    </span>
  )
}

export function HomeReader({ document: doc, assistant, verified, navigate, onReview }: Props) {
  const [now] = useState(() => new Date())
  const [busyId, setBusyId] = useState('')
  const [activePipeline, setActivePipeline] = useState<'all' | 'active' | 'prep' | 'offer'>('all')

  const data = useMemo(() => {
    const statuses = new Map(doc.applicationStatuses.map((s) => [s.id, s]))

    const prepApps = doc.applications.filter((app) => statuses.get(app.statusId)?.kind === 'preparation')
    const activeApps = doc.applications.filter((app) => {
      const kind = statuses.get(app.statusId)?.kind
      return kind !== 'offer' && kind !== 'rejected' && kind !== 'withdrawn' && kind !== 'preparation'
    })
    const offerApps = doc.applications.filter((app) => statuses.get(app.statusId)?.kind === 'offer')

    const nextEvent = doc.applications
      .flatMap((app) => upcomingEvents(app, now).map((event) => ({ app, event })))
      .sort((a, b) => a.event.at.localeCompare(b.event.at))[0]

    const pending = doc.bank.filter((item) => reviewStatus(item) === 'pending')
    const approved = personalExperiences(doc.bank, doc.knowledge)

    const rankedCvs = doc.cvs
      .map((cv) => ({ cv, match: computeCvMatch(cv, doc) }))
      .sort((a, b) => (b.match?.percent ?? -1) - (a.match?.percent ?? -1))

    const recentActivity = buildCollaborationHistory(doc).slice(0, 4)

    const avatar = doc.personalSite.avatarUrl?.trim() || examplePortrait
    const sitePhotos = (doc.personalSite.photos ?? []).filter(Boolean)
    const siteCover = sitePhotos[0] || exampleStripPhotos[0]

    const aiReady = assistant.authorized && verified
    const gmailReady = doc.profile.extra?.googleConnected === true && doc.profile.extra?.googleGmailSync !== false
    const calendarReady = doc.profile.extra?.googleConnected === true && doc.profile.extra?.googleCalendarSync !== false

    return {
      statuses,
      totalApps: doc.applications.length,
      prepApps,
      activeApps,
      offerApps,
      nextEvent,
      pending,
      approved,
      rankedCvs,
      recentActivity,
      avatar,
      siteCover,
      aiReady,
      gmailReady,
      calendarReady,
    }
  }, [doc, assistant.authorized, verified, now])

  async function quickDecide(item: Experience, decision: ReviewDecision) {
    setBusyId(item.id)
    try {
      await onReview(item, decision)
    } finally {
      setBusyId('')
    }
  }

  const displayName = doc.profile.name.trim() || doc.personalSite.displayName.trim() || 'Tu espacio'
  const shownApps =
    activePipeline === 'active'
      ? data.activeApps
      : activePipeline === 'prep'
        ? data.prepApps
        : activePipeline === 'offer'
          ? data.offerApps
          : [...data.activeApps, ...data.offerApps, ...data.prepApps]

  const inFlightCount = data.activeApps.length + data.prepApps.length + data.offerApps.length

  return (
    <main className="reader-page home-clean" id="reader-content" tabIndex={-1}>
      {/* Calm Notion-style header */}
      <header className="home-header">
        <div className="home-header-id">
          <img className="home-avatar" src={data.avatar} alt={displayName} />
          <div>
            <h1>{displayName}</h1>
            <p className="home-summary-line">
              <ReaderLink to={{ view: 'applications' }} navigate={navigate}>
                <strong>{inFlightCount}</strong> {inFlightCount === 1 ? 'postulación abierta' : 'postulaciones abiertas'}
              </ReaderLink>
              <span aria-hidden="true">·</span>
              <ReaderLink to={{ view: 'updates' }} navigate={navigate}>
                <strong>{data.pending.length}</strong> {data.pending.length === 1 ? 'novedad pendiente' : 'novedades pendientes'}
              </ReaderLink>
              <span aria-hidden="true">·</span>
              <ReaderLink to={{ view: 'career' }} navigate={navigate}>
                <strong>{data.approved.length}</strong> logros en Master
              </ReaderLink>
            </p>
          </div>
        </div>
      </header>

      {/* Single contextual focus row (only when something needs attention) */}
      {data.pending.length > 0 ? (
        <section className="home-focus" aria-label="Requiere tu atención">
          <div className="home-focus-main">
            <span className="home-focus-label">
              Novedad pendiente{data.pending.length > 1 ? ` · 1 de ${data.pending.length}` : ''}
            </span>
            <p className="home-focus-text">{data.pending[0].text}</p>
          </div>
          <div className="home-focus-actions">
            <button
              type="button"
              className="reader-button is-primary"
              disabled={busyId === data.pending[0].id}
              onClick={() => void quickDecide(data.pending[0], 'approved')}
            >
              Aceptar
            </button>
            <button
              type="button"
              className="reader-button"
              disabled={busyId === data.pending[0].id}
              onClick={() => void quickDecide(data.pending[0], 'dismissed')}
            >
              Descartar
            </button>
            {data.pending.length > 1 ? (
              <ReaderLink to={{ view: 'updates' }} navigate={navigate} className="clean-text-link">
                Ver todas →
              </ReaderLink>
            ) : null}
          </div>
        </section>
      ) : data.nextEvent ? (
        <section className="home-focus" aria-label="Próxima instancia">
          <div className="home-focus-main">
            <span className="home-focus-label">
              Próxima instancia · {formatDateTime(data.nextEvent.event.at)}
            </span>
            <p className="home-focus-text">
              <strong>{data.nextEvent.app.company}</strong> — {data.nextEvent.event.text || data.nextEvent.app.title}
            </p>
          </div>
          <div className="home-focus-actions">
            <ReaderLink
              to={{ view: 'applications', applicationId: data.nextEvent.app.id }}
              navigate={navigate}
              className="clean-text-link"
            >
              Preparar entrevista →
            </ReaderLink>
          </div>
        </section>
      ) : null}

      {/* Asymmetric two-column layout: Primary lists on left, quiet visual rail on right */}
      <div className="home-columns">
        <div className="home-main-col">
          {/* Applications flat list */}
          <section className="clean-section" aria-label="Postulaciones">
            <div className="clean-section-head">
              <h2>Postulaciones</h2>
              <div className="clean-section-right">
                <div className="clean-tabs" role="tablist" aria-label="Filtrar postulaciones">
                  {(
                    [
                      ['all', 'Todas'],
                      ['active', 'En curso'],
                      ['prep', 'Preparación'],
                      ['offer', 'Ofertas'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={activePipeline === id}
                      className={activePipeline === id ? 'clean-tab is-active' : 'clean-tab'}
                      onClick={() => setActivePipeline(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <ReaderLink to={{ view: 'applications' }} navigate={navigate} className="clean-text-link">
                  Ver todas ({data.totalApps}) →
                </ReaderLink>
              </div>
            </div>

            {shownApps.length > 0 ? (
              <ul className="clean-list">
                {shownApps.slice(0, 6).map((app) => {
                  const status = data.statuses.get(app.statusId)
                  return (
                    <li key={app.id}>
                      <ReaderLink
                        to={{ view: 'applications', applicationId: app.id }}
                        navigate={navigate}
                        className="clean-row"
                      >
                        <span className="clean-row-primary">
                          <span
                            className="clean-dot"
                            style={{ background: status?.color ?? '#8b8799' }}
                            aria-hidden="true"
                          />
                          <strong>{app.company}</strong>
                          <span className="clean-row-muted">{app.title}</span>
                        </span>
                        <span className="clean-row-meta">
                          <span>{status?.name ?? 'En curso'}</span>
                        </span>
                      </ReaderLink>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="clean-empty-line">
                No hay postulaciones en esta vista.{' '}
                <ReaderLink to={{ view: 'applications' }} navigate={navigate} className="clean-text-link">
                  Abrir postulaciones →
                </ReaderLink>
              </p>
            )}
          </section>

          {/* Recent collaboration activity */}
          <section className="clean-section" aria-label="Actividad reciente">
            <div className="clean-section-head">
              <h2>Actividad reciente</h2>
              <ReaderLink to={{ view: 'integrations' }} navigate={navigate} className="clean-text-link">
                Historial completo →
              </ReaderLink>
            </div>

            {data.recentActivity.length > 0 ? (
              <ul className="clean-list">
                {data.recentActivity.map((event) => (
                  <li key={event.id} className="clean-row is-static">
                    <span className="clean-row-primary">
                      <span className={`clean-dot is-source-${event.source}`} aria-hidden="true" />
                      <strong>{event.title}</strong>
                      <span className="clean-row-muted">{SOURCE_META[event.source].name}</span>
                    </span>
                    <time className="clean-row-time" dateTime={event.at}>
                      {relativeTime(event.at, now) || formatDateTime(event.at)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="clean-empty-line">
                Todavía no hay actividad registrada de tus integraciones.{' '}
                <ReaderLink to={{ view: 'integrations' }} navigate={navigate} className="clean-text-link">
                  Configurar integraciones →
                </ReaderLink>
              </p>
            )}
          </section>
        </div>

        {/* Quiet right rail with clean visual previews for Mi sitio & CVs */}
        <aside className="home-rail" aria-label="Sitio personal, CVs y conectores">
          <section className="rail-block">
            <div className="rail-head">
              <h3>Sitio personal</h3>
              <ReaderLink to={{ view: 'site' }} navigate={navigate} className="clean-text-link">
                Editar →
              </ReaderLink>
            </div>
            <ReaderLink to={{ view: 'site' }} navigate={navigate} className="home-site-preview">
              <img src={data.siteCover} alt="Vista previa de tu sitio personal" loading="lazy" />
            </ReaderLink>
            <p className="rail-site-line">
              <span className={doc.personalSite.published ? 'clean-dot is-live' : 'clean-dot'} aria-hidden="true" />
              <span>
                {doc.personalSite.published && doc.personalSite.customDomain
                  ? doc.personalSite.customDomain
                  : 'Borrador privado'}
              </span>
            </p>
            <p className="rail-muted">{doc.personalSite.works.length} proyectos publicados</p>
          </section>

          <section className="rail-block">
            <div className="rail-head">
              <h3>CVs</h3>
              <ReaderLink to={{ view: 'cvs' }} navigate={navigate} className="clean-text-link">
                Todos ({data.rankedCvs.length}) →
              </ReaderLink>
            </div>
            {data.rankedCvs.length > 0 ? (
              <ul className="rail-list">
                {data.rankedCvs.slice(0, 4).map(({ cv, match }) => (
                  <li key={cv.id}>
                    <ReaderLink to={{ view: 'cvs', cvId: cv.id }} navigate={navigate} className="rail-row home-cv-rail-row">
                      <span className="home-cv-rail-left">
                        <MiniCvThumb />
                        <span className="home-cv-rail-text">
                          <span className="rail-row-label">{cv.company || cv.title || 'CV a medida'}</span>
                          <small>{cv.position || `v${Math.max(1, cv.versions.length)}`}</small>
                        </span>
                      </span>
                      <span className="rail-row-num">{match ? `${match.percent}%` : '—'}</span>
                    </ReaderLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rail-muted">Sin CVs todavía.</p>
            )}
          </section>

          <section className="rail-block">
            <div className="rail-head">
              <h3>Conectores</h3>
              <ReaderLink to={{ view: 'integrations' }} navigate={navigate} className="clean-text-link">
                Gestionar →
              </ReaderLink>
            </div>
            <ul className="rail-list">
              <li className="rail-row is-static">
                <span className="rail-row-label">Asistentes MCP</span>
                <span className={data.aiReady ? 'rail-status is-on' : 'rail-status'}>
                  <span className={data.aiReady ? 'clean-dot is-live' : 'clean-dot'} aria-hidden="true" />
                  {data.aiReady ? 'Activo' : 'Sin conectar'}
                </span>
              </li>
              <li className="rail-row is-static">
                <span className="rail-row-label">Gmail</span>
                <span className={data.gmailReady ? 'rail-status is-on' : 'rail-status'}>
                  <span className={data.gmailReady ? 'clean-dot is-live' : 'clean-dot'} aria-hidden="true" />
                  {data.gmailReady ? 'Activo' : 'Disponible'}
                </span>
              </li>
              <li className="rail-row is-static">
                <span className="rail-row-label">Google Calendar</span>
                <span className={data.calendarReady ? 'rail-status is-on' : 'rail-status'}>
                  <span className={data.calendarReady ? 'clean-dot is-live' : 'clean-dot'} aria-hidden="true" />
                  {data.calendarReady ? 'Activo' : 'Disponible'}
                </span>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  )
}
