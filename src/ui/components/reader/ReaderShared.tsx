import { useEffect, useRef, useState, type ReactNode } from 'react'
import { readerLink, type ReaderRoute } from '../../../domain/readerRoute'
import { WorkspaceIcon } from './WorkspaceIcon'

export type AssistantContext = { available: boolean; authorized: boolean; onConnect: () => void }
export type Navigate = (route: ReaderRoute, replace?: boolean) => void

export function ReaderLink({ to, navigate, children, className, current, title }: { to: ReaderRoute; navigate: Navigate; children: ReactNode; className?: string; current?: boolean; title?: string }) {
  return <a className={className} href={readerLink(to)} title={title} aria-current={current ? 'page' : undefined} onClick={(event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault(); navigate(to)
  }}>{children}</a>
}

export function ReaderDialog({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const previous = document.activeElement
    ref.current?.showModal()
    return () => {
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [])
  return <dialog ref={ref} className={`reader-dialog ${className}`} aria-label={title} onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <header><h2>{title}</h2><button type="button" className="reader-icon" aria-label="Cerrar" onClick={onClose}>×</button></header>
    {children}
  </dialog>
}

export function AssistantRequest({ prompt, assistant, label = 'Continuar en ChatGPT' }: { prompt: string; assistant: AssistantContext; label?: string }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)
  return <>
    <button type="button" className="reader-button" onClick={() => { setOpen(true); setCopied(false); setError(false) }}><WorkspaceIcon name="sparkle" size={15} />{label}</button>
    {open ? <ReaderDialog title={label} onClose={() => setOpen(false)}>
      <p>Copiá este pedido y pegalo en tu conversación con ChatGPT o Claude.</p>
      <textarea aria-label="Pedido para tu asistente" readOnly value={prompt} onFocus={(event) => event.target.select()} rows={5} />
      {!assistant.available ? <p className="reader-note">Para usar este pedido necesitás una cuenta de Retro Summer Memo conectada a tu asistente.</p> : !assistant.authorized ? <p className="reader-note">Primero conectá tu asistente para que pueda acceder a Retro Summer Memo.</p> : null}
      {error ? <p role="alert">No se pudo copiar. Seleccioná el texto y copialo manualmente.</p> : null}
      <div className="reader-actions">
        <button type="button" className="reader-button is-primary" onClick={async () => {
          try { await navigator.clipboard.writeText(prompt); setCopied(true); setError(false) } catch { setError(true) }
        }}>{copied ? 'Pedido copiado' : 'Copiar pedido'}</button>
        {assistant.available && !assistant.authorized
          ? <button type="button" className="reader-button" onClick={() => { setOpen(false); assistant.onConnect() }}>Conectar asistente</button>
          : <><a className="reader-button" href="https://chatgpt.com" target="_blank" rel="noreferrer">Abrir ChatGPT</a><a className="reader-button" href="https://claude.ai" target="_blank" rel="noreferrer">Abrir Claude</a></>}
      </div>
      <p className="reader-muted" role="status">{copied ? 'Copiado. Pegalo en tu conversación para enviarlo.' : 'Los cambios aparecerán en Retro Summer Memo cuando el asistente los guarde.'}</p>
    </ReaderDialog> : null}
  </>
}

export function EmptyState({ title, children, icon = 'cvs' }: { title: string; children?: ReactNode; icon?: 'career' | 'applications' | 'cvs' | 'updates' }) {
  return <section className="reader-empty"><span><WorkspaceIcon name={icon} size={23} /></span><h2>{title}</h2>{children}</section>
}
