import { useEffect, useState, type FormEvent } from 'react'
import { eventKindLabel, partitionPipeline, stageHistory } from '../../../domain/applicationCompanion'
import { addApplicationEvent, createApplication, moveApplication } from '../../../domain/applications'
import type { ResumeDocument } from '../../../domain/model'
import { reviewCv } from '../../../domain/cvReview'
import { submissions } from '../../../domain/submissions'
import { ResumePreview } from '../ResumePreview'
import { StatusPill } from '../applications/StatusPill'
import { downloadDoc, downloadPdf } from '../../download'
import { formatDateTime, formatDay } from '../../format'
import { InstancesHub } from './InstancesHub'
import { AssistantRequest, EmptyState, ReaderLink, type AssistantContext, type Navigate } from './ReaderShared'

const MEETING_KINDS = [
  { id: 'interview', label: 'Entrevista' },
  { id: 'meeting', label: 'Reunión' },
  { id: 'call', label: 'Llamada' },
  { id: 'challenge', label: 'Challenge' },
  { id: 'task', label: 'Seguimiento' },
  { id: 'email', label: 'Mail' },
] as const

function defaultMeetingDateTime(): string {
  const next = new Date()
  next.setDate(next.getDate() + 1)
  next.setHours(10, 0, 0, 0)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`
}

export function CvReader({ document: doc, cvId, versionId, navigate, assistant, onUpdateDocument }: {
  document: ResumeDocument
  cvId?: string
  versionId?: string
  navigate: Navigate
  assistant: AssistantContext
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}) {
  const [context, setContext] = useState(false)
  const [meetingOpen, setMeetingOpen] = useState(false)
  const [meetingKind, setMeetingKind] = useState<string>('interview')
  const [meetingAt, setMeetingAt] = useState(defaultMeetingDateTime)
  const [meetingText, setMeetingText] = useState('')
  const [savingTrack, setSavingTrack] = useState(false)
  const cv = doc.cvs.find((item) => item.id === cvId)
  const latest = cv?.versions.at(-1)
  const version = cv?.versions.find((item) => item.id === versionId)
  useEffect(() => {
    // Pin the reading location. A remote build must not replace the version being read.
    if (cvId && !versionId && latest) navigate({ view: 'cvs', cvId, versionId: latest.id }, true)
  }, [cvId, versionId, latest, navigate])

  if (!cvId) {
    return <InstancesHub document={doc} navigate={navigate} assistant={assistant} onUpdateDocument={onUpdateDocument} />
  }

  if (!cv || (versionId && !version)) return <main className="reader-page" id="reader-content" tabIndex={-1}><ReaderLink to={{ view: 'cvs' }} navigate={navigate} className="reader-back">← Instancias</ReaderLink><EmptyState title="Esta versión no está disponible"><p>El enlace puede ser antiguo o pertenecer a otra cuenta.</p>{cv && latest ? <ReaderLink to={{ view: 'cvs', cvId, versionId: latest.id }} navigate={navigate} className="reader-button">Abrir la última versión</ReaderLink> : null}</EmptyState></main>
  if (!version) return <main className="reader-page" id="reader-content" tabIndex={-1}><ReaderLink to={{ view: 'cvs' }} navigate={navigate} className="reader-back">← Instancias</ReaderLink><EmptyState title={latest ? 'Abriendo versión…' : 'Este CV todavía no tiene una versión generada'}><AssistantRequest assistant={assistant} prompt={`Generá una versión del CV ${cv.title} en Retro Summer Memo (cv_id=${cv.id}) y devolveme su enlace.`} /></EmptyState></main>

  const snapshot = version.snapshot
  const presentation = snapshot.presentation ?? { ...cv, sections: doc.sections }
  const number = cv.versions.indexOf(version) + 1
  const preview = <ResumePreview snapshot={snapshot} {...presentation} blocks={snapshot.blocks ?? []} />
  const related = doc.applications.filter((application) => (application.attachment?.kind === 'cv' && application.attachment.cvId === cv.id) || submissions(application).some((sent) => sent.cvId === cv.id))
  const primaryApp = related[0]
  const statusById = new Map(doc.applicationStatuses.map((status) => [status.id, status]))
  const currentStatus = primaryApp ? statusById.get(primaryApp.statusId) : undefined
  const { journey } = partitionPipeline(doc.applicationStatuses)
  const reachedStages = primaryApp ? stageHistory(primaryApp) : new Map<string, string>()

  const meetings = primaryApp
    ? [...primaryApp.events]
        .filter((event) => event.kind !== 'status')
        .sort((a, b) => b.at.localeCompare(a.at))
    : []

  async function handleStatusChange(nextStatusId: string) {
    if (!primaryApp || nextStatusId === primaryApp.statusId) return
    setSavingTrack(true)
    try {
      await onUpdateDocument((current) => ({
        ...current,
        applications: current.applications.map((item) =>
          item.id === primaryApp.id ? moveApplication(item, nextStatusId) : item,
        ),
      }))
    } finally {
      setSavingTrack(false)
    }
  }

  async function handleAddMeeting(event: FormEvent) {
    event.preventDefault()
    if (!primaryApp || !meetingAt) return
    setSavingTrack(true)
    try {
      const isoAt = new Date(meetingAt).toISOString()
      await onUpdateDocument((current) => ({
        ...current,
        applications: current.applications.map((item) =>
          item.id === primaryApp.id
            ? addApplicationEvent(item, {
                kind: meetingKind as 'interview' | 'call' | 'challenge' | 'meeting' | 'task' | 'email',
                at: isoAt,
                text: meetingText.trim() || MEETING_KINDS.find((k) => k.id === meetingKind)?.label || 'Reunión',
              })
            : item,
        ),
      }))
      setMeetingText('')
      setMeetingOpen(false)
    } finally {
      setSavingTrack(false)
    }
  }

  async function handleCreateTracking() {
    if (!cv || !version) return
    setSavingTrack(true)
    try {
      await onUpdateDocument((current) => {
        const created = createApplication(
          {
            company: cv.company || 'Empresa',
            title: cv.position || cv.title,
            attachment: { kind: 'cv', cvId: cv.id, versionId: version.id },
            posting: cv.posting,
          },
          current.applicationStatuses,
        )
        return {
          ...current,
          applications: [created, ...current.applications],
        }
      })
    } finally {
      setSavingTrack(false)
    }
  }

  const review = reviewCv({ ...cv, ...presentation }, snapshot, doc.bank, presentation.posting || cv.posting || primaryApp?.posting || '')
  const totalTerms = review.keywords
    ? review.keywords.covered.length + review.keywords.backedButMissing.length + review.keywords.notInExperience.length
    : 0
  const matchPercent = totalTerms > 0 && review.keywords ? Math.round((review.keywords.covered.length / totalTerms) * 100) : null
  const sentTo = doc.applications.filter((application) => submissions(application).some((sent) => sent.cvId === cv.id && sent.versionId === version.id))
  const prompt = `Quiero revisar el CV ${cv.title} en Retro Summer Memo (cv_id=${cv.id}, version_id=${version.id}, v${number}). Consultá esta versión antes de hacer cambios. Si te pido una corrección, generá una nueva versión y conservá la enviada. Mi pedido es: `
  return <main className="reader-page reader-cv-page" id="reader-content" tabIndex={-1}>
    <ReaderLink to={{ view: 'cvs' }} navigate={navigate} className="reader-back">← Instancias</ReaderLink>
    <div className="reader-page-heading">
      <div>
        <span className="reader-eyebrow">{[cv.company, cv.position].filter(Boolean).join(' · ') || 'CV personalizado'}</span>
        <h1>{cv.title}</h1>
        <p>
          Versión {number} · {formatDay(version.createdAt)}
          {matchPercent !== null ? ` · ${matchPercent}% match con el aviso` : ''}
          {sentTo.length ? ` · Enviada a ${sentTo.map((item) => item.company).join(', ')}` : ''}
        </p>
      </div>
      <AssistantRequest assistant={assistant} prompt={prompt} />
    </div>
    <section className="instance-overview" aria-label="Seguimiento de postulación y reuniones">
      {primaryApp ? (
        <>
          <div className="instance-stage-box">
            <div className="instance-stage-head">
              <div className="instance-stage-title">
                <span className="instance-kicker">Estado de la postulación</span>
                <StatusPill status={currentStatus} />
              </div>
              <div className="instance-stage-actions">
                <select
                  aria-label="Cambiar etapa de la postulación"
                  className="instance-stage-select"
                  value={primaryApp.statusId}
                  disabled={savingTrack}
                  onChange={(event) => void handleStatusChange(event.target.value)}
                >
                  {doc.applicationStatuses.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.name}
                    </option>
                  ))}
                </select>
                <ReaderLink to={{ view: 'applications', applicationId: primaryApp.id }} navigate={navigate} className="instance-app-link">
                  Abrir postulación →
                </ReaderLink>
              </div>
            </div>
            {journey.length > 0 ? (
              <ol className="instance-pipeline" aria-label="Progreso de etapas">
                {journey.map((stage) => {
                  const isCurrent = stage.id === primaryApp.statusId
                  const isReached = reachedStages.has(stage.id)
                  return (
                    <li
                      key={stage.id}
                      className={
                        isCurrent
                          ? 'instance-step is-current'
                          : isReached
                            ? 'instance-step is-done'
                            : 'instance-step'
                      }
                    >
                      <span className="instance-step-bar" />
                      <small>{stage.name}</small>
                    </li>
                  )
                })}
              </ol>
            ) : null}
          </div>

          <div className="instance-gantt-box">
            <div className="instance-gantt-head">
              <span className="instance-kicker">Reuniones y seguimiento</span>
              <button
                type="button"
                className="reader-button"
                onClick={() => setMeetingOpen((open) => !open)}
              >
                {meetingOpen ? 'Cancelar' : '+ Agendar reunión'}
              </button>
            </div>

            {meetingOpen ? (
              <form className="instance-meeting-form" onSubmit={(event) => void handleAddMeeting(event)}>
                <select
                  aria-label="Tipo de evento"
                  value={meetingKind}
                  onChange={(event) => setMeetingKind(event.target.value)}
                >
                  {MEETING_KINDS.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
                <input
                  type="datetime-local"
                  aria-label="Fecha y hora"
                  value={meetingAt}
                  onChange={(event) => setMeetingAt(event.target.value)}
                  required
                />
                <input
                  type="text"
                  aria-label="Detalle o nota"
                  placeholder="Ej: Entrevista técnica con equipo"
                  value={meetingText}
                  onChange={(event) => setMeetingText(event.target.value)}
                />
                <button type="submit" className="reader-button is-primary" disabled={savingTrack}>
                  Guardar
                </button>
              </form>
            ) : null}

            {meetings.length > 0 ? (
              <div className="hub-table-wrap">
                <table className="hub-table instance-meetings-table">
                  <thead>
                    <tr>
                      <th scope="col">Tipo</th>
                      <th scope="col">Detalle</th>
                      <th scope="col">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meetings.map((item) => (
                      <tr key={item.id}>
                        <td><span className="profile-timeline-badge">{eventKindLabel(item.kind)}</span></td>
                        <td>{item.text || eventKindLabel(item.kind)}</td>
                        <td className="hub-cell-date hub-muted-date">
                          <time dateTime={item.at}>{formatDateTime(item.at)}</time>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="profile-history-empty">
                Sin reuniones ni eventos registrados todavía. Agendá entrevistas, llamadas o seguimientos acá.
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="instance-stage-box instance-unlinked-box">
          <div className="instance-stage-head">
            <div>
              <span className="instance-kicker">Seguimiento de postulación</span>
              <p className="profile-history-empty">
                Esta instancia todavía no tiene una postulación vinculada para trackear etapa y reuniones.
              </p>
            </div>
            <button
              type="button"
              className="reader-button is-primary"
              disabled={savingTrack}
              onClick={() => void handleCreateTracking()}
            >
              + Trackear postulación
            </button>
          </div>
        </div>
      )}
    </section>
    <div className="reader-document-toolbar">
      <label className="reader-version">Versión<select aria-label="Versión del CV" value={version.id} onChange={(event) => navigate({ view: 'cvs', cvId: cv.id, versionId: event.target.value })}>{[...cv.versions].reverse().map((item) => <option key={item.id} value={item.id}>v{cv.versions.indexOf(item) + 1} · {formatDay(item.createdAt)}{item.id === latest?.id ? ' · Última' : ''}</option>)}</select></label>
      <button type="button" className="reader-button" aria-expanded={context} onClick={() => setContext(!context)}>{context ? 'Cerrar detalle' : 'Aviso y revisión'}</button>
      <div className="reader-export"><button type="button" className="reader-button is-primary" disabled={snapshot.placeholder} onClick={() => downloadPdf(presentation.pageSize, `${cv.title} — v${number}`)}>Guardar PDF</button><button type="button" className="reader-button" disabled={snapshot.placeholder} onClick={() => downloadDoc(`${cv.title} — v${number}`, snapshot, presentation.enabledSections, presentation.sections)}>DOC</button></div>
    </div>
    {latest && latest.id !== version.id ? <div className="reader-banner"><span>Estás leyendo v{number}. Hay una versión más reciente.</span><ReaderLink to={{ view: 'cvs', cvId: cv.id, versionId: latest.id }} navigate={navigate}>Abrir v{cv.versions.length}</ReaderLink></div> : null}
    {!snapshot.presentation ? <p className="reader-note">Versión histórica: conserva el contenido original, pero su formato no se guardó. Se muestra con el estilo actual.</p> : null}
    {snapshot.placeholder ? <p className="reader-note">Esta versión es un borrador vacío. Pedile a tu asistente que genere el documento.</p> : null}
    <div className={`reader-document-layout${context ? ' has-context' : ''}`}>
      <div className="reader-document-preview">{preview}</div>
      {context ? <aside className="reader-document-context">
        <section className="reader-panel"><h2>Lectura del documento</h2><p>Extensión estimada: {review.estimatedPages} páginas.</p><p className="reader-muted">Estimación por contenido. El PDF usa la paginación del documento; no es una evaluación ATS.</p>{review.keywords ? <><h3>Términos del aviso presentes</h3><div className="reader-tags">{review.keywords.covered.map((term) => <span className="reader-tag" key={term}>{term}</span>)}</div>{!review.keywords.covered.length ? <p>No se detectaron coincidencias de términos.</p> : null}<h3>Términos no encontrados en este CV</h3><div className="reader-tags">{[...review.keywords.backedButMissing, ...review.keywords.notInExperience].map((term) => <span className="reader-tag is-muted" key={term}>{term}</span>)}</div><p className="reader-muted">Son coincidencias de texto. Un término ausente no demuestra falta de experiencia.</p></> : <p>No hay texto del aviso para revisar coincidencias.</p>}</section>
        {related.length ? <section className="reader-panel"><h2>Oportunidades relacionadas</h2>{related.map((application) => <ReaderLink key={application.id} to={{ view: 'applications', applicationId: application.id }} navigate={navigate}>{application.company} · {application.title} ↗</ReaderLink>)}</section> : null}
        {presentation.posting ? <details className="reader-panel reader-disclosure"><summary>Aviso de esta versión</summary><p className="reader-prewrap">{presentation.posting}</p></details> : null}
      </aside> : null}
    </div>
    <p className="reader-muted reader-export-note">Guardar PDF abre el diálogo de impresión del navegador. Elegí «Guardar como PDF».</p>
    <div className="print-source" aria-hidden="true">{preview}</div>
  </main>
}
