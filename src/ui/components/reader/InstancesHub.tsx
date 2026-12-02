import { useEffect, useMemo, useRef, useState } from 'react'
import { fold, lastActivity, upcomingEvents } from '../../../domain/applicationFilters'
import type { Application } from '../../../domain/applications'
import { deleteCv } from '../../../domain/documentOps'
import { computeCvMatch, type CvMatchSummary } from '../../../domain/instanceMatch'
import type { Cv, ResumeDocument } from '../../../domain/model'
import { submissions } from '../../../domain/submissions'
import { formatDateTime, formatDay, relativeTime } from '../../format'
import { StatusPill } from '../applications/StatusPill'
import { AssistantRequest, EmptyState, ReaderDialog, ReaderLink, type AssistantContext, type Navigate } from './ReaderShared'
import { WorkspaceIcon } from './WorkspaceIcon'

const buildPrompt =
  'Prepará una instancia de CV en Retro Summer Memo para el aviso que te voy a compartir, usando mi CV Master. Creá la oportunidad en preparación si corresponde, revisá el matcheo con el aviso y devolveme el enlace a la versión generada.'

type Scope = 'all' | 'linked' | 'cv-only' | 'active' | 'closed'

type HubItem = {
  key: string
  cv?: Cv
  application?: Application
  match: CvMatchSummary | null
  sortKey: string
}

