import { useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import {
  applicationChannel,
  buildStagePrompt,
  companionNudge,
  eventKindLabel,
  formatEventCountdown,
  nextPipelineStage,
  partitionPipeline,
  stageHistory,
} from '../../../../domain/applicationCompanion'
import { upcomingEvents } from '../../../../domain/applicationFilters'
import {
  addApplicationEvent,
  addApplicationNote,
  findDuplicates,
  moveApplication,
  removeApplicationNote,
  updateApplication,
  type Application,
  type ApplicationAttachment,
} from '../../../../domain/applications'
import type { ResumeDocument } from '../../../../domain/model'
import { markApplicationSent, submissions } from '../../../../domain/submissions'
import { safeExternalUrl } from '../../../externalUrl'
import { formatDateTime, formatDay, relativeTime, todayYmd } from '../../../format'
import { CvAttachmentPicker } from '../../applications/CvAttachmentPicker'
import { DuplicateAlert } from '../../applications/DuplicateAlert'
import { StatusDot, StatusPill } from '../../applications/StatusPill'
import { AssistantRequest, ReaderLink, type AssistantContext, type Navigate } from '../ReaderShared'
import { WorkspaceIcon } from '../WorkspaceIcon'
import { ApplicationQuickModal, type ApplicationModalValues } from './ApplicationQuickModal'

const SCHEDULE_KINDS = [
  { id: 'interview', label: 'Entrevista' },
  { id: 'call', label: 'Llamada' },
  { id: 'challenge', label: 'Challenge / entrega' },
  { id: 'meeting', label: 'Reunión' },
  { id: 'task', label: 'Seguimiento / tarea' },
  { id: 'email', label: 'Mail' },
] as const

const STRUCTURED_EXTRA_KEYS = new Set([
  'channel', 'canal', 'source', 'fuente', 'portal',
  'recruiter', 'contacto', 'contact',
  'modality', 'modalidad',
  'salary', 'salario', 'compensation',
  'referral', 'referido',
])

function readExtra(application: Application, keys: string[]): string {
  const extra = application.extra
  if (!extra) return ''
  for (const key of keys) {
    const value = extra[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function defaultTomorrowDateTime(): string {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(10, 0, 0, 0)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T${pad(tomorrow.getHours())}:${pad(tomorrow.getMinutes())}`
}

export function ApplicationWorkspace({
  application,
  document: doc,
  navigate,
  assistant,
  now,
  onUpdateDocument,
}: {
  application: Application
  document: ResumeDocument
  navigate: Navigate
  assistant: AssistantContext
  now: Date
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}) {
  const [noteText, setNoteText] = useState('')
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [eventKind, setEventKind] = useState<string>('interview')
  const [eventAt, setEventAt] = useState(defaultTomorrowDateTime)
  const [eventText, setEventText] = useState('')

  const [sendOpen, setSendOpen] = useState(false)
  const [sendDate, setSendDate] = useState(() => application.appliedOn || todayYmd())
  const [sendChannel, setSendChannel] = useState(() => applicationChannel(application))
  const [sendCvKey, setSendCvKey] = useState(() => {
    const att = application.attachment
    if (att?.kind !== 'cv') return ''
    const cv = doc.cvs.find((item) => item.id === att.cvId)
    const version = att.versionId
      ? cv?.versions.find((item) => item.id === att.versionId)
      : cv?.versions.at(-1)
    if (!cv || !version || version.snapshot.placeholder) return ''
    return `${cv.id}::${version.id}`
  })
  const [sendNote, setSendNote] = useState('')
  const [sendError, setSendError] = useState('')

  const [editingMeta, setEditingMeta] = useState(false)
  const [draftChannel, setDraftChannel] = useState('')
  const [draftRecruiter, setDraftRecruiter] = useState('')
  const [draftModality, setDraftModality] = useState('')
  const [draftSalary, setDraftSalary] = useState('')
  const [draftReferral, setDraftReferral] = useState('')

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')

  const statuses = doc.applicationStatuses
  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses])
  const currentStatus = statusById.get(application.statusId)
  const { journey, closing } = useMemo(() => partitionPipeline(statuses), [statuses])
  const reached = useMemo(() => stageHistory(application), [application])
  const nextStage = useMemo(() => nextPipelineStage(application, statuses), [application, statuses])
  const nudge = useMemo(() => companionNudge(application, statuses, now), [application, statuses, now])
  const related = useMemo(() => findDuplicates(doc.applications, application, application.id), [doc.applications, application])

  const upcoming = useMemo(() => upcomingEvents(application, now), [application, now])
  const scheduledIds = useMemo(() => new Set(upcoming.map((event) => event.id)), [upcoming])
  const history = useMemo(
    () => [...application.events].filter((event) => !scheduledIds.has(event.id)).sort((a, b) => b.at.localeCompare(a.at)),
    [application.events, scheduledIds],
  )

  const sentList = useMemo(() => submissions(application), [application])
  const attachment = application.attachment
  const attachedCv = attachment?.kind === 'cv' ? doc.cvs.find((item) => item.id === attachment.cvId) : undefined
  const attachedVersion =
    attachment?.kind === 'cv'
      ? (attachment.versionId ? attachedCv?.versions.find((item) => item.id === attachment.versionId) : attachedCv?.versions.at(-1))
      : undefined
  const stagePrompt = buildStagePrompt(application, currentStatus, attachedCv, now)

  const selectableVersions = useMemo(
    () =>
      doc.cvs.flatMap((cv) =>
        [...cv.versions]
          .reverse()
          .filter((version) => !version.snapshot.placeholder)
          .map((version) => ({
            key: `${cv.id}::${version.id}`,
            cvId: cv.id,
            versionId: version.id,
            label: `${cv.title} · v${cv.versions.indexOf(version) + 1} (${formatDay(version.createdAt)})`,
          })),
      ),
    [doc.cvs],
  )

  const channel = applicationChannel(application)
  const recruiter = readExtra(application, ['recruiter', 'contacto', 'contact'])
  const modality = readExtra(application, ['modality', 'modalidad'])
  const salary = readExtra(application, ['salary', 'salario', 'compensation'])
  const referral = readExtra(application, ['referral', 'referido'])
  const otherExtra = useMemo(
    () =>
      application.extra
        ? Object.entries(application.extra).filter(([key, value]) => !STRUCTURED_EXTRA_KEYS.has(key.toLowerCase()) && value !== '' && value !== null && value !== undefined)
        : [],
    [application.extra],
  )

  const url = safeExternalUrl(application.url)
  const currentJourneyIndex = journey.findIndex((status) => status.id === application.statusId)

  function flash(message: string) {
    setFeedback(message)
    window.setTimeout(() => setFeedback((current) => (current === message ? '' : current)), 3000)
  }

  async function replaceApplication(updater: (current: Application) => Application, message?: string) {
    setSaving(true)
    try {
      await onUpdateDocument((current) => ({
        ...current,
        applications: current.applications.map((item) => (item.id === application.id ? updater(item) : item)),
      }))
      if (message) flash(message)
    } finally {
      setSaving(false)
    }
  }

  async function handleMoveStatus(statusId: string) {
    if (statusId === application.statusId) return
    const label = statusById.get(statusId)?.name ?? 'nueva etapa'
    await replaceApplication((item) => moveApplication(item, statusId), `Pasó a «${label}»`)
  }

  async function handleAddNote(event?: FormEvent) {
    event?.preventDefault()
    if (!noteText.trim() || saving) return
    const text = noteText.trim()
    setNoteText('')
    await replaceApplication((item) => addApplicationNote(item, text), 'Nota agregada')
  }

  async function handleAddEvent(event: FormEvent) {
    event.preventDefault()
    if (!eventText.trim() || !eventAt || saving) return
    const iso = new Date(eventAt).toISOString()
    const text = eventText.trim()
    setEventText('')
    setScheduleOpen(false)
    await replaceApplication((item) => addApplicationEvent(item, { kind: eventKind, at: iso, text }), 'Instancia agendada')
  }

  async function handleRemoveEvent(eventId: string) {
    await replaceApplication((item) => removeApplicationNote(item, eventId), 'Evento eliminado')
  }

  async function handleAttachmentChange(nextAttachment: ApplicationAttachment | null) {
    await replaceApplication((item) => updateApplication(item, { attachment: nextAttachment }), 'CV asociado actualizado')
  }

  async function handleRecordSent(event: FormEvent) {
    event.preventDefault()
    setSendError('')
    const [cvId, versionId] = sendCvKey ? sendCvKey.split('::') : ['', '']
    setSaving(true)
    try {
      await onUpdateDocument((current) =>
        markApplicationSent(current, application.id, {
          sentOn: sendDate || todayYmd(),
          ...(cvId && versionId ? { cvId, versionId } : {}),
          ...(sendChannel.trim() ? { channel: sendChannel.trim() } : {}),
          ...(sendNote.trim() ? { note: sendNote.trim() } : {}),
        }),
      )
      setSendOpen(false)
      setSendNote('')
      flash('Envío registrado en tu historial')
    } catch (reason) {
      setSendError(reason instanceof Error ? reason.message : 'No se pudo registrar el envío.')
    } finally {
      setSaving(false)
    }
  }

  function openMetaEditor() {
    setDraftChannel(channel)
    setDraftRecruiter(recruiter)
    setDraftModality(modality)
    setDraftSalary(salary)
    setDraftReferral(referral)
    setEditingMeta(true)
  }

  async function handleSaveMeta(event: FormEvent) {
    event.preventDefault()
    const nextExtra: Record<string, unknown> = { ...(application.extra ?? {}) }
    const assign = (key: string, value: string) => {
      if (value.trim()) nextExtra[key] = value.trim()
      else delete nextExtra[key]
    }
    assign('channel', draftChannel)
    assign('recruiter', draftRecruiter)
    assign('modality', draftModality)
    assign('salary', draftSalary)
    assign('referral', draftReferral)
    setEditingMeta(false)
    await replaceApplication(
      (item) => updateApplication(item, { extra: Object.keys(nextExtra).length > 0 ? nextExtra : undefined }),
      'Ficha actualizada',
    )
  }

  async function handleEditModalSubmit(values: ApplicationModalValues) {
    const nextExtra: Record<string, unknown> = { ...(application.extra ?? {}) }
    const assign = (key: string, value: string) => {
      if (value.trim()) nextExtra[key] = value.trim()
      else delete nextExtra[key]
    }
    assign('channel', values.channel)
    assign('modality', values.modality)
    assign('salary', values.salary)
    assign('recruiter', values.recruiter)

    await replaceApplication(
      (item) =>
        updateApplication(item, {
          company: values.company.trim(),
          title: values.title.trim(),
          url: values.url.trim(),
          location: values.location.trim(),
          appliedOn: values.appliedOn,
          posting: values.posting,
          attachment: values.attachment,
          extra: Object.keys(nextExtra).length > 0 ? nextExtra : undefined,
        }),
      'Datos actualizados',
    )
    setEditModalOpen(false)
  }

  async function handleDelete() {
    setSaving(true)
    try {
      await onUpdateDocument((current) => ({
        ...current,
        applications: current.applications.filter((item) => item.id !== application.id),
      }))
      navigate({ view: 'applications' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="app-workspace">
      <div className="app-ws-nav">
        <ReaderLink to={{ view: 'applications' }} navigate={navigate} className="reader-back">
          ← Postulaciones
        </ReaderLink>
        {feedback ? (
          <span className="app-ws-feedback" role="status">
            <WorkspaceIcon name="check" size={14} />
            {feedback}
          </span>
        ) : null}
      </div>

      {/* Header */}
      <header className="app-ws-head">
        <div className="app-ws-title-block">
          <div className="app-ws-badges">
            <StatusPill status={currentStatus} />
            {channel ? <span className="tracker-channel-pill">{channel}</span> : null}
            {modality ? <span className="tracker-channel-pill">{modality}</span> : null}
            {application.appliedOn ? (
              <span className="app-ws-date-meta">Enviada el {formatDay(application.appliedOn)}</span>
            ) : (
              <span className="app-ws-date-meta">Envío sin registrar</span>
            )}
          </div>
          <h1>{application.company || 'Sin empresa'}</h1>
          <p className="app-ws-role">
            {application.title || 'Sin puesto'}
            {application.location ? ` · ${application.location}` : ''}
            {url ? (
              <>
                {' · '}
                <a href={url} target="_blank" rel="noreferrer">
                  Ver aviso original ↗
                </a>
              </>
            ) : null}
          </p>
        </div>

        <div className="app-ws-head-actions">
          <AssistantRequest label={stagePrompt.label} prompt={stagePrompt.prompt} assistant={assistant} />
          <button type="button" className="reader-button" onClick={() => setEditModalOpen(true)}>
            Editar
          </button>
          {confirmDelete ? (
            <span className="app-delete-confirm">
              <button type="button" className="reader-button is-danger" disabled={saving} onClick={() => void handleDelete()}>
                Confirmar borrar
              </button>
              <button type="button" className="reader-button" onClick={() => setConfirmDelete(false)}>
                No
              </button>
            </span>
          ) : (
            <button type="button" className="reader-button" onClick={() => setConfirmDelete(true)}>
              Eliminar
            </button>
          )}
        </div>
      </header>

      {/* Interactive Pipeline Stepper + Companion Banner */}
      <section className="app-stepper-card" aria-label="Progreso del proceso">
        <div className="app-stepper-track">
          {journey.map((status, index) => {
            const isCurrent = status.id === application.statusId
            const reachedAt = reached.get(status.id)
            const isPassed = !isCurrent && (Boolean(reachedAt) || (currentJourneyIndex > -1 && index < currentJourneyIndex))
            return (
              <button
                key={status.id}
                type="button"
                className={`stepper-step${isCurrent ? ' is-current' : isPassed ? ' is-passed' : ''}`}
                style={{ '--status': status.color } as CSSProperties}
                aria-current={isCurrent ? 'step' : undefined}
                disabled={saving}
                onClick={() => void handleMoveStatus(status.id)}
              >
                <span className="stepper-node" aria-hidden="true">
                  {isPassed ? <WorkspaceIcon name="check" size={12} /> : index + 1}
                </span>
                <span className="stepper-label">
                  <strong>{status.name}</strong>
                  <small>{reachedAt ? formatDay(reachedAt) : isCurrent ? 'Actual' : ''}</small>
                </span>
              </button>
            )
          })}
        </div>

        <div className={`app-nudge-bar is-${nudge.tone}`}>
          <div className="app-nudge-copy">
            <strong>{nudge.label}</strong>
            <p>{nudge.detail}</p>
          </div>

          <div className="app-nudge-actions">
            {currentStatus?.kind === 'preparation' ? (
              <button
                type="button"
                className="reader-button is-primary"
                onClick={() => setSendOpen((current) => !current)}
              >
                <WorkspaceIcon name="send" size={14} />
                Registrar envío
              </button>
            ) : nextStage ? (
              <button
                type="button"
                className="reader-button is-primary"
                disabled={saving}
                onClick={() => void handleMoveStatus(nextStage.id)}
              >
                Avanzar a {nextStage.name} →
              </button>
            ) : null}

            <button
              type="button"
              className="reader-button"
              onClick={() => setScheduleOpen((current) => !current)}
            >
              <WorkspaceIcon name="calendar" size={14} />
              Agendar instancia
            </button>

            {closing.length > 0 ? (
              <div className="app-closing-pills" role="group" aria-label="Cerrar proceso">
                {closing.map((status) => {
                  const isCurrent = status.id === application.statusId
                  return (
                    <button
                      key={status.id}
                      type="button"
                      className={isCurrent ? 'closing-pill is-current' : 'closing-pill'}
                      style={{ '--status': status.color } as CSSProperties}
                      disabled={saving}
                      onClick={() => void handleMoveStatus(status.id)}
                    >
                      {status.name}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Inline Record Submission Drawer */}
        {sendOpen ? (
          <form className="app-inline-drawer" onSubmit={handleRecordSent}>
            <div className="app-inline-drawer-head">
              <h3>Registrar envío real</h3>
              <button type="button" className="reader-icon" aria-label="Cerrar" onClick={() => setSendOpen(false)}>
                ×
              </button>
            </div>
            <div className="app-form-grid">
              <label className="app-field">
                <span>Fecha de envío</span>
                <input type="date" value={sendDate} required onChange={(event) => setSendDate(event.target.value)} />
              </label>
              <label className="app-field">
                <span>Portal / canal</span>
                <input
                  value={sendChannel}
                  placeholder="LinkedIn, Greenhouse, Referido…"
                  onChange={(event) => setSendChannel(event.target.value)}
                />
              </label>
            </div>
            <label className="app-field">
              <span>Versión exacta del CV que enviaste (opcional)</span>
              <select value={sendCvKey} onChange={(event) => setSendCvKey(event.target.value)}>
                <option value="">Sin versión fija (ej. LinkedIn Easy Apply / PDF externo)</option>
                {selectableVersions.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="app-field">
              <span>Nota del envío (opcional)</span>
              <input
                value={sendNote}
                placeholder="Ej. Envié cover letter corta, me refirió Juan…"
                onChange={(event) => setSendNote(event.target.value)}
              />
            </label>
            {sendError ? <p className="app-error-msg" role="alert">{sendError}</p> : null}
            <div className="app-form-buttons">
              <button type="submit" className="reader-button is-primary" disabled={saving}>
                Confirmar envío
              </button>
              <button type="button" className="reader-button" onClick={() => setSendOpen(false)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* Main 2-column detail grid */}
      <div className="reader-detail-grid app-ws-grid">
        <div className="app-ws-main">
          {/* Upcoming Schedule */}
          <section className="reader-panel">
            <div className="panel-head-row">
              <h2>Agenda e instancias próximas</h2>
              <button
                type="button"
                className="panel-inline-btn"
                onClick={() => setScheduleOpen((current) => !current)}
              >
                {scheduleOpen ? 'Cerrar' : '+ Agendar'}
              </button>
            </div>

            {scheduleOpen ? (
              <form className="app-schedule-form" onSubmit={handleAddEvent}>
                <div className="app-form-grid">
                  <label className="app-field">
                    <span>Tipo</span>
                    <select value={eventKind} onChange={(event) => setEventKind(event.target.value)}>
                      {SCHEDULE_KINDS.map((kind) => (
                        <option key={kind.id} value={kind.id}>
                          {kind.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="app-field">
                    <span>Fecha y hora</span>
                    <input
                      type="datetime-local"
                      value={eventAt}
                      required
                      onChange={(event) => setEventAt(event.target.value)}
                    />
                  </label>
                </div>
                <label className="app-field">
                  <span>Detalle</span>
                  <input
                    value={eventText}
                    required
                    placeholder="Ej. Entrevista técnica con equipo backend · Link Meet…"
                    onChange={(event) => setEventText(event.target.value)}
                  />
                </label>
                <div className="app-form-buttons">
                  <button type="submit" className="reader-button is-primary" disabled={!eventText.trim() || saving}>
                    Guardar en agenda
                  </button>
                  <button type="button" className="reader-button" onClick={() => setScheduleOpen(false)}>
                    Cancelar
                  </button>
                </div>
              </form>
            ) : null}

            {upcoming.length > 0 ? (
              <ul className="ws-upcoming-list">
                {upcoming.map((event) => (
                  <li key={event.id} className="ws-upcoming-item">
                    <span className="companion-countdown">{formatEventCountdown(event.at, now)}</span>
                    <div className="ws-upcoming-copy">
                      <strong>{eventKindLabel(event.kind)}</strong>
                      <p>{event.text}</p>
                      <time dateTime={event.at}>{formatDateTime(event.at)}</time>
                    </div>
                    <button
                      type="button"
                      className="reader-icon"
                      aria-label="Quitar evento"
                      title="Quitar evento"
                      onClick={() => void handleRemoveEvent(event.id)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : !scheduleOpen ? (
              <p className="reader-muted">
                Sin instancias agendadas todavía. Usá «+ Agendar» para anotar calls, entrevistas o fechas de entrega de challenges.
              </p>
            ) : null}
          </section>

          {/* Notes Composer + Full Process Timeline */}
          <section className="reader-panel">
            <h2>Bitácora e historial</h2>

            <form className="ws-note-composer" onSubmit={handleAddNote}>
              <textarea
                rows={2}
                aria-label="Agregar nota al proceso"
                value={noteText}
                placeholder="Anotá qué te preguntaron, feedback, sensaciones, contacto o próximos pasos… (⌘/Ctrl + Enter)"
                onChange={(event) => setNoteText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault()
                    void handleAddNote()
                  }
                }}
              />
              <div className="ws-note-actions">
                <span className="reader-muted">Se guarda en la etapa actual ({currentStatus?.name ?? 'actual'})</span>
                <button type="submit" className="reader-button is-primary" disabled={!noteText.trim() || saving}>
                  Agregar nota
                </button>
              </div>
            </form>

            <ol className="ws-timeline">
              {history.map((event) => {
                const eventStatus = statusById.get(event.statusId)
                const canDelete = event.kind !== 'status' && event.kind !== 'sent'
                return (
                  <li key={event.id} className={`ws-tl-item is-${event.kind}`}>
                    <StatusDot status={eventStatus} />
                    <div className="ws-tl-body">
                      {event.kind === 'status' ? (
                        <p>
                          Pasó a <strong>{eventStatus?.name ?? 'una etapa anterior'}</strong>
                        </p>
                      ) : event.kind === 'sent' ? (
                        <p className="ws-tl-sent">
                          <strong>Envío registrado</strong> · {event.text}
                        </p>
                      ) : event.kind === 'note' ? (
                        <p className="reader-prewrap">{event.text}</p>
                      ) : (
                        <p>
                          <strong>{eventKindLabel(event.kind)}</strong> · {event.text}
                        </p>
                      )}
                      <time dateTime={event.at}>
                        {formatDateTime(event.at)}
                        {relativeTime(event.at, now) ? ` · ${relativeTime(event.at, now)}` : ''}
                      </time>
                    </div>
                    {canDelete ? (
                      <button
                        type="button"
                        className="ws-tl-remove"
                        aria-label="Eliminar nota"
                        title="Eliminar"
                        onClick={() => void handleRemoveEvent(event.id)}
                      >
                        ×
                      </button>
                    ) : null}
                  </li>
                )
              })}
            </ol>
            <p className="reader-muted">Oportunidad creada el {formatDay(application.createdAt)}.</p>
          </section>

          {related.length > 0 ? (
            <section className="reader-panel">
              <DuplicateAlert
                matches={related}
                statuses={statuses}
                related
                onOpen={(id) => navigate({ view: 'applications', applicationId: id })}
              />
            </section>
          ) : null}

          {application.posting.trim() ? (
            <details className="reader-panel reader-disclosure">
              <summary>Aviso completo</summary>
              <p className="reader-prewrap">{application.posting}</p>
            </details>
          ) : null}
        </div>

        {/* Right Companion Sidebar */}
        <aside className="app-ws-side">
          <section className="reader-panel">
            <div className="panel-head-row">
              <h2>Qué envié y CV</h2>
              <button type="button" className="panel-inline-btn" onClick={() => setSendOpen(true)}>
                {sentList.length > 0 ? '+ Otro envío' : 'Registrar envío'}
              </button>
            </div>

            {sentList.length > 0 ? (
              <div className="ws-sent-list">
                {sentList.map((item, index) => {
                  const source = doc.cvs.find((cv) => cv.id === item.cvId)
                  const version = source?.versions.find((ver) => ver.id === item.versionId)
                  return (
                    <div className="ws-sent-item" key={`${item.versionId}-${index}`}>
                      <span className="tracker-sent-badge">Enviado · {formatDay(item.sentOn)}</span>
                      {source && version ? (
                        <ReaderLink
                          to={{ view: 'cvs', cvId: item.cvId, versionId: item.versionId }}
                          navigate={navigate}
                          className="ws-sent-link"
                        >
                          {source.title} · v{source.versions.indexOf(version) + 1} ↗
                        </ReaderLink>
                      ) : (
                        <p className="reader-muted">Versión histórica no disponible.</p>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="reader-muted">
                {application.appliedOn
                  ? `Envío registrado el ${formatDay(application.appliedOn)} (sin versión exacta de CV vinculada).`
                  : 'Todavía no registraste el envío. Preparar un CV no marca la postulación como enviada.'}
              </p>
            )}

            <div className="ws-cv-block">
              <h3>CV asociado</h3>
              <CvAttachmentPicker cvs={doc.cvs} value={application.attachment} onChange={(next) => void handleAttachmentChange(next)} />
              {attachedCv && attachedVersion ? (
                <ReaderLink
                  className="reader-button"
                  to={{ view: 'cvs', cvId: attachedCv.id, versionId: attachedVersion.id }}
                  navigate={navigate}
                >
                  Revisar CV (v{attachedCv.versions.indexOf(attachedVersion) + 1}) ↗
                </ReaderLink>
              ) : null}
            </div>
          </section>

          <section className="reader-panel">
            <div className="panel-head-row">
              <h2>Ficha del proceso</h2>
              <button
                type="button"
                className="panel-inline-btn"
                onClick={() => (editingMeta ? setEditingMeta(false) : openMetaEditor())}
              >
                {editingMeta ? 'Cancelar' : 'Editar'}
              </button>
            </div>

            {editingMeta ? (
              <form className="ws-meta-form" onSubmit={handleSaveMeta}>
                <label className="app-field">
                  <span>Portal / canal</span>
                  <input value={draftChannel} placeholder="LinkedIn, Referido…" onChange={(event) => setDraftChannel(event.target.value)} />
                </label>
                <label className="app-field">
                  <span>Recruiter / contacto</span>
                  <input value={draftRecruiter} placeholder="Nombre o LinkedIn" onChange={(event) => setDraftRecruiter(event.target.value)} />
                </label>
                <label className="app-field">
                  <span>Modalidad</span>
                  <select value={draftModality} onChange={(event) => setDraftModality(event.target.value)}>
                    <option value="">Sin especificar</option>
                    <option value="Remoto">Remoto</option>
                    <option value="Híbrido">Híbrido</option>
                    <option value="Presencial">Presencial</option>
                  </select>
                </label>
                <label className="app-field">
                  <span>Salario / pretensión</span>
                  <input value={draftSalary} placeholder="Ej. USD 5k–6k" onChange={(event) => setDraftSalary(event.target.value)} />
                </label>
                <label className="app-field">
                  <span>Referido por</span>
                  <input value={draftReferral} placeholder="Quién te recomendó" onChange={(event) => setDraftReferral(event.target.value)} />
                </label>
                <button type="submit" className="reader-button is-primary" disabled={saving}>
                  Guardar ficha
                </button>
              </form>
            ) : (
              <dl className="ws-meta-dl">
                <div>
                  <dt>Portal / canal</dt>
                  <dd>{channel || <span className="ws-meta-empty">Sin registrar</span>}</dd>
                </div>
                <div>
                  <dt>Recruiter / contacto</dt>
                  <dd>{recruiter || <span className="ws-meta-empty">Sin registrar</span>}</dd>
                </div>
                <div>
                  <dt>Modalidad</dt>
                  <dd>{modality || <span className="ws-meta-empty">Sin registrar</span>}</dd>
                </div>
                <div>
                  <dt>Salario / pretensión</dt>
                  <dd>{salary || <span className="ws-meta-empty">Sin registrar</span>}</dd>
                </div>
                {referral ? (
                  <div>
                    <dt>Referido por</dt>
                    <dd>{referral}</dd>
                  </div>
                ) : null}
                {otherExtra.map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </aside>
      </div>

      {editModalOpen ? (
        <ApplicationQuickModal
          initial={application}
          applications={doc.applications}
          statuses={statuses}
          cvs={doc.cvs}
          saving={saving}
          onSubmit={handleEditModalSubmit}
          onCancel={() => setEditModalOpen(false)}
          onOpenExisting={(id) => {
            setEditModalOpen(false)
            navigate({ view: 'applications', applicationId: id })
          }}
        />
      ) : null}
    </div>
  )
}
