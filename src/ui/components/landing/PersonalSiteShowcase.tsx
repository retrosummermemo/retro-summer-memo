import { useMemo, useState } from 'react'
import {
  createDirectorsCutStarter,
  personalSiteTemplates,
  toPublicSitePayload,
  type PersonalSiteTemplateId,
} from '../../../domain/personalSite'
import { emptyProfile } from '../../../domain/model'
import { loginLink, readerLink } from '../../../domain/readerRoute'
import { PersonalSiteRenderer } from '../site/PersonalSiteRenderer'
import { examplePortrait, exampleStripPhotos } from '../site/examplePhotos'

const showcaseProfile = {
  ...emptyProfile(),
  name: 'Mateo Vidal',
  jobs: [
    {
      id: 'demo-job-1',
      company: 'Estudio Sur',
      roles: [{ id: 'demo-r1', title: 'Principal Product Designer', location: 'Buenos Aires', start: '2023', end: 'Hoy' }],
    },
    {
      id: 'demo-job-2',
      company: 'Lumen Labs',
      roles: [{ id: 'demo-r2', title: 'Product Designer & Frontend', location: 'Remoto', start: '2020', end: '2023' }],
    },
    {
      id: 'demo-job-3',
      company: 'Taller Norte',
      roles: [{ id: 'demo-r3', title: 'Frontend Developer', location: 'Remoto', start: '2018', end: '2020' }],
    },
  ],
}

const baseStarter = createDirectorsCutStarter('Mateo Vidal', 'mateovidal.com', examplePortrait, exampleStripPhotos)

export function PersonalSiteShowcase({ canOpenWorkspace }: { canOpenWorkspace: boolean }) {
  const [templateId, setTemplateId] = useState<PersonalSiteTemplateId>('editorial-atelier')
  const [liveOpen, setLiveOpen] = useState(false)
  const [liveTab, setLiveTab] = useState<'home' | 'about'>('home')

  const payload = useMemo(
    () =>
      toPublicSitePayload(
        {
          ...baseStarter,
          templateId,
        },
        showcaseProfile,
      ),
    [templateId],
  )

  function openLive(tab: 'home' | 'about' = 'home') {
    setLiveTab(tab)
    setLiveOpen(true)
  }

  return (
    <section id="sitio-personal" className="landing-section landing-site-showcase" aria-labelledby="landing-site-title">
      <div className="landing-site-copy">
        <span className="landing-kicker">Bonus track · Tu página personal</span>
        <h2 id="landing-site-title">
          Tu CV abre entrevistas. <em>Tu sitio te presenta.</em>
        </h2>
        <p>
          Con las mismas charlas que ya tenés en ChatGPT o Claude, armá una página personal minimalista en tu propio
          dominio: tu historia, fotos, notas, proyectos y links.
        </p>

        <div className="landing-site-controls">
          <div className="landing-template-pills" role="group" aria-label="Elegir estilo de página personal">
            {personalSiteTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                aria-pressed={templateId === tpl.id}
                onClick={() => setTemplateId(tpl.id)}
              >
                <span className="landing-template-dot" style={{ background: tpl.accent }} aria-hidden="true" />
                <span>{tpl.name}</span>
              </button>
            ))}
          </div>
          <div className="landing-site-cta-row">
            <a
              href={canOpenWorkspace ? readerLink({ view: 'site' }) : loginLink()}
              className="landing-button is-primary"
            >
              {canOpenWorkspace ? 'Editar mi sitio' : 'Crear mi sitio'}
            </a>
            <button type="button" className="landing-button" onClick={() => openLive('home')}>
              Ver ejemplo en vivo ↗
            </button>
          </div>
        </div>
      </div>

      {/* Full-height balanced preview window (no nested scroll trap) + 1-click live interactive view */}
      <div className="landing-site-stage">
        <div className="landing-browser-window">
          <div className="landing-browser-bar">
            <div className="landing-browser-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="landing-browser-url">https://mateovidal.com</div>
            <button type="button" className="landing-browser-open" onClick={() => openLive('about')}>
              Ver «Sobre mí» ↗
            </button>
          </div>
          <div className="landing-browser-preview" onClick={() => openLive('home')}>
            <div className="landing-browser-preview-inner" aria-hidden="true">
              <PersonalSiteRenderer payload={payload} embedded />
            </div>
            <div className="landing-browser-fade">
              <button
                type="button"
                className="landing-button is-primary"
                onClick={(event) => {
                  event.stopPropagation()
                  openLive('home')
                }}
              >
                Explorar ejemplo completo en vivo ↗
              </button>
            </div>
          </div>
        </div>
      </div>

      {liveOpen ? (
        <div
          className="landing-live-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Ejemplo en vivo de página personal"
        >
          <div className="landing-live-bar">
            <span>
              Ejemplo interactivo · <strong>https://mateovidal.com</strong>
            </span>
            <div className="landing-template-pills" role="group" aria-label="Cambiar estilo del ejemplo">
              {personalSiteTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={templateId === tpl.id}
                  onClick={() => setTemplateId(tpl.id)}
                >
                  <span className="landing-template-dot" style={{ background: tpl.accent }} aria-hidden="true" />
                  <span>{tpl.name}</span>
                </button>
              ))}
            </div>
            <div className="landing-live-bar-actions">
              <a
                href={canOpenWorkspace ? readerLink({ view: 'site' }) : loginLink()}
                className="landing-button is-primary"
              >
                {canOpenWorkspace ? 'Editar mi sitio' : 'Crear el mío'}
              </a>
              <button type="button" className="landing-button" onClick={() => setLiveOpen(false)}>
                Cerrar ×
              </button>
            </div>
          </div>
          <div className="landing-live-body">
            <PersonalSiteRenderer key={`${templateId}-${liveTab}`} payload={payload} initialTab={liveTab} />
          </div>
        </div>
      ) : null}
    </section>
  )
}