export function InstancesHub({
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
  const [scope, setScope] = useState<Scope>('all')
  const [now, setNow] = useState(() => new Date())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const selectAllRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const statuses = useMemo(
    () => new Map(doc.applicationStatuses.map((status) => [status.id, status])),
    [doc.applicationStatuses],
  )

  const items = useMemo<HubItem[]>(() => {
    const claimedAppIds = new Set<string>()
    const result: HubItem[] = []

    for (const cv of doc.cvs) {
      const related = doc.applications.filter(
        (app) =>
          (app.attachment?.kind === 'cv' && app.attachment.cvId === cv.id) ||
          submissions(app).some((sub) => sub.cvId === cv.id),
      )

      const cvDate = cv.versions.at(-1)?.createdAt ?? ''

      if (related.length === 0) {
        result.push({
          key: `cv:${cv.id}`,
          cv,
          match: computeCvMatch(cv, doc),
          sortKey: cvDate,
        })
      } else {
        for (const app of related) {
          claimedAppIds.add(app.id)
          const appDate = lastActivity(app, now)
          result.push({
            key: `pair:${cv.id}:${app.id}`,
            cv,
            application: app,
            match: computeCvMatch(cv, doc, app.posting),
            sortKey: appDate > cvDate ? appDate : cvDate,
          })
        }
      }
    }

    for (const app of doc.applications) {
      if (claimedAppIds.has(app.id)) continue
      result.push({
        key: `app:${app.id}`,
        application: app,
        match: null,
        sortKey: lastActivity(app, now),
      })
    }

    return result.sort((a, b) => b.sortKey.localeCompare(a.sortKey))
  }, [doc, now])

  const upcoming = useMemo(
    () =>
      doc.applications
        .flatMap((application) => upcomingEvents(application, now).map((event) => ({ application, event })))
        .sort((a, b) => a.event.at.localeCompare(b.event.at)),
    [doc.applications, now],
  )

  const needle = fold(query.trim())

  const visible = useMemo(() => {
    return items.filter(({ cv, application }) => {
      if (scope === 'linked' && !application) return false
      if (scope === 'cv-only' && application) return false
      if (scope === 'active' || scope === 'closed') {
        if (!application) return false
        const kind = statuses.get(application.statusId)?.kind
        const isClosed = kind === 'offer' || kind === 'rejected' || kind === 'withdrawn'
        if (scope === 'closed' && !isClosed) return false
        if (scope === 'active' && (isClosed || kind === 'preparation')) return false
      }
      if (!needle) return true
      const text = fold(
        [
          cv?.title,
          cv?.position,
          cv?.company,
          application?.company,
          application?.title,
          application?.location,
        ]
          .filter(Boolean)
          .join(' '),
      )
      return text.includes(needle)
    })
  }, [items, scope, statuses, needle])

  const counts = useMemo(() => {
    let linked = 0
    let cvOnly = 0
    let active = 0
    let closed = 0
    for (const item of items) {
      if (!item.application) {
        cvOnly++
      } else {
        linked++
        const kind = statuses.get(item.application.statusId)?.kind
        if (kind === 'offer' || kind === 'rejected' || kind === 'withdrawn') closed++
        else if (kind !== 'preparation') active++
      }
    }
    return { all: items.length, linked, cvOnly, active, closed }
  }, [items, statuses])

  const existingCvIds = useMemo(() => new Set(doc.cvs.map((cv) => cv.id)), [doc.cvs])
  const activeSelectedIds = useMemo(
    () => new Set([...selectedIds].filter((id) => existingCvIds.has(id))),
    [selectedIds, existingCvIds],
  )

  const selectableCvIds = useMemo(() => {
    const ids: string[] = []
    const seen = new Set<string>()
    for (const item of visible) {
      if (item.cv && !seen.has(item.cv.id)) {
        seen.add(item.cv.id)
        ids.push(item.cv.id)
      }
    }
    return ids
  }, [visible])

  const selectedVisibleCount = selectableCvIds.filter((id) => activeSelectedIds.has(id)).length
  const allVisibleSelected = selectableCvIds.length > 0 && selectedVisibleCount === selectableCvIds.length
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected
  }, [someVisibleSelected])

  const hasLinkedApplication = useMemo(
    () =>
      items.some(
        (item) => item.cv && activeSelectedIds.has(item.cv.id) && Boolean(item.application),
      ),
    [items, activeSelectedIds],
  )

  function toggleCv(cvId: string) {
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => existingCvIds.has(id)))
      if (next.has(cvId)) next.delete(cvId)
      else next.add(cvId)
      return next
    })
  }

  function toggleAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => existingCvIds.has(id)))
      if (allVisibleSelected) {
        for (const id of selectableCvIds) next.delete(id)
      } else {
        for (const id of selectableCvIds) next.add(id)
      }
      return next
    })
  }

  async function confirmDeleteSelected() {
    if (activeSelectedIds.size === 0 || deleting) return
    setDeleting(true)
    const idsToDelete = [...activeSelectedIds]
    try {
      await onUpdateDocument((current) => {
        let next = current
        for (const id of idsToDelete) next = deleteCv(next, id)
        return next
      })
      setSelectedIds(new Set())
      setConfirmDeleteOpen(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main className="reader-page hub-page" id="reader-content" tabIndex={-1}>
      <div className="reader-page-heading">
        <div>
          <h1>Instancias</h1>
          <p>Tus CVs a medida nacidos del Master, su nivel de ajuste y el estado de cada postulación.</p>
        </div>
        <AssistantRequest label="Nueva instancia para un aviso" prompt={buildPrompt} assistant={assistant} />
      </div>

      {upcoming.length > 0 ? (
        <section className="hub-upcoming" aria-label="Próximos eventos">
          <div className="hub-upcoming-head">
            <WorkspaceIcon name="calendar" size={15} />
            <strong>Próximos eventos</strong>
          </div>
          <div className="hub-upcoming-list">
            {upcoming.slice(0, 3).map(({ application, event }) => (
              <ReaderLink
                key={event.id}
                to={{ view: 'applications', applicationId: application.id }}
                navigate={navigate}
                className="hub-upcoming-item"
              >
                <time dateTime={event.at}>{formatDateTime(event.at)}</time>
                <strong>{application.company}</strong>
                <span>{event.text || event.kind}</span>
              </ReaderLink>
            ))}
          </div>
        </section>
      ) : null}

      {items.length > 0 ? (
        <>
          <div className="hub-toolbar">
            <input
              type="search"
              className="career-search"
              aria-label="Buscar instancias o postulaciones"
              placeholder="Buscar por empresa, puesto o título…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="hub-tabs" role="group" aria-label="Filtrar instancias">
              {(
                [
                  ['all', `Todas (${counts.all})`],
                  ['linked', `Con postulación (${counts.linked})`],
                  ['cv-only', `Solo CV (${counts.cvOnly})`],
                  ['active', `En curso (${counts.active})`],
                  ['closed', `Cerradas (${counts.closed})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={scope === id}
                  onClick={() => setScope(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeSelectedIds.size > 0 ? (
            <div className="hub-selection-bar" role="region" aria-label="Acciones sobre instancias seleccionadas">
              <span>
                {activeSelectedIds.size} {activeSelectedIds.size === 1 ? 'instancia seleccionada' : 'instancias seleccionadas'}
              </span>
              <div className="hub-selection-actions">
                <button
                  type="button"
                  className="reader-button"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Deseleccionar
                </button>
                <button
                  type="button"
                  className="reader-button is-danger"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  Eliminar seleccionadas
                </button>
              </div>
            </div>
          ) : null}

          {visible.length > 0 ? (
            <div className="hub-table-wrap">
              <table className="hub-table">
                <thead>
                  <tr>
                    <th scope="col" className="hub-col-check">
                      {selectableCvIds.length > 0 ? (
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          className="hub-checkbox"
                          aria-label="Seleccionar todas las instancias visibles"
                          checked={allVisibleSelected}
                          onChange={toggleAllVisible}
                        />
                      ) : null}
                    </th>
                    <th scope="col">Puesto / CV</th>
                    <th scope="col">Empresa</th>
                    <th scope="col">Etapa</th>
                    <th scope="col">Match</th>
                    <th scope="col">Fechas</th>
                    <th scope="col" className="sr-only">Abrir</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ key, cv, application, match }) => {
                    const recent = cv?.versions.at(-1)
                    const company = application?.company || cv?.company || '—'
                    const title = application?.title || cv?.title || cv?.position || 'Instancia sin título'
                    const nextEvent = application ? upcomingEvents(application, now)[0] : undefined
                    const sentCount = application ? submissions(application).length : 0
                    const targetRoute = cv
                      ? { view: 'cvs' as const, cvId: cv.id, versionId: recent?.id }
                      : application
                        ? { view: 'applications' as const, applicationId: application.id }
                        : null

                    function openRow() {
                      if (targetRoute) navigate(targetRoute)
                    }

                    return (
                      <tr
                        key={key}
                        className={[
                          'hub-table-row',
                          targetRoute ? 'is-clickable' : '',
                          cv && activeSelectedIds.has(cv.id) ? 'is-selected' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        tabIndex={targetRoute ? 0 : undefined}
                        onClick={openRow}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            openRow()
                          }
                        }}
                      >
                        <td
                          className="hub-cell-check"
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => event.stopPropagation()}
                        >
                          {cv ? (
                            <input
                              type="checkbox"
                              className="hub-checkbox"
                              aria-label={`Seleccionar ${title}`}
                              checked={activeSelectedIds.has(cv.id)}
                              onChange={() => toggleCv(cv.id)}
                            />
                          ) : null}
                        </td>
                        <td className="hub-cell-title">
                          <div className="hub-cell-title-main">
                            <span className="hub-mark" aria-hidden="true">
                              {(company !== '—' ? company : title).slice(0, 1).toLocaleUpperCase()}
                            </span>
                            <div>
                              <strong>{title}</strong>
                              <div className="hub-row-sub">
                                {cv ? (
                                  <span className="hub-version-tag">
                                    {recent
                                      ? recent.snapshot.placeholder
                                        ? `v${cv.versions.length} · borrador`
                                        : `v${cv.versions.length}`
                                      : 'sin generar'}
                                  </span>
                                ) : (
                                  <span className="hub-version-tag is-empty">Sin CV</span>
                                )}
                                {sentCount > 0 ? <span className="hub-sent-note">Enviado</span> : null}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="hub-cell-company">{company}</td>
                        <td className="hub-cell-status">
                          {application ? (
                            <StatusPill status={statuses.get(application.statusId)} />
                          ) : (
                            <span className="hub-unlinked-pill">Sin postulación</span>
                          )}
                        </td>
                        <td className="hub-cell-match">
                          {match ? (
                            <MatchBadge match={match} />
                          ) : (
                            <span className="hub-match-empty" title="Sumá el texto del aviso para medir el ajuste">
                              —
                            </span>
                          )}
                        </td>
                        <td className="hub-cell-date">
                          {nextEvent ? (
                            <span className="hub-next-event">Próx: {formatDateTime(nextEvent.at)}</span>
                          ) : application ? (
                            <span className="hub-muted-date">{relativeTime(lastActivity(application, now))}</span>
                          ) : recent?.createdAt ? (
                            <span className="hub-muted-date">{formatDay(recent.createdAt)}</span>
                          ) : (
                            <span className="hub-match-empty">—</span>
                          )}
                        </td>
                        <td className="hub-cell-arrow" aria-hidden="true">→</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon="cvs" title="Sin coincidencias">
              <p>Probá con otro término o cambiá el filtro.</p>
              <button
                type="button"
                className="reader-button"
                onClick={() => {
                  setQuery('')
                  setScope('all')
                }}
              >
                Ver todas
              </button>
            </EmptyState>
          )}
        </>
      ) : (
        <EmptyState icon="cvs" title="Todavía no creaste instancias">
          <p>
            Compartí un aviso laboral con tu asistente. Arma un CV a medida desde tu Master, calcula el ajuste con la búsqueda y registra la postulación acá.
          </p>
          <AssistantRequest label="Crear mi primera instancia" prompt={buildPrompt} assistant={assistant} />
        </EmptyState>
      )}

      {confirmDeleteOpen ? (
        <ReaderDialog
          title={activeSelectedIds.size === 1 ? 'Eliminar instancia' : 'Eliminar instancias'}
          onClose={() => { if (!deleting) setConfirmDeleteOpen(false) }}
        >
          <p>
            ¿Seguro que querés eliminar{' '}
            {activeSelectedIds.size === 1 ? 'esta instancia de CV' : `estas ${activeSelectedIds.size} instancias de CV`}? Esta acción no se puede deshacer.
          </p>
          {hasLinkedApplication ? (
            <p className="reader-note">Las postulaciones asociadas se conservan.</p>
          ) : null}
          <div className="reader-actions">
            <button
              type="button"
              className="reader-button is-danger"
              disabled={deleting}
              onClick={() => void confirmDeleteSelected()}
            >
              {deleting ? 'Eliminando…' : 'Eliminar'}
            </button>
            <button
              type="button"
              className="reader-button"
              disabled={deleting}
              onClick={() => setConfirmDeleteOpen(false)}
            >
              Cancelar
            </button>
          </div>
        </ReaderDialog>
      ) : null}
    </main>
  )
}

function MatchBadge({ match }: { match: CvMatchSummary }) {
  const tone = match.percent >= 75 ? 'is-high' : match.percent >= 45 ? 'is-mid' : 'is-low'
  return (
    <div
      className={`hub-match ${tone}`}
      title={`${match.covered.length} de ${match.total} términos del aviso presentes${match.backedMissing.length ? ` · ${match.backedMissing.length} más en tu Master` : ''}`}
    >
      <div className="hub-match-head">
        <strong>{match.percent}%</strong>
        <span>match</span>
      </div>
      <div className="hub-match-bar" aria-hidden="true">
        <span style={{ width: `${Math.max(8, match.percent)}%` }} />
      </div>
      {match.backedMissing.length > 0 ? (
        <small>+{match.backedMissing.length} en tu Master</small>
      ) : null}
    </div>
  )
}
