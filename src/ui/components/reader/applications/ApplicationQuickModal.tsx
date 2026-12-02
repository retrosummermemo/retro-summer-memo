import { useMemo, useState, type FormEvent } from 'react'
import { companyFromUrl, sourceFromUrl } from '../../../../domain/applicationFilters'
import {
  findDuplicates,
  type Application,
  type ApplicationAttachment,
  type ApplicationStatus,
} from '../../../../domain/applications'
import type { Cv } from '../../../../domain/model'
import { todayYmd } from '../../../format'
import { CvAttachmentPicker } from '../../applications/CvAttachmentPicker'
import { DuplicateAlert } from '../../applications/DuplicateAlert'
import { ReaderDialog } from '../ReaderShared'

export type ApplicationModalValues = {
  url: string
  company: string
  title: string
  location: string
  channel: string
  modality: string
  salary: string
  recruiter: string
  /** 'preparing' = saved to apply later; 'sent' = already submitted. */
  stageMode: 'preparing' | 'sent'
  appliedOn: string
  posting: string
  note: string
  attachment: ApplicationAttachment | null
}

const CHANNEL_SUGGESTIONS = ['LinkedIn', 'Web de la empresa', 'Greenhouse', 'Lever', 'Ashby', 'Referido', 'Mail directo', 'Get on Board']
const MODALITY_OPTIONS = ['', 'Remoto', 'Híbrido', 'Presencial']

