import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  assistantById,
  assistants,
  buildMemoPrompt,
  capabilityLabels,
  launchUrl,
  matchConnectedApp,
  planOf,
  summarizeInbox,
  type AssistantId,
  type Capability,
} from '../../../domain/assistants'
import { sectionsView } from '../../../domain/content'
import { describeInboxItem, type InboxItem, type NewInboxItem } from '../../../domain/inbox'
import { kindLabel, memoTimeline } from '../../../domain/memo'
import type { ResumeDocument } from '../../../domain/model'
import { classifyLink, markOnboardingCompleted, readAttachedCvFile } from '../../../domain/onboardingImport'
import type { ConnectedApp } from '../../../ports/auth'
import type { InboxStore } from '../../../ports/inbox'
import { WorkspaceBrand } from '../brand/WorkspaceBrand'
import { useDictation } from './useDictation'
import { useInbox } from './useInbox'
import './onboarding.css'
import './memoOnboarding.css'

type StepId = 'connect' | 'upload' | 'watch'

const STEPS: { id: StepId; label: string }[] = [
  { id: 'connect', label: 'Conectá tu IA' },
  { id: 'upload', label: 'Subí y contá' },
  { id: 'watch', label: 'Tu Memo' },
]

/** Largest file the inbox bucket takes. */
const MAX_FILE_BYTES = 25 * 1024 * 1024
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b(?:linkedin\.com|github\.com|behance\.net|dribbble\.com|medium\.com|substack\.com)\/[^\s<>"']*/gi

const STORAGE_KEY = 'rsm-memo-onboarding'

type Saved = { assistant?: AssistantId; plans?: Record<string, string> }

function readSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Saved) : {}
  } catch {
    return {}
  }
}

function writeSaved(value: Saved) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    // Storage blocked: the choice is just not remembered.
  }
}

type Props = {
  document: ResumeDocument
  inbox?: InboxStore
  /** Where assistants connect; none in the browser-only mode. */
  mcpUrl?: string
  /** Assistants the user authorized (null while loading, or when there is no OAuth server). */
  apps: ConnectedApp[] | null
  verified: boolean
  refreshApps: () => Promise<void>
  onManageConnections?: () => void
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
  onOpenMemo: () => void
}

