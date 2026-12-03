import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { updateProfileInfo } from '../../../domain/content'
import type { ResumeDocument } from '../../../domain/model'
import {
  applyOnboardingMaterial,
  applyProfileLinks,
  describeParsedMaterial,
  extractProfileLinks,
  formatFileSize,
  markOnboardingCompleted,
  onboardingCompletion,
  parseOnboardingMaterial,
  readAttachedCvFile,
  type AttachedCvFile,
  type DetectedLink,
} from '../../../domain/onboardingImport'
import { CompanionGlyph } from '../assistant/MasterCompanion'
import { WorkspaceBrand } from '../brand/WorkspaceBrand'
import { type AssistantContext } from '../reader/ReaderShared'
import {
  buildAssistantOnboardingPrompt,
  buildChatGptLaunchUrl,
  PROMPT_FOCUS_OPTIONS,
  type PromptFocusId,
} from './ninjaPrompts'
import './onboarding.css'

type StepId = 'experience' | 'links' | 'assistant' | 'processing'

const PROCESSING_MESSAGES = [
  'Procesando tu recorrido…',
  'Reuniendo experiencia y habilidades en tu Master…',
  'Tu Master está listo.',
]

type Props = {
  document: ResumeDocument
  assistant: AssistantContext
  verified: boolean
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
  onFinishToMaster: () => void
}