function readExtraString(application: Application | null, keys: string[]): string {
  const extra = application?.extra
  if (!extra) return ''
  for (const key of keys) {
    const value = extra[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

export function ApplicationQuickModal({
  initial,
  prefillUrl = '',
  applications,
  statuses,
  cvs,
  saving = false,
  onSubmit,
  onCancel,
  onOpenExisting,
}: {
  initial: Application | null
  prefillUrl?: string
  applications: Application[]
  statuses: ApplicationStatus[]
  cvs: Cv[]
  saving?: boolean
  onSubmit: (values: ApplicationModalValues) => Promise<void> | void
  onCancel: () => void
  onOpenExisting: (applicationId: string) => void
}) {
  const initialUrl = initial?.url ?? prefillUrl
  const [values, setValues] = useState<ApplicationModalValues>(() => ({
    url: initialUrl,
    company: initial?.company ?? companyFromUrl(initialUrl),
    title: initial?.title ?? '',
    location: initial?.location ?? '',
    channel: readExtraString(initial, ['channel', 'canal', 'source', 'fuente']) || sourceFromUrl(initialUrl),
    modality: readExtraString(initial, ['modality', 'modalidad']),
    salary: readExtraString(initial, ['salary', 'salario', 'compensation']),
    recruiter: readExtraString(initial, ['recruiter', 'contacto', 'contact']),
    stageMode: initial ? (initial.appliedOn ? 'sent' : 'preparing') : 'sent',
    appliedOn: initial?.appliedOn || todayYmd(),
    posting: initial?.posting ?? '',
    note: '',
    attachment: initial?.attachment ?? null,
  }))
  const [companyTouched, setCompanyTouched] = useState(Boolean(initial?.company))
  const [channelTouched, setChannelTouched] = useState(Boolean(readExtraString(initial, ['channel', 'canal', 'source', 'fuente'])))
  const [showMore, setShowMore] = useState(Boolean(initial?.posting || readExtraString(initial, ['salary', 'salario', 'recruiter', 'contacto'])))

  const duplicates = useMemo(
    () => findDuplicates(applications, { company: values.company, title: values.title, url: values.url }, initial?.id),
    [applications, values.company, values.title, values.url, initial?.id],
  )
  const strongDuplicate = duplicates.some((match) => match.reason !== 'same-company')
  const missing = [!values.company.trim() && 'empresa', !values.title.trim() && 'puesto'].filter(Boolean)

  function set<K extends keyof ApplicationModalValues>(key: K, value: ApplicationModalValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function handleUrlChange(url: string) {
    setValues((current) => ({
      ...current,
      url,
      company: companyTouched ? current.company : companyFromUrl(url) || current.company,
      channel: channelTouched ? current.channel : sourceFromUrl(url) || current.channel,
    }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (missing.length > 0 || saving) return
    await onSubmit(values)
  }

  return (
    <ReaderDialog
      title={initial ? 'Editar postulación' : 'Nueva postulación'}
      onClose={onCancel}
      className="app-modal-dialog"
    >
      <form className="app-form" onSubmit={handleSubmit}>
        <label className="app-field">
          <span>Link del aviso (opcional — detecta empresa, portal y duplicados)</span>
          <input
            type="url"
            inputMode="url"
            autoFocus
            value={values.url}
            placeholder="https://www.linkedin.com/jobs/view/… o link de Greenhouse, Lever, Ashby…"
            onChange={(event) => handleUrlChange(event.target.value)}
          />
        </label>

        <div className="app-form-grid">
          <label className="app-field">
            <span>Empresa *</span>
            <input
              value={values.company}
              placeholder="Ej. Acme, Mercado Libre…"
              required
              onChange={(event) => {
                setCompanyTouched(true)
                set('company', event.target.value)
              }}
            />
          </label>
          <label className="app-field">
            <span>Puesto *</span>
            <input
              value={values.title}
              placeholder="Ej. Senior Backend Engineer"
              required
              onChange={(event) => set('title', event.target.value)}
            />
          </label>
        </div>

        <DuplicateAlert matches={duplicates} statuses={statuses} onOpen={onOpenExisting} />

        {!initial ? (
          <div className="app-field">
            <span>¿En qué momento estás?</span>
            <div className="app-mode-toggle" role="group" aria-label="Estado inicial de la postulación">
              <button
                type="button"
                className={values.stageMode === 'sent' ? 'is-active' : undefined}
                aria-pressed={values.stageMode === 'sent'}
                onClick={() => set('stageMode', 'sent')}
              >
                <strong>Ya la envié</strong>
                <small>Registra fecha de envío y pasa a CV enviado</small>
              </button>
              <button
                type="button"
                className={values.stageMode === 'preparing' ? 'is-active' : undefined}
                aria-pressed={values.stageMode === 'preparing'}
                onClick={() => set('stageMode', 'preparing')}
              >
                <strong>En preparación</strong>
                <small>La guardo para adaptar el CV antes de enviar</small>
              </button>
            </div>
          </div>
        ) : null}

        <div className="app-form-grid">
          <label className="app-field">
            <span>¿Dónde aplicaste? (canal / portal)</span>
            <input
              list="application-channel-list"
              value={values.channel}
              placeholder="LinkedIn, Web empresa, Referido…"
              onChange={(event) => {
                setChannelTouched(true)
                set('channel', event.target.value)
              }}
            />
            <datalist id="application-channel-list">
              {CHANNEL_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>

          {values.stageMode === 'sent' || initial ? (
            <label className="app-field">
              <span>Fecha de envío</span>
              <input
                type="date"
                value={values.appliedOn}
                onChange={(event) => set('appliedOn', event.target.value)}
              />
            </label>
          ) : (
            <label className="app-field">
              <span>Ubicación</span>
              <input
                value={values.location}
                placeholder="Remoto, Buenos Aires, España…"
                onChange={(event) => set('location', event.target.value)}
              />
            </label>
          )}
        </div>

        <div className="app-field">
          <span>{values.stageMode === 'sent' ? 'CV enviado (opcional)' : 'CV en preparación (opcional)'}</span>
          <CvAttachmentPicker cvs={cvs} value={values.attachment} onChange={(attachment) => set('attachment', attachment)} />
        </div>

        {!initial ? (
          <label className="app-field">
            <span>Nota rápida</span>
            <input
              value={values.note}
              placeholder="Referido por…, preguntas del formulario, salario pedido…"
              onChange={(event) => set('note', event.target.value)}
            />
          </label>
        ) : null}

        <button
          type="button"
          className="app-more-toggle"
          aria-expanded={showMore}
          onClick={() => setShowMore((current) => !current)}
        >
          {showMore ? '− Ocultar detalles adicionales' : '+ Sumar ubicación, salario, recruiter o texto del aviso'}
        </button>

        {showMore ? (
          <div className="app-more-fields">
            <div className="app-form-grid">
              {values.stageMode === 'sent' || initial ? (
                <label className="app-field">
                  <span>Ubicación</span>
                  <input
                    value={values.location}
                    placeholder="Remoto, Buenos Aires…"
                    onChange={(event) => set('location', event.target.value)}
                  />
                </label>
              ) : null}
              <label className="app-field">
                <span>Modalidad</span>
                <select value={values.modality} onChange={(event) => set('modality', event.target.value)}>
                  {MODALITY_OPTIONS.map((option) => (
                    <option key={option || 'empty'} value={option}>
                      {option || 'Sin especificar'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="app-field">
                <span>Salario / pretensión</span>
                <input
                  value={values.salary}
                  placeholder="Ej. USD 5k–6k, 4M ARS…"
                  onChange={(event) => set('salary', event.target.value)}
                />
              </label>
              <label className="app-field">
                <span>Recruiter / contacto</span>
                <input
                  value={values.recruiter}
                  placeholder="Ej. Ana Pérez (RRHH)"
                  onChange={(event) => set('recruiter', event.target.value)}
                />
              </label>
            </div>

            <label className="app-field">
              <span>Texto del aviso</span>
              <textarea
                rows={4}
                value={values.posting}
                placeholder="Pegá la descripción del puesto para consultarla antes de entrevistas o adaptarle tu CV."
                onChange={(event) => set('posting', event.target.value)}
              />
            </label>
          </div>
        ) : null}

        <div className="app-form-actions">
          {missing.length > 0 ? <span className="reader-muted">Falta {missing.join(' y ')}</span> : <span />}
          <div className="app-form-buttons">
            <button type="button" className="reader-button" onClick={onCancel}>
              Cancelar
            </button>
            <button type="submit" className="reader-button is-primary" disabled={missing.length > 0 || saving}>
              {saving
                ? 'Guardando…'
                : initial
                  ? 'Guardar cambios'
                  : strongDuplicate
                    ? 'Guardar igual'
                    : values.stageMode === 'sent'
                      ? 'Registrar envío'
                      : 'Guardar en preparación'}
            </button>
          </div>
        </div>
      </form>
    </ReaderDialog>
  )
}