export function MemoOnboarding({ document: doc, inbox, mcpUrl, apps, verified, refreshApps, onManageConnections, onUpdateDocument, onOpenMemo }: Props) {
  const [step, setStep] = useState<StepId>(() => (verified ? 'upload' : 'connect'))
  const [saved, setSaved] = useState<Saved>(readSaved)
  const [picked, setPicked] = useState<AssistantId | null>(null)
  const connected = apps?.[0]
  const connectedId = connected ? matchConnectedApp(connected.name) : undefined
  const assistantId: AssistantId = picked ?? connectedId ?? saved.assistant ?? 'claude'
  const assistant = assistantById(assistantId)
  const plan = planOf(assistant, saved.plans?.[assistant.id] ?? '')
  const capability: Capability = plan.capability

  const { items, uploading, add, remove, dismissFailed } = useInbox(inbox)
  const [draft, setDraft] = useState('')
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [launch, setLaunch] = useState<{ prompt: string; url: string; prefilled: boolean; startedAt: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const dictation = useDictation({
    onText: (text) => void add({ kind: 'dictation', name: `Audio dictado · ${text.split(/\s+/).slice(0, 6).join(' ')}…`, text }),
    onAudio: (audio) => void addFile(audio),
  })

  // While on step 1, look for the authorization every few seconds (it happens in another tab).
  useEffect(() => {
    if (step !== 'connect') return
    const timer = window.setInterval(() => void refreshApps(), 5000)
    return () => window.clearInterval(timer)
  }, [step, refreshApps])

  function choose(id: AssistantId) {
    setPicked(id)
    const next = { ...saved, assistant: id }
    setSaved(next)
    writeSaved(next)
  }

  function choosePlan(planId: string) {
    const next = { ...saved, plans: { ...saved.plans, [assistant.id]: planId } }
    setSaved(next)
    writeSaved(next)
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('No se pudo copiar automáticamente: seleccioná el texto y copialo.')
    }
  }

  /** Splits what was typed into links and a note, and sends each to the inbox. */
  function draftItems(text: string): NewInboxItem[] {
    const links = [...new Set((text.match(URL_PATTERN) ?? []).map((url) => url.replace(/[.,;:)]+$/, '')))]
    const rest = links.reduce((acc, url) => acc.split(url).join(' '), text).replace(/\s+/g, ' ').trim()
    const found: NewInboxItem[] = links.map((url) => {
      const detected = classifyLink(url)
      return { kind: 'link', name: detected?.label ?? 'Link', text: detected?.url ?? url }
    })
    if (rest.length >= 3) {
      found.push({ kind: 'text', name: rest.split(/\s+/).slice(0, 7).join(' ') + (rest.split(/\s+/).length > 7 ? '…' : ''), text: text.trim() })
    }
    return found
  }

  async function addDraft() {
    const text = draft.trim()
    if (!text) return
    setDraft('')
    setError('')
    for (const item of draftItems(text)) await add(item)
  }

  async function addFile(file: File) {
    if (file.size > MAX_FILE_BYTES) {
      setError(`${file.name} pesa más de 25 MB: subí una versión más liviana.`)
      return
    }
    let text = ''
    try {
      const read = await readAttachedCvFile(file)
      text = read.extractedText ?? ''
    } catch {
      text = ''
    }
    await add({ kind: 'file', name: file.name, text, mimeType: file.type, size: file.size }, file)
  }

  function addFiles(list: FileList | null) {
    if (!list) return
    setError('')
    for (const file of Array.from(list)) void addFile(file)
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  const inboxItems = useMemo(() => items ?? [], [items])
  const busy = uploading.some((entry) => !entry.error)

  function finish() {
    const pending = draft.trim() ? draftItems(draft) : []
    const all: Pick<InboxItem, 'kind' | 'name' | 'text' | 'mimeType'>[] = [
      ...inboxItems.filter((item) => item.status === 'new'),
      ...pending.map((item) => ({ ...item, mimeType: item.mimeType ?? '' })),
    ]
    const prompt = buildMemoPrompt({ assistantId: assistant.id, summary: summarizeInbox(all) })
    const target = launchUrl(assistant.id, prompt)
    // Clipboard and the new tab start inside the click, or the browser blocks them.
    void navigator.clipboard?.writeText(prompt).catch(() => undefined)
    if (target.url) window.open(target.url, '_blank', 'noopener,noreferrer')
    setLaunch({ prompt, ...target, startedAt: timestamp() })
    if (pending.length) {
      setDraft('')
      void (async () => {
        for (const item of pending) await add(item)
      })()
    }
    void onUpdateDocument((current) => markOnboardingCompleted(current))
    setStep('watch')
  }

  const stepIndex = STEPS.findIndex((item) => item.id === step)

  return (
    <div className="ob-page mo-page">
      <header className="ob-topbar">
        <a href="/" className="ob-brand" aria-label="Retro Summer Memo · Inicio">
          <WorkspaceBrand />
        </a>
        <div className="ob-topbar-right">
          {connected ? <span className="mo-connected-pill">✓ Conectado con {connected.name}</span> : null}
          <button type="button" className="ob-quiet-action" onClick={onOpenMemo}>
            Ir a mi Memo
          </button>
        </div>
      </header>

      <main className="ob-stage mo-stage" id="reader-content" tabIndex={-1}>
        {step === 'connect' ? (
          <section className="ob-step mo-step" aria-labelledby="mo-title-1">
            <p className="mo-kicker">Paso 1 de 3</p>
            <h1 id="mo-title-1" className="ob-headline mo-headline">
              Conectá Retro Summer Memo con tu <em>IA favorita.</em>
            </h1>
            <p className="ob-caption mo-lede">Tu IA va a leer y guardar tu Memo mientras charlan. Elegí cuál usás y tu plan: te decimos qué funciona.</p>

            <div className="mo-assistants" role="radiogroup" aria-label="Tu asistente">
              {assistants.map((item) => {
                const isConnected = connectedId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={item.id === assistant.id}
                    className={item.id === assistant.id ? 'mo-assistant is-selected' : 'mo-assistant'}
                    onClick={() => choose(item.id)}
                  >
                    <span className="mo-assistant-name">
                      {item.name}
                      {item.recommended ? <small className="mo-badge">Recomendado</small> : null}
                      {isConnected ? <small className="mo-badge is-done">✓ Conectado</small> : null}
                    </span>
                    <span className="mo-assistant-tagline">{item.tagline}</span>
                  </button>
                )
              })}
            </div>

            <div className="mo-panel">
              <div className="mo-plan-row">
                <label className="mo-plan">
                  <span>Tu plan de {assistant.name}</span>
                  <select value={plan.id} onChange={(event) => choosePlan(event.target.value)}>
                    {assistant.plans.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <span className={`mo-capability is-${capability}`} role="status">
                  {capabilityLabels[capability]}
                </span>
              </div>
              {plan.note ? <p className="mo-note">{plan.note}</p> : null}
              {capability !== 'write' && assistant.id !== 'claude' ? (
                <p className="mo-suggest">
                  Para que tu IA guarde en tu Memo sin pagar, usá <strong>Claude</strong>: con el plan gratis ya funciona.{' '}
                  <button type="button" className="mo-link" onClick={() => choose('claude')}>
                    Usar Claude
                  </button>
                </p>
              ) : null}

              {capability !== 'none' ? (
                <>
                  <ol className="mo-steps">
                    {assistant.steps.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ol>
                  {mcpUrl ? (
                    <div className="mo-url">
                      <input aria-label="URL del conector" readOnly value={mcpUrl} onFocus={(event) => event.target.select()} />
                      <button type="button" className="ob-inline-save" onClick={() => void copy(mcpUrl)}>
                        {copied ? 'Copiada' : 'Copiar URL'}
                      </button>
                    </div>
                  ) : (
                    <p className="mo-note">
                      Estás usando la versión local: para conectar una IA entrá a retro-summer-memo.com con tu cuenta.
                    </p>
                  )}
                  <p className="mo-note">{assistant.inChat}</p>
                  {assistant.caveats.map((text) => (
                    <p key={text} className="mo-note">
                      {text}
                    </p>
                  ))}
                </>
              ) : null}

              {connected || mcpUrl ? <div className="mo-status" role="status" aria-live="polite">
                {connected ? (
                  <>
                    <strong className="mo-ok">✓ Conectado con {connected.name}</strong>
                    {onManageConnections ? (
                      <button type="button" className="mo-link" onClick={onManageConnections}>
                        Ver conexiones
                      </button>
                    ) : null}
                  </>
                ) : apps === null && mcpUrl ? (
                  <span className="mo-waiting">Buscando conexiones…</span>
                ) : mcpUrl ? (
                  <span className="mo-waiting">
                    <span className="mo-pulse" aria-hidden="true" /> Esperando que conectes tu IA. Cuando autorices el acceso, lo vas a ver acá.
                  </span>
                ) : null}
              </div> : null}
            </div>
          </section>
        ) : null}

        {step === 'upload' ? (
          <section className="ob-step mo-step" aria-labelledby="mo-title-2">
            <p className="mo-kicker">Paso 2 de 3</p>
            <h1 id="mo-title-2" className="ob-headline mo-headline">
              Subí y contame <em>todo lo que quieras.</em>
            </h1>
            <p className="ob-caption mo-lede">
              CVs viejos, tu LinkedIn en PDF, links, notas, audios, lo que sea. Tu IA lo lee y arma tu Memo: trabajos, logros, proyectos, estudios e intereses.
            </p>

            <div
              className={dragging ? 'ob-composer mo-composer is-dragging' : 'ob-composer mo-composer'}
              onDragOver={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <input
                ref={fileInput}
                type="file"
                multiple
                className="ob-hidden-input"
                aria-label="Adjuntar archivos"
                accept=".pdf,.doc,.docx,.txt,.md,.html,.rtf,.csv,.json,image/*,audio/*"
                onChange={(event) => {
                  addFiles(event.target.files)
                  event.target.value = ''
                }}
              />
              {inboxItems.length > 0 || uploading.length > 0 ? (
                <ul className="mo-chips" aria-label="Lo que subiste">
                  {uploading.map((entry) => (
                    <li key={entry.key} className={entry.error ? 'mo-chip is-error' : 'mo-chip is-uploading'}>
                      <span className="mo-chip-name">{entry.name}</span>
                      <small>{entry.error ?? 'Subiendo…'}</small>
                      {entry.error ? (
                        <button type="button" aria-label={`Quitar ${entry.name}`} onClick={() => dismissFailed(entry.key)}>
                          ×
                        </button>
                      ) : null}
                    </li>
                  ))}
                  {inboxItems.map((item) => (
                    <li key={item.id} className={item.status === 'processed' ? 'mo-chip is-read' : 'mo-chip'} title={describeInboxItem(item)}>
                      <span className="mo-chip-kind" aria-hidden="true">{chipIcon(item)}</span>
                      <span className="mo-chip-name">{item.kind === 'link' ? item.text.replace(/^https?:\/\/(www\.)?/i, '') : item.name || 'Nota'}</span>
                      <small>{item.status === 'processed' ? 'Leído por tu IA' : 'Listo'}</small>
                      <button type="button" aria-label={`Quitar ${item.name || 'nota'}`} onClick={() => void remove(item.id)}>
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <textarea
                className="ob-composer-input mo-input"
                aria-label="Contá lo que quieras o pegá links"
                placeholder="Contame en qué trabajaste, qué proyectos tenés, qué estás aprendiendo… o pegá tu LinkedIn, portfolio o GitHub."
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault()
                    void addDraft()
                  }
                }}
              />
              {dictation.active ? (
                <p className="mo-transcript" aria-live="polite">
                  <span className="mo-rec" aria-hidden="true" />
                  {dictation.mode === 'speech' ? dictation.transcript || 'Te escucho…' : 'Grabando… tocá "Terminar" cuando quieras.'}
                </p>
              ) : null}
              <div className="ob-composer-bar">
                <div className="ob-composer-tools">
                  <button type="button" className="ob-attach-btn" onClick={() => fileInput.current?.click()}>
                    <PaperclipIcon />
                    <span>Adjuntar</span>
                  </button>
                  {dictation.mode !== 'none' ? (
                    <button
                      type="button"
                      className={dictation.active ? 'ob-attach-btn mo-mic is-active' : 'ob-attach-btn mo-mic'}
                      aria-pressed={dictation.active}
                      onClick={() => (dictation.active ? dictation.stop() : dictation.start())}
                    >
                      <MicIcon />
                      <span>{dictation.active ? 'Terminar' : dictation.mode === 'speech' ? 'Dictar' : 'Grabar audio'}</span>
                    </button>
                  ) : null}
                </div>
                <button type="button" className="ob-inline-save" disabled={!draft.trim()} onClick={() => void addDraft()}>
                  Agregar
                </button>
              </div>
            </div>
            {dictation.error ? <p className="ob-error" role="alert">{dictation.error}</p> : null}
            {!inbox ? <p className="ob-caption">Esta versión no guarda archivos: entrá con tu cuenta para que tu IA pueda leerlos.</p> : null}
            {capability !== 'write' ? (
              <p className="mo-warning" role="note">
                Con {assistant.name} {plan.label} tu IA {capability === 'read' ? 'puede leer pero no guardar' : 'no puede conectarse'}: para que arme tu Memo, usá Claude (gratis) o un plan que guarde.
              </p>
            ) : null}
          </section>
        ) : null}

        {step === 'watch' ? (
          <WatchStep
            doc={doc}
            items={inboxItems}
            assistantName={assistant.name}
            launch={launch}
            onCopy={(text) => void copy(text)}
            copied={copied}
          />
        ) : null}

        {error ? (
          <p className="ob-error" role="alert">
            {error}
          </p>
        ) : null}
      </main>

      <footer className="ob-dock">
        <div className="ob-dock-inner">
          <div className="ob-dock-left">
            {step !== 'connect' ? (
              <button type="button" className="ob-back-btn" onClick={() => setStep(step === 'watch' ? 'upload' : 'connect')}>
                <span aria-hidden="true">←</span> Anterior
              </button>
            ) : (
              <button type="button" className="ob-back-btn" onClick={() => setStep('upload')}>
                Saltear por ahora
              </button>
            )}
          </div>
          <nav className="ob-progress" aria-label="Pasos del onboarding">
            {STEPS.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={['ob-dot-bar', item.id === step ? 'is-active' : '', index < stepIndex ? 'is-past' : ''].filter(Boolean).join(' ')}
                aria-label={`Paso ${index + 1}: ${item.label}`}
                aria-current={item.id === step ? 'step' : undefined}
                disabled={item.id === 'watch' && !launch}
                onClick={() => setStep(item.id)}
              />
            ))}
          </nav>
          <div className="ob-dock-right">
            {step === 'connect' ? (
              <button type="button" className="ob-primary-btn" onClick={() => setStep('upload')}>
                {connected ? 'Seguir' : 'Ya lo conecté'} <span aria-hidden="true">→</span>
              </button>
            ) : step === 'upload' ? (
              <button
                type="button"
                className="ob-primary-btn"
                disabled={busy}
                title={busy ? 'Esperá a que termine de subir' : undefined}
                onClick={finish}
              >
                {busy ? 'Subiendo…' : 'Listo'} <span aria-hidden="true">→</span>
              </button>
            ) : (
              <button type="button" className="ob-primary-btn" onClick={onOpenMemo}>
                Ir a mi Memo <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  )
}

function WatchStep({
  doc,
  items,
  assistantName,
  launch,
  onCopy,
  copied,
}: {
  doc: ResumeDocument
  items: InboxItem[]
  assistantName: string
  launch: { prompt: string; url: string; prefilled: boolean; startedAt: string } | null
  onCopy: (text: string) => void
  copied: boolean
}) {
  const fresh = memoTimeline(doc.memo).filter((entry) => entry.status !== 'dismissed' && (!launch || entry.at >= launch.startedAt))
  const read = items.filter((item) => item.status === 'processed').length
  const entries = sectionsView(doc).reduce((sum, section) => sum + section.entries.length, 0)
  const saved = doc.memo.filter((entry) => entry.status === 'saved').length
  return (
    <section className="ob-step mo-step" aria-labelledby="mo-title-3">
      <p className="mo-kicker">Paso 3 de 3</p>
      <h1 id="mo-title-3" className="ob-headline mo-headline">
        Mirá cómo se llena <em>tu Memo.</em>
      </h1>
      <div className="mo-panel mo-launch">
        {launch ? (
          <p>
            {launch.url
              ? launch.prefilled
                ? `Te abrimos ${assistantName} con el pedido escrito: solo tocá enviar. Si no aparece, pegalo: ya está copiado.`
                : `Te abrimos ${assistantName}: pegá el pedido en el chat, ya está copiado.`
              : 'El pedido está copiado: pegalo en tu asistente.'}
          </p>
        ) : (
          <p>Cuando le pidas a tu IA que lea lo que subiste, lo vas a ver entrar acá.</p>
        )}
        {launch ? (
          <div className="mo-launch-actions">
            {launch.url ? (
              <a className="ob-inline-save" href={launch.url} target="_blank" rel="noreferrer">
                Abrir {assistantName} de nuevo
              </a>
            ) : null}
            <button type="button" className="ob-attach-btn" onClick={() => onCopy(launch.prompt)}>
              {copied ? '✓ Copiado' : 'Copiar pedido'}
            </button>
          </div>
        ) : null}
      </div>

      <div className="mo-watch">
        <div className="mo-panel">
          <h2>
            Lo que subiste <small>{items.length ? `${read}/${items.length} leídos` : ''}</small>
          </h2>
          {items.length ? (
            <ul className="mo-watch-list">
              {items.map((item) => (
                <li key={item.id} className={item.status === 'processed' ? 'is-read' : ''}>
                  <span aria-hidden="true">{item.status === 'processed' ? '✓' : '·'}</span>
                  <span>{describeInboxItem(item)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mo-note">No subiste nada: tu IA te va a ir preguntando.</p>
          )}
        </div>
        <div className="mo-panel">
          <h2>
            Lo que entra a tu Memo <small>{saved ? `${saved} recuerdos · ${entries} entradas` : ''}</small>
          </h2>
          {fresh.length ? (
            <ul className="mo-watch-list is-memo" aria-live="polite">
              {fresh.slice(0, 8).map((entry) => (
                <li key={entry.id}>
                  <small className="mo-badge">{kindLabel(entry.kind)}</small>
                  <span>{entry.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mo-waiting" role="status">
              <span className="mo-pulse" aria-hidden="true" /> Esperando a tu IA…
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

/** Now, as stored timestamps write it (kept out of render). */
function timestamp(): string {
  return new Date().toISOString()
}

function chipIcon(item: InboxItem): string {
  if (item.kind === 'link') return '🔗'
  if (item.kind === 'dictation') return '🎙'
  if (item.kind === 'text') return '✎'
  if (item.mimeType.startsWith('audio/')) return '🎧'
  if (item.mimeType.startsWith('image/')) return '🖼'
  return '📄'
}

function PaperclipIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  )
}

function MicIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z M19 10v2a7 7 0 0 1-14 0v-2 M12 19v3" />
    </svg>
  )
}
