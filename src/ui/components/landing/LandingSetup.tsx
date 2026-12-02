import { useState } from 'react'

const connectorUrl = 'https://retro-summer-memo.com/mcp'
const verifyPrompt = 'Verificá mi conexión con Retro Summer Memo'

const setup = {
  ChatGPT: {
    path: 'Plugins / Conectores → + → Añadir servidor MCP personalizado',
    step: 'Poné Retro Summer Memo como nombre, pegá la URL y elegí OAuth si te pide método de autenticación.',
    activate: 'En una charla nueva, escribí @Retro Summer Memo y enviá este mensaje:',
    docs: 'https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt',
  },
  Claude: {
    path: 'Personalizar → Conectores → Añadir conector personalizado',
    step: 'Poné Retro Summer Memo como nombre y pegá la URL. Si te pregunta cómo registrar OAuth, elegí registro automático.',
    activate: 'En el chat, abrí el menú +, entrá a Conectores, activá Retro Summer Memo y enviá:',
    docs: 'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp',
  },
  Grok: {
    path: 'Configuración → Herramientas / Integraciones → Servidor MCP remoto',
    step: 'Agregá un conector HTTP MCP con nombre Retro Summer Memo, pegá la URL y usá OAuth automático.',
    activate: 'Activá la herramienta en la conversación y probá con este pedido:',
    docs: '',
  },
}

export function LandingSetup() {
  const [assistant, setAssistant] = useState<keyof typeof setup>('ChatGPT')
  const [copied, setCopied] = useState<'url' | 'prompt' | null>(null)
  const guide = setup[assistant]

  async function copyText(value: string, kind: 'url' | 'prompt') {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 2200)
    } catch {
      setCopied(null)
    }
  }

  return (
    <section id="instalacion" className="landing-section landing-setup-band" aria-labelledby="setup-title" tabIndex={-1}>
      <div className="landing-setup-grid">
        <div className="landing-setup-intro">
          <span className="landing-kicker">Conector MCP · 2 minutos</span>
          <h2 id="setup-title">
            Conectá ChatGPT, Claude o <em>Grok.</em>
          </h2>
          <p>
            Agregá la URL del conector una sola vez en tu asistente favorito. OAuth seguro, sin contraseñas y revocable
            en 1 clic desde tu cuenta.
          </p>
          <ul className="landing-setup-badges" aria-label="Seguridad de conexión">
            <li>OAuth seguro</li>
            <li>Sin contraseñas</li>
            <li>Auto-update de habilidades</li>
          </ul>
        </div>

        <div className="landing-setup-card">
          <div className="landing-setup-card-head">
            <div className="tpl-segmented" role="group" aria-label="Asistente para la instalación">
              {(Object.keys(setup) as (keyof typeof setup)[]).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={assistant === name}
                  onClick={() => setAssistant(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            {guide.docs ? (
              <a className="landing-text-link" href={guide.docs} target="_blank" rel="noreferrer">
                Guía de {assistant} ↗
              </a>
            ) : null}
          </div>

          <ol className="landing-setup-steps">
            <li className="landing-setup-step">
              <span className="landing-setup-num" aria-hidden="true">01</span>
              <div className="landing-setup-step-body">
                <strong>Agregá el conector</strong>
                <p className="landing-setup-path">{guide.path}</p>
                <p>{guide.step}</p>
                <div className="landing-setup-url">
                  <input
                    type="url"
                    aria-label="URL del conector MCP"
                    value={connectorUrl}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button
                    type="button"
                    className={copied === 'url' ? 'landing-button is-copied' : 'landing-button is-primary'}
                    onClick={() => void copyText(connectorUrl, 'url')}
                  >
                    {copied === 'url' ? 'Copiada ✓' : 'Copiar URL'}
                  </button>
                </div>
              </div>
            </li>

            <li className="landing-setup-step">
              <span className="landing-setup-num" aria-hidden="true">02</span>
              <div className="landing-setup-step-body">
                <strong>Autorizá tu cuenta</strong>
                <p>Cuando te lo pida, iniciá sesión en Retro Summer Memo y confirmá el acceso.</p>
              </div>
            </li>

            <li className="landing-setup-step">
              <span className="landing-setup-num" aria-hidden="true">03</span>
              <div className="landing-setup-step-body">
                <strong>Probalo en el chat</strong>
                <p>{guide.activate}</p>
                <div className="landing-setup-prompt">
                  <code>«{verifyPrompt}»</code>
                  <button
                    type="button"
                    className="landing-setup-prompt-copy"
                    onClick={() => void copyText(verifyPrompt, 'prompt')}
                  >
                    {copied === 'prompt' ? 'Copiado ✓' : 'Copiar'}
                  </button>
                </div>
              </div>
            </li>
          </ol>
        </div>
      </div>

      <a href="#templates" className="landing-next">
        Mirá los templates que el motor puede generar <span aria-hidden="true">↓</span>
      </a>
    </section>
  )
}
