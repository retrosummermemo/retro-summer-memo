import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { ResumeDocument } from '../../../domain/model'
import {
  personalSiteTemplates,
  type PersonalSite,
  type PersonalSiteTemplateId,
} from '../../../domain/personalSite'
import { buildChatGptLaunchUrl } from '../onboarding/ninjaPrompts'
import { type AssistantContext } from './ReaderShared'
import { WorkspaceIcon } from './WorkspaceIcon'

type WizardStep = 'photos' | 'style' | 'assistant'

type SiteOnboardingWizardProps = {
  document: ResumeDocument
  draft: PersonalSite
  assistant: AssistantContext
  resizePhoto: (file: File) => Promise<string>
  onPatchAndSave: (partial: Partial<PersonalSite>) => Promise<void>
  onSwitchToManual: (useStarter?: boolean) => void
}

function buildSiteWizardPrompt({
  displayName,
  templateId,
  hasAvatar,
  photosCount,
  extraFocus,
}: {
  displayName: string
  templateId: PersonalSiteTemplateId
  hasAvatar: boolean
  photosCount: number
  extraFocus: string
}): string {
  const tpl = personalSiteTemplates.find((item) => item.id === templateId) ?? personalSiteTemplates[0]
  const parts: string[] = [
    'Ayudame a armar mi página personal minimalista en Retro Summer Memo (sección Mi sitio) usando get_personal_site y update_personal_site.',
  ]

  const details: string[] = []
  if (displayName.trim()) details.push(`Nombre visible: ${displayName.trim()}.`)
  details.push(`Estilo elegido: ${tpl.name}.`)
  if (hasAvatar || photosCount > 0) {
    const photoSummary = [
      hasAvatar ? 'mi foto principal' : '',
      photosCount > 0 ? `${photosCount} ${photosCount === 1 ? 'foto de galería' : 'fotos de galería'}` : '',
    ]
      .filter(Boolean)
      .join(' y ')
    details.push(`Ya subí ${photoSummary} en Mi sitio (conservalas sin borrar avatarUrl ni photos).`)
  }
  if (extraFocus.trim()) {
    details.push(`Enfoque que quiero destacar: ${extraFocus.trim()}.`)
  }
  if (details.length > 0) parts.push(details.join(' '))

  parts.push(
    'Consultá primero mi perfil profesional y mis experiencias en Retro Summer Memo junto con lo que sabés de nuestras conversaciones. Proponeme un titular corto (tagline), una bio humana y breve, lo que estoy haciendo ahora (now), proyectos o trabajos destacados (works) y links clave. Confirmame antes de guardar y guardalo con update_personal_site.',
  )

  return parts.join('\n\n')
}

