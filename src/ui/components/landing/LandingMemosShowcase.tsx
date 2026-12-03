import { useState } from 'react'
import { WorkspaceBrand } from '../brand/WorkspaceBrand'
import { WorkspaceIcon } from '../reader/WorkspaceIcon'

type DemoNovedad = {
  id: string
  text: string
  skills: string[]
  experience: string
  company: string
}

const DEMO_NOVEDADES: DemoNovedad[] = [
  {
    id: 'nov-1',
    text: 'Diseñé e integré endpoints REST con validación de esquemas y tests de integración.',
    skills: ['REST APIs', 'TypeScript', 'Testing'],
    experience: 'Principal Product Engineer',
    company: 'Estudio Sur · 2023 – Hoy',
  },
  {
    id: 'nov-2',
    text: 'Implementé automatizaciones con MCP para actualizar el perfil desde conversaciones.',
    skills: ['MCP', 'Node.js', 'AI Workflows'],
    experience: 'Tech Lead & Architecture',
    company: 'Lumen Labs · 2021 – 2023',
  },
]

export function LandingMemosShowcase() {
  const [acceptedIds, setAcceptedIds] = useState<string[]>([])
  const pendingCount = DEMO_NOVEDADES.length - acceptedIds.length

  function acceptDemo(id: string) {
    setAcceptedIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  return (
    <section id="auto-updates" className="landing-section landing-autoupdates" aria-labelledby="landing-autoupdate-title">
      <div className="landing-autoupdates-head">
        <span className="landing-kicker">Auto-updates</span>
        <h2 id="landing-autoupdate-title">
          Resumí tu mes. <em>Tu CV se actualiza solo.</em>
        </h2>
        <p>
          Pedile un resumen a Claude, ChatGPT o Grok y aprobá las novedades en un clic.
        </p>
      </div>

      <div className="demo-theater landing-autoupdates-theater">
        {/* Izquierda: conversación con el asistente sobre el fondo dusk */}
        <div className="landing-chat-mini">
          <div className="landing-chat-mini-head">
            <WorkspaceIcon name="sparkle" size={15} />
            <strong>Claude / ChatGPT / Grok</strong>
            <span>MCP conectado</span>
          </div>
          <div className="landing-chat-mini-body">
            <div className="landing-chat-bubble is-user">
              Resumí lo último que estuve haciendo y aprendiendo este mes y mandalo a Novedades.
            </div>
            <div className="landing-chat-bubble is-assistant">
              Listo. Detecté <strong>2 logros nuevos</strong> con sus habilidades y los dejé en tu bandeja de{' '}
              <em>Novedades</em> para que elijas en qué experiencias incluirlos.
            </div>
          </div>
        </div>

        {/* Derecha: navegador cuadrado/proporcionado de Retro Summer Memo sobre el mismo fondo */}
        <div className="landing-browser-window landing-rsm-browser">
          <div className="landing-browser-bar">
            <div className="landing-browser-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="landing-browser-url">https://retro-summer-memo.com/?view=updates</div>
            {acceptedIds.length > 0 ? (
              <button type="button" className="landing-browser-open" onClick={() => setAcceptedIds([])}>
                Reiniciar demo ↺
              </button>
            ) : null}
          </div>

          <div className="landing-rsm-app">
            <aside className="landing-rsm-sidebar" aria-hidden="true">
              <div className="landing-rsm-brand">
                <WorkspaceBrand />
              </div>
              <nav className="landing-rsm-nav">
                <span>Postulaciones</span>
                <span>Mi Perfil</span>
                <span className="is-active">
                  Novedades {pendingCount > 0 ? <small>+{pendingCount}</small> : null}
                </span>
                <span>Instancias</span>
              </nav>
            </aside>

            <div className="landing-rsm-main">
              <div className="landing-rsm-main-head">
                <strong>Novedades</strong>
                <small>
                  {acceptedIds.length === 0
                    ? 'Tocá Aceptar para ver cómo se suma a tu Master'
                    : `${acceptedIds.length} ${acceptedIds.length === 1 ? 'novedad sumada' : 'novedades sumadas'} al Master CV`}
                </small>
              </div>

              <div className="landing-rsm-cards">
                {DEMO_NOVEDADES.map((item) => {
                  const accepted = acceptedIds.includes(item.id)
                  return (
                    <div key={item.id} className={accepted ? 'landing-rsm-card is-accepted' : 'landing-rsm-card'}>
                      <p>{item.text}</p>
                      <div className="landing-rsm-skills">
                        {item.skills.map((skill) => (
                          <span key={skill}>+ {skill}</span>
                        ))}
                      </div>
                      <div className="landing-rsm-card-foot">
                        <div className="landing-rsm-exp">
                          <strong>{item.experience}</strong>
                          <small>{item.company}</small>
                        </div>
                        {accepted ? (
                          <span className="landing-rsm-done">✓ Incluido en Master</span>
                        ) : (
                          <button
                            type="button"
                            className="landing-rsm-accept"
                            onClick={() => acceptDemo(item.id)}
                          >
                            Aceptar
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
