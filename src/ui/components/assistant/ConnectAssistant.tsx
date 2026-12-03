import { useState } from 'react'
import type { ConnectedApp } from '../../../ports/auth'
import { formatDateTime } from '../../format'
import { ReaderDialog } from '../reader/ReaderShared'
import { PromptHint } from './PromptHint'
import { prompts } from './prompts'

export function ConnectAssistant({ mcpUrl, apps, onDisconnect, onClose }: {
  mcpUrl: string
  apps: ConnectedApp[] | null
  onDisconnect: (clientId: string) => Promise<void>
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  return <ReaderDialog title="Conectá tu asistente" onClose={onClose}>
    <p>Usá este conector MCP para que ChatGPT o Claude puedan trabajar con tus datos de Retro Summer Memo.</p>
    <ol className="reader-connect-steps">
      <li><strong>Agregá Retro Summer Memo como conector</strong><p>Desde la configuración de apps o conectores de tu asistente, agregá un conector personalizado con esta URL. En ChatGPT puede requerir modo desarrollador o permisos del espacio de trabajo.</p>
        <div className="assistant-url"><input aria-label="URL del conector MCP" readOnly value={mcpUrl} onFocus={(event) => event.target.select()} /><button type="button" className="reader-button" onClick={async () => {
          try { await navigator.clipboard.writeText(mcpUrl); setCopied(true); setError('') } catch { setError('No se pudo copiar. Seleccioná la URL y copiala manualmente.') }
        }}>{copied ? 'Copiada' : 'Copiar URL'}</button></div>
      </li>
      <li><strong>Autorizá el acceso a Retro Summer Memo</strong><p>Iniciá sesión cuando tu asistente te lo pida y aceptá el pedido de acceso.</p></li>
      <li><strong>Probá el conector en una conversación</strong><p>Activá Retro Summer Memo en el chat y enviá este pedido.</p><PromptHint label="" prompt={prompts.verifyConnection} /></li>
    </ol>
    {error ? <p role="alert">{error}</p> : null}
    <h3>Asistentes autorizados</h3>
    {apps === null ? <p>Cargando…</p> : !apps.length ? <p className="reader-muted">Todavía no hay autorizaciones registradas.</p> : <ul className="assistant-apps">{apps.map((app) => <li key={app.clientId}><span>{app.name}<small className="reader-muted"> · desde {formatDateTime(app.grantedAt)}</small></span><button type="button" className="reader-button" disabled={busy !== null} onClick={async () => {
      setBusy(app.clientId)
      try { await onDisconnect(app.clientId); setError('') } catch { setError('No se pudo desconectar el asistente. Volvé a intentar.') } finally { setBusy(null) }
    }}>{busy === app.clientId ? 'Desconectando…' : 'Desconectar'}</button></li>)}</ul>}
    <div className="reader-actions"><a className="reader-button is-primary" href="https://chatgpt.com" target="_blank" rel="noreferrer">Abrir ChatGPT</a><a className="reader-button" href="https://claude.ai" target="_blank" rel="noreferrer">Abrir Claude</a></div>
  </ReaderDialog>
}