export function InteractiveOnboarding({
  document: doc,
  assistant,
  verified,
  onUpdateDocument,
  onFinishToMaster,
}: Props) {
  const status = onboardingCompletion(doc)
  const [step, setStep] = useState<StepId>(() => {
    if (status.finished) return 'experience'
    const hasStep1 = status.totalEntries > 0 || status.historyDone
    if (!hasStep1) return 'experience'
    const hasStep2 = status.personalDone || (Boolean(doc.profile.name.trim()) && status.filledFields > 0)
    return hasStep2 ? 'assistant' : 'links'
  })

  // Step 1: unified free-form surface (paste LinkedIn URL/profile, notes, AND/OR drop CV files)
  const [sourceText, setSourceText] = useState('')
  const [attachedFiles, setAttachedFiles] = useState<AttachedCvFile[]>([])
  const [importedFileIds, setImportedFileIds] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Step 2: unified links composer + optional name
  const [linkInput, setLinkInput] = useState('')
  const [capturedLinks, setCapturedLinks] = useState<DetectedLink[]>([])
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const draftName = nameDraft ?? doc.profile.name

  // Step 3: editable prompt composer for ChatGPT / Claude
  const [focusId, setFocusId] = useState<PromptFocusId>('general')
  const [customPrompt, setCustomPrompt] = useState<string | null>(null)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [openedTarget, setOpenedTarget] = useState<'chatgpt' | 'claude' | ''>('')

  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [processingStage, setProcessingStage] = useState(0)

  useEffect(() => {
    if (step !== 'processing') return
    const t1 = window.setTimeout(() => setProcessingStage(1), 820)
    const t2 = window.setTimeout(() => setProcessingStage(2), 1700)
    const t3 = window.setTimeout(() => onFinishToMaster(), 2450)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
    }
  }, [step, onFinishToMaster])

  function startProcessingToMaster() {
    setProcessingStage(0)
    setStep('processing')
    void onUpdateDocument((current) => markOnboardingCompleted(current))
  }

  const parsedSource = useMemo(() => parseOnboardingMaterial(sourceText), [sourceText])
  const parsedBadges = useMemo(() => describeParsedMaterial(parsedSource), [parsedSource])
  const inlineSourceLinks = useMemo(() => extractProfileLinks(sourceText), [sourceText])
  const step1Ready =
    status.finished ||
    status.totalEntries > 0 ||
    status.historyDone ||
    attachedFiles.length > 0 ||
    parsedBadges.length > 0 ||
    inlineSourceLinks.length > 0

  const allKnownLinks = useMemo(() => {
    const fromProfile = doc.profile.fields
      .filter((field) => field.kind === 'link' && field.value.trim())
      .map((field) => ({ id: field.id, label: field.label, url: field.value.trim() }))
    const combined = [...fromProfile, ...capturedLinks]
    const seen = new Set<string>()
    return combined.filter((item) => {
      const key = item.url.toLocaleLowerCase().replace(/\/+$/, '')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [doc.profile.fields, capturedLinks])

  const inlineLinks = useMemo(() => extractProfileLinks(linkInput), [linkInput])
  const step2Ready =
    step1Ready &&
    (status.finished ||
      status.personalDone ||
      Boolean(draftName.trim()) ||
      allKnownLinks.length > 0 ||
      inlineLinks.length > 0)

  const generatedPrompt = useMemo(
    () =>
      buildAssistantOnboardingPrompt({
        focus: focusId,
        links: allKnownLinks,
        files: attachedFiles,
      }),
    [focusId, allKnownLinks, attachedFiles],
  )

  const activePrompt = customPrompt ?? generatedPrompt

  function canReachStep(target: StepId): boolean {
    if (target === 'experience' || target === step) return true
    if (target === 'links') return step1Ready
    if (target === 'assistant') return step2Ready
    return false
  }

  function goToStep(next: StepId) {
    if (!canReachStep(next)) return
    setStep(next)
    setErrorMsg('')
    setSavedNotice('')
  }

  async function persistSourceText(): Promise<boolean> {
    if (!sourceText.trim()) return false
    const hasParsed = parsedBadges.length > 0
    const onlyLinks = extractProfileLinks(sourceText)
    if (!hasParsed && onlyLinks.length === 0) return false

    setSaving(true)
    setErrorMsg('')
    try {
      await onUpdateDocument((current) => {
        if (hasParsed) return applyOnboardingMaterial(current, parsedSource)
        return applyProfileLinks(current, onlyLinks)
      })
      if (parsedSource.links.length > 0) {
        setCapturedLinks((prev) => [...prev, ...parsedSource.links])
      } else if (onlyLinks.length > 0) {
        setCapturedLinks((prev) => [...prev, ...onlyLinks])
      }
      setSourceText('')
      setSavedNotice('Guardado en tu perfil.')
      return true
    } catch (reason) {
      setErrorMsg(reason instanceof Error ? reason.message : 'No pudimos guardar esa información.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return
    setErrorMsg('')
    const loaded = await Promise.all(Array.from(fileList).map(readAttachedCvFile))
    setAttachedFiles((prev) => [...prev, ...loaded])

    const readable = loaded.filter(
      (file) => file.kind === 'parsed' && file.parsed && describeParsedMaterial(file.parsed).length > 0,
    )
    if (readable.length > 0) {
      setSaving(true)
      try {
        await onUpdateDocument((current) =>
          readable.reduce((acc, file) => applyOnboardingMaterial(acc, file.parsed!), current),
        )
        setImportedFileIds((prev) => [...prev, ...readable.map((file) => file.id)])
        setSavedNotice('Información del archivo incorporada.')
      } finally {
        setSaving(false)
      }
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    void handleFiles(event.dataTransfer.files)
  }

  async function continueFromExperience() {
    if (!step1Ready) return
    if (sourceText.trim()) {
      await persistSourceText()
    }
    goToStep('links')
  }

  async function handleAddLinks(event?: FormEvent) {
    event?.preventDefault()
    if (!linkInput.trim()) return
    const detected = extractProfileLinks(linkInput)
    if (detected.length === 0) {
      setErrorMsg('Ingresá una dirección web válida, por ejemplo tuportfolio.com.')
      return
    }
    setSaving(true)
    setErrorMsg('')
    try {
      await onUpdateDocument((current) => applyProfileLinks(current, detected))
      setCapturedLinks((prev) => [...prev, ...detected])
      setLinkInput('')
    } catch (reason) {
      setErrorMsg(reason instanceof Error ? reason.message : 'No pudimos guardar el enlace.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemoveLink(link: DetectedLink) {
    setSaving(true)
    try {
      await onUpdateDocument((current) => updateProfileInfo(current, { removeFields: [link.label] }))
      setCapturedLinks((prev) => prev.filter((item) => item.url !== link.url))
    } finally {
      setSaving(false)
    }
  }

  async function saveNameIfChanged(value = draftName) {
    const trimmed = value.trim()
    setNameDraft(null)
    if (!trimmed || trimmed === doc.profile.name.trim()) return
    setSaving(true)
    try {
      await onUpdateDocument((current) => updateProfileInfo(current, { name: trimmed }))
    } finally {
      setSaving(false)
    }
  }

  async function continueFromLinks() {
    if (!step2Ready) return
    if (draftName.trim() && draftName.trim() !== doc.profile.name.trim()) {
      await saveNameIfChanged(draftName)
    }
    if (linkInput.trim() && extractProfileLinks(linkInput).length > 0) {
      await handleAddLinks()
    }
    goToStep('assistant')
  }

  async function copyPrompt(target?: 'chatgpt' | 'claude') {
    try {
      await navigator.clipboard.writeText(activePrompt)
      setCopiedPrompt(true)
      setErrorMsg('')
    } catch {
      if (!target) {
        setErrorMsg('No pudimos copiar automáticamente. Podés seleccionar el texto arriba.')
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

  const stepIndex = step === 'experience' ? 0 : step === 'links' ? 1 : 2
  const steps: { id: StepId; label: string }[] = [
    { id: 'experience', label: 'Experiencia' },
    { id: 'links', label: 'Enlaces' },
    { id: 'assistant', label: 'Asistente' },
  ]

  const pdfAttachments = attachedFiles.filter((file) => file.kind === 'attach-in-chat')

  return (
    <div className="ob-page">
      <header className="ob-topbar">
        <a href="/" className="ob-brand" aria-label="Retro Summer Memo · Inicio">
          <WorkspaceBrand />
        </a>

        <div className="ob-topbar-right">
          {status.finished && step !== 'processing' ? (
            <span className="onboarding-done-pill">✓ Onboarding completado</span>
          ) : null}
          {assistant.available && !verified && step !== 'processing' ? (
            <button type="button" className="ob-quiet-action" onClick={assistant.onConnect}>
              Conectar asistente
            </button>
          ) : null}
          {(status.finished || step === 'assistant') && step !== 'processing' ? (
            <button type="button" className="ob-quiet-action" onClick={onFinishToMaster}>
              Ir a mi Master
            </button>
          ) : null}
        </div>
      </header>

      <main className="ob-stage" id="reader-content" tabIndex={-1}>
        {/* STEP 1: One unified fluid composer for LinkedIn, CV files, or both */}
        {step === 'experience' ? (
          <section key="experience" className="ob-step" aria-labelledby="ob-title-1">
            <h1 id="ob-title-1" className="ob-headline">
              Traé tu experiencia desde LinkedIn, un CV anterior, o <em>ambos.</em>
            </h1>

            <div
              className={dragging ? 'ob-composer is-dragging' : 'ob-composer'}
              onDragOver={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="ob-hidden-input"
                aria-label="Adjuntar archivo de CV"
                accept=".pdf,.doc,.docx,.txt,.md,.html,.rtf"
                onChange={(event) => {
                  void handleFiles(event.target.files)
                  event.target.value = ''
                }}
              />

              {attachedFiles.length > 0 ? (
                <div className="ob-attachments" aria-label="Archivos adjuntos">
                  {attachedFiles.map((file) => {
                    const imported = importedFileIds.includes(file.id)
                    return (
                      <span key={file.id} className="ob-file-pill">
                        <FileIcon />
                        <span className="ob-file-pill-name">{file.name}</span>
                        <small>{imported ? 'importado' : formatFileSize(file.size)}</small>
                        <button
                          type="button"
                          aria-label={`Quitar ${file.name}`}
                          onClick={() => {
                            setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))
                            setImportedFileIds((prev) => prev.filter((id) => id !== file.id))
                          }}
                        >
                          ×
                        </button>
                      </span>
                    )
                  })}
                </div>
              ) : null}

              <textarea
                className="ob-composer-input"
                autoFocus
                aria-label="LinkedIn o experiencia anterior"
                placeholder="Pegá tu enlace de LinkedIn, copiá el texto de tu perfil o arrastrá tu CV acá…"
                value={sourceText}
                onChange={(event) => setSourceText(event.target.value)}
              />

              <div className="ob-composer-bar">
                <div className="ob-composer-tools">
                  <button
                    type="button"
                    className="ob-attach-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <PaperclipIcon />
                    <span>Adjuntar CV</span>
                  </button>

                  {parsedBadges.length > 0 ? (
                    <span className="ob-live-readout" role="status">
                      Detectado: {parsedBadges.slice(0, 3).join(' · ')}
                    </span>
                  ) : null}
                </div>

                {sourceText.trim() && (parsedBadges.length > 0 || extractProfileLinks(sourceText).length > 0) ? (
                  <button
                    type="button"
                    className="ob-inline-save"
                    disabled={saving}
                    onClick={() => void persistSourceText()}
                  >
                    {saving ? 'Guardando…' : 'Guardar ahora'}
                  </button>
                ) : null}
              </div>
            </div>

            {savedNotice || status.totalEntries > 0 ? (
              <p className="ob-caption is-positive" role="status">
                {savedNotice ||
                  `${status.totalEntries} ${status.totalEntries === 1 ? 'entrada registrada' : 'entradas registradas'} en tu perfil.`}
              </p>
            ) : (
              <p className="ob-caption">
                Acepta PDF, DOCX, TXT o texto copiado directamente de LinkedIn.
              </p>
            )}
          </section>
        ) : null}

        {/* STEP 2: One fluid link composer — universal for any profession */}
        {step === 'links' ? (
          <section key="links" className="ob-step" aria-labelledby="ob-title-2">
            <h1 id="ob-title-2" className="ob-headline">
              Sumá los enlaces que muestran tu <em>trabajo.</em>
            </h1>

            <form className="ob-composer is-compact" onSubmit={(event) => void handleAddLinks(event)}>
              <div className="ob-link-input-row">
                <input
                  type="text"
                  autoFocus
                  className="ob-single-input"
                  aria-label="Enlaces profesionales"
                  placeholder="https://tuportfolio.com, behance.net/..., github.com/..."
                  value={linkInput}
                  onChange={(event) => setLinkInput(event.target.value)}
                />
                <button type="submit" className="ob-inline-save" disabled={saving || !linkInput.trim()}>
                  {saving ? '…' : 'Agregar'}
                </button>
              </div>

              {allKnownLinks.length > 0 ? (
                <div className="ob-chips-row" aria-label="Enlaces guardados">
                  {allKnownLinks.map((link) => (
                    <span key={link.url} className="ob-link-pill">
                      <strong>{link.label}</strong>
                      <span>{link.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')}</span>
                      <button
                        type="button"
                        aria-label={`Quitar ${link.label}`}
                        onClick={() => void handleRemoveLink(link)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </form>

            <p className="ob-caption">
              Portfolio, publicaciones, Behance, Dribbble, Substack, YouTube, GitHub o cualquier sitio propio.
            </p>

            {!doc.profile.name.trim() || nameDraft !== null ? (
              <div className="ob-name-row">
                <input
                  type="text"
                  aria-label="Tu nombre"
                  placeholder="Tu nombre y apellido (opcional)"
                  value={draftName}
                  onChange={(event) => setNameDraft(event.target.value)}
                  onBlur={() => void saveNameIfChanged()}
                />
              </div>
            ) : null}
          </section>
        ) : null}

        {/* STEP 3: Fluid editable prompt composer to launch ChatGPT / Claude */}
        {step === 'assistant' ? (
          <section key="assistant" className="ob-step" aria-labelledby="ob-title-3">
            <h1 id="ob-title-3" className="ob-headline">
              Completá tu perfil a partir de tus <em>conversaciones.</em>
            </h1>

            <div className="ob-composer">
              <textarea
                className="ob-prompt-editor"
                aria-label="Prompt para tu asistente"
                value={activePrompt}
                onChange={(event) => {
                  setCustomPrompt(event.target.value)
                  setCopiedPrompt(false)
                }}
              />

              <div className="ob-composer-bar">
                <div className="ob-composer-tools">
                  <button
                    type="button"
                    className={copiedPrompt ? 'ob-attach-btn is-copied' : 'ob-attach-btn'}
                    onClick={() => void copyPrompt()}
                  >
                    {copiedPrompt ? '✓ Copiado' : 'Copiar prompt'}
                  </button>
                  {customPrompt !== null ? (
                    <button
                      type="button"
                      className="ob-reset-link"
                      onClick={() => setCustomPrompt(null)}
                    >
                      Restaurar
                    </button>
                  ) : null}
                </div>

                <div className="ob-launch-group">
                  <button
                    type="button"
                    className="ob-claude-btn"
                    onClick={() => void copyPrompt('claude')}
                  >
                    {openedTarget === 'claude' ? 'Claude abierto ↗' : 'Abrir en Claude ↗'}
                  </button>
                  <button
                    type="button"
                    className="ob-chatgpt-btn"
                    onClick={() => void copyPrompt('chatgpt')}
                  >
                    {openedTarget === 'chatgpt' ? 'ChatGPT abierto ↗' : 'Abrir en ChatGPT ↗'}
                  </button>
                </div>
              </div>
            </div>

            <div className="ob-focus-row" role="group" aria-label="Enfoque opcional del prompt">
              {PROMPT_FOCUS_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="ob-focus-pill"
                  aria-pressed={focusId === option.id && customPrompt === null}
                  onClick={() => {
                    setFocusId(option.id)
                    setCustomPrompt(null)
                    setCopiedPrompt(false)
                    setOpenedTarget('')
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {pdfAttachments.length > 0 ? (
              <p className="ob-caption">
                Cuando se abra la conversación, adjuntá {pdfAttachments.map((file) => file.name).join(', ')}.
              </p>
            ) : null}
          </section>
        ) : null}

        {/* PROCESSING TRANSITION SCREEN -> EL MASTER */}
        {step === 'processing' ? (
          <section key="processing" className="ob-step ob-processing" aria-live="polite" aria-label="Procesando tu Master">
            <CompanionGlyph size={74} thinking />
            <h1 key={processingStage} className="ob-processing-title">
              {PROCESSING_MESSAGES[processingStage]}
            </h1>
            <div className="ob-processing-track" aria-hidden="true">
              <span className="ob-processing-fill" />
            </div>
            <p className="ob-caption">
              Tu Master concentra todo tu recorrido. Desde ahí creás instancias de CV enfocadas en cada búsqueda.
            </p>
            <button type="button" className="ob-quiet-action" onClick={onFinishToMaster}>
              Entrar ahora →
            </button>
          </section>
        ) : null}

        {errorMsg ? (
          <p className="ob-error" role="alert">
            {errorMsg}
          </p>
        ) : null}
      </main>

      {step !== 'processing' ? (
        <footer className="ob-dock">
          <div className="ob-dock-inner">
            <div className="ob-dock-left">
              {step !== 'experience' ? (
                <button
                  type="button"
                  className="ob-back-btn"
                  onClick={() => goToStep(step === 'assistant' ? 'links' : 'experience')}
                >
                  <span aria-hidden="true">←</span> Anterior
                </button>
              ) : null}
            </div>

            <nav className="ob-progress" aria-label="Pasos del onboarding">
              {steps.map((item, idx) => {
                const isActive = item.id === step
                const isPast = idx < stepIndex
                const unlocked = canReachStep(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!unlocked}
                    className={[
                      'ob-dot-bar',
                      isActive ? 'is-active' : '',
                      isPast ? 'is-past' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={`Paso ${idx + 1}: ${item.label}${unlocked ? '' : ' (bloqueado)'}`}
                    aria-current={isActive ? 'step' : undefined}
                    title={unlocked ? `Paso ${idx + 1}: ${item.label}` : 'Completá el paso anterior para desbloquear'}
                    onClick={() => goToStep(item.id)}
                  />
                )
              })}
            </nav>

            <div className="ob-dock-right">
              {step === 'experience' ? (
                <button
                  type="button"
                  className="ob-primary-btn"
                  disabled={saving || !step1Ready}
                  title={step1Ready ? undefined : 'Pegá tu LinkedIn, tu experiencia o adjuntá un CV para continuar'}
                  onClick={() => void continueFromExperience()}
                >
                  Continuar <span aria-hidden="true">→</span>
                </button>
              ) : step === 'links' ? (
                <button
                  type="button"
                  className="ob-primary-btn"
                  disabled={saving || !step2Ready}
                  title={step2Ready ? undefined : 'Sumá al menos un enlace o tu nombre para continuar'}
                  onClick={() => void continueFromLinks()}
                >
                  Continuar <span aria-hidden="true">→</span>
                </button>
              ) : (
                <button type="button" className="ob-primary-btn" onClick={startProcessingToMaster}>
                  Ir a mi Master <span aria-hidden="true">→</span>
                </button>
              )}
            </div>
          </div>
        </footer>
      ) : (
        <div aria-hidden="true" />
      )}
    </div>
  )
}

function PaperclipIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  )
}

function FileIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )
}