export function SiteOnboardingWizard({
  document: doc,
  draft,
  assistant,
  resizePhoto,
  onPatchAndSave,
  onSwitchToManual,
}: SiteOnboardingWizardProps) {
  const hasInitialPhotos = Boolean(draft.avatarUrl?.trim()) || (draft.photos?.length ?? 0) > 0
  const [step, setStep] = useState<WizardStep>(() => (hasInitialPhotos ? 'style' : 'photos'))
  const [displayName, setDisplayName] = useState(() => draft.displayName.trim() || doc.profile.name.trim())
  const [templateId, setTemplateId] = useState<PersonalSiteTemplateId>(draft.templateId)
  const [extraFocus, setExtraFocus] = useState('')
  const [customPrompt, setCustomPrompt] = useState<string | null>(null)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [openedTarget, setOpenedTarget] = useState<'chatgpt' | 'claude' | ''>('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const avatarInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const photos = draft.photos ?? []
  const hasAvatar = Boolean(draft.avatarUrl?.trim())
  const hasAnyPhoto = hasAvatar || photos.length > 0

  const generatedPrompt = useMemo(
    () =>
      buildSiteWizardPrompt({
        displayName,
        templateId,
        hasAvatar,
        photosCount: photos.length,
        extraFocus,
      }),
    [displayName, templateId, hasAvatar, photos.length, extraFocus],
  )
  const activePrompt = customPrompt ?? generatedPrompt

  async function handleAvatarUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setSaving(true)
    setErrorMsg('')
    try {
      const dataUrl = await resizePhoto(file)
      await onPatchAndSave({ avatarUrl: dataUrl })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos cargar la foto.')
    } finally {
      setSaving(false)
    }
  }

  async function handleGalleryUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, 6 - photos.length)
    event.target.value = ''
    if (files.length === 0) return
    setSaving(true)
    setErrorMsg('')
    try {
      const encoded = await Promise.all(files.map((file) => resizePhoto(file)))
      await onPatchAndSave({ photos: [...photos, ...encoded].slice(0, 6) })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos cargar las fotos.')
    } finally {
      setSaving(false)
    }
  }

  async function removeGalleryPhoto(index: number) {
    setSaving(true)
    try {
      await onPatchAndSave({ photos: photos.filter((_, idx) => idx !== index) })
    } finally {
      setSaving(false)
    }
  }

  async function removeAvatar() {
    setSaving(true)
    try {
      await onPatchAndSave({ avatarUrl: '' })
    } finally {
      setSaving(false)
    }
  }

  async function continueFromStyle() {
    setSaving(true)
    setErrorMsg('')
    try {
      await onPatchAndSave({
        templateId,
        displayName: displayName.trim(),
      })
      setStep('assistant')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos guardar tu estilo.')
    } finally {
      setSaving(false)
    }
  }

  async function copyPrompt(target?: 'chatgpt' | 'claude') {
    try {
      await navigator.clipboard.writeText(activePrompt)
      setCopiedPrompt(true)
      setErrorMsg('')
    } catch {
      if (!target) {
        setErrorMsg('No pudimos copiar automáticamente. Seleccioná el texto arriba y copialo.')
      }
    }
    if (target === 'chatgpt') {
      setOpenedTarget('chatgpt')
      window.open(buildChatGptLaunchUrl(activePrompt), '_blank', 'noopener,noreferrer')
    } else if (target === 'claude') {
      setOpenedTarget('claude')
      window.open('https://claude.ai', '_blank', 'noopener,noreferrer')
    }
  }

  const steps: { id: WizardStep; label: string }[] = [
    { id: 'photos', label: 'Fotos' },
    { id: 'style', label: 'Estilo' },
    { id: 'assistant', label: 'ChatGPT' },
  ]
  const stepIndex = steps.findIndex((item) => item.id === step)

  return (
    <section className="site-wizard" aria-label="Asistente para crear tu sitio personal">
      <div className="site-wizard-card">
        <header className="site-wizard-head">
          <span className="site-wizard-kicker">
            <WorkspaceIcon name="sparkle" size={14} />
            Paso {stepIndex + 1} de 3 · {steps[stepIndex].label}
          </span>
          <div className="site-wizard-head-actions">
            <button type="button" className="site-text-action" onClick={() => onSwitchToManual(true)}>
              Ver ejemplo
            </button>
            <button type="button" className="site-text-action" onClick={() => onSwitchToManual(false)}>
              Editar manualmente
            </button>
          </div>
        </header>

        {step === 'photos' ? (
          <div className="site-wizard-body">
            <h2>Empezá tu sitio con tus fotos.</h2>
            <p className="site-wizard-lead">
              Subí un retrato principal y, si querés, fotos de tu trabajo o día a día. Las vamos a usar para darle vida a tu página.
            </p>

            <div className="site-wizard-photos-grid">
              <div className="site-wizard-photo-box">
                <span className="site-wizard-box-label">Retrato principal</span>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(event) => void handleAvatarUpload(event)}
                />
                {hasAvatar ? (
                  <div className="site-wizard-avatar-preview">
                    <img src={draft.avatarUrl?.trim()} alt="Tu retrato" />
                    <div className="site-wizard-photo-actions">
                      <button type="button" className="reader-button site-compact-btn" disabled={saving} onClick={() => avatarInputRef.current?.click()}>
                        Cambiar
                      </button>
                      <button type="button" className="site-text-action" disabled={saving} onClick={() => void removeAvatar()}>
                        Quitar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="site-wizard-dropzone"
                    disabled={saving}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    <WorkspaceIcon name="profile" size={22} />
                    <strong>{saving ? 'Procesando…' : 'Subir retrato'}</strong>
                    <small>JPG o PNG · Se recorta cuadrado</small>
                  </button>
                )}
              </div>

              <div className="site-wizard-photo-box">
                <span className="site-wizard-box-label">Tira de fotos (opcional · hasta 6)</span>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(event) => void handleGalleryUpload(event)}
                />
                <div className="site-wizard-gallery">
                  {photos.map((photo, index) => (
                    <div key={`${index}-${photo.slice(0, 24)}`} className="site-wizard-thumb">
                      <img src={photo} alt={`Foto de galería ${index + 1}`} />
                      <button
                        type="button"
                        aria-label={`Quitar foto ${index + 1}`}
                        onClick={() => void removeGalleryPhoto(index)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {photos.length < 6 ? (
                    <button
                      type="button"
                      className="site-wizard-add-thumb"
                      disabled={saving}
                      onClick={() => galleryInputRef.current?.click()}
                    >
                      <WorkspaceIcon name="plus" size={18} />
                      <span>{photos.length === 0 ? 'Agregar fotos' : 'Sumar'}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {step === 'style' ? (
          <div className="site-wizard-body">
            <h2>Elegí el estilo de tu página.</h2>
            <p className="site-wizard-lead">
              Podés cambiarlo en cualquier momento. ChatGPT va a usar esto como base para escribir tu bio y presentar tu trabajo.
            </p>

            <div className="site-wizard-fields">
              <label className="site-wizard-field">
                <span>Tu nombre visible</span>
                <input
                  type="text"
                  value={displayName}
                  placeholder="Ej. Ana Pérez"
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </label>

              <div className="site-wizard-field">
                <span>Plantilla visual</span>
                <div className="site-wizard-templates">
                  {personalSiteTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className={`site-wizard-tpl${templateId === tpl.id ? ' is-selected' : ''}`}
                      aria-pressed={templateId === tpl.id}
                      onClick={() => setTemplateId(tpl.id)}
                    >
                      <span
                        className="site-wizard-tpl-swatch"
                        style={{ background: tpl.surface, borderColor: tpl.accent }}
                        aria-hidden="true"
                      />
                      <div>
                        <strong>{tpl.name}</strong>
                        <small>{tpl.vibe}</small>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <label className="site-wizard-field">
                <span>¿Qué querés destacar en tu sitio? (opcional)</span>
                <input
                  type="text"
                  value={extraFocus}
                  placeholder="Ej. Diseño de producto, charlas, fotografía analógica o consultoría"
                  onChange={(event) => setExtraFocus(event.target.value)}
                />
              </label>
            </div>
          </div>
        ) : null}

        {step === 'assistant' ? (
          <div className="site-wizard-body">
            <h2>Tu página estará lista tan pronto hables con ChatGPT.</h2>
            <p className="site-wizard-lead">
              Copiá o abrí este prompt para empezar. En cuanto ChatGPT guarde tu bio, proyectos y links en Retro Summer Memo, tu sitio aparece acá en vivo.
            </p>

            <div className="site-wizard-live-banner" role="status">
              <span className="reader-dot is-live" aria-hidden="true" />
              <span>Esperando que ChatGPT o Claude guarde el contenido de tu sitio…</span>
              {assistant.available && !assistant.authorized ? (
                <button type="button" className="site-text-action" onClick={assistant.onConnect}>
                  Conectar asistente
                </button>
              ) : null}
            </div>

            <div className="site-wizard-prompt-box">
              <textarea
                aria-label="Prompt para generar tu sitio personal"
                rows={6}
                value={activePrompt}
                onChange={(event) => {
                  setCustomPrompt(event.target.value)
                  setCopiedPrompt(false)
                }}
              />
              <div className="site-wizard-prompt-actions">
                <div className="site-wizard-prompt-left">
                  <button
                    type="button"
                    className="reader-button site-compact-btn"
                    onClick={() => void copyPrompt()}
                  >
                    {copiedPrompt ? '✓ Prompt copiado' : 'Copiar prompt'}
                  </button>
                  {customPrompt !== null ? (
                    <button type="button" className="site-text-action" onClick={() => setCustomPrompt(null)}>
                      Restaurar
                    </button>
                  ) : null}
                </div>
                <div className="site-wizard-prompt-right">
                  <button
                    type="button"
                    className="reader-button site-compact-btn"
                    onClick={() => void copyPrompt('claude')}
                  >
                    {openedTarget === 'claude' ? 'Claude abierto ↗' : 'Abrir en Claude ↗'}
                  </button>
                  <button
                    type="button"
                    className="reader-button is-primary site-compact-btn"
                    onClick={() => void copyPrompt('chatgpt')}
                  >
                    {openedTarget === 'chatgpt' ? 'ChatGPT abierto ↗' : 'Abrir en ChatGPT ↗'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <p className="site-feedback is-error" role="alert">
            {errorMsg}
          </p>
        ) : null}

        <footer className="site-wizard-foot">
          <div>
            {step !== 'photos' ? (
              <button
                type="button"
                className="reader-button site-compact-btn"
                onClick={() => setStep(step === 'assistant' ? 'style' : 'photos')}
              >
                ← Anterior
              </button>
            ) : null}
          </div>

          <div className="site-wizard-dots" aria-label="Progreso del asistente">
            {steps.map((item, idx) => (
              <span
                key={item.id}
                className={[
                  'site-wizard-dot',
                  item.id === step ? 'is-active' : '',
                  idx < stepIndex ? 'is-done' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
            ))}
          </div>

          <div>
            {step === 'photos' ? (
              <button
                type="button"
                className="reader-button is-primary site-compact-btn"
                disabled={saving}
                onClick={() => setStep('style')}
              >
                {hasAnyPhoto ? 'Continuar →' : 'Seguir sin fotos →'}
              </button>
            ) : step === 'style' ? (
              <button
                type="button"
                className="reader-button is-primary site-compact-btn"
                disabled={saving}
                onClick={() => void continueFromStyle()}
              >
                {saving ? 'Guardando…' : 'Continuar →'}
              </button>
            ) : (
              <button
                type="button"
                className="reader-button site-compact-btn"
                onClick={() => void copyPrompt('chatgpt')}
              >
                Hablar con ChatGPT ↗
              </button>
            )}
          </div>
        </footer>
      </div>
    </section>
  )
}
