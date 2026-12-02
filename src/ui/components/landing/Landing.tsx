import { loginLink, readerLink } from '../../../domain/readerRoute'
import { WorkspaceBrand } from '../brand/WorkspaceBrand'
import { ChatShowcase } from './ChatShowcase'
import { LandingPricing } from './LandingPricing'
import { LandingMemosShowcase } from './LandingMemosShowcase'
import { LandingSetup } from './LandingSetup'
import { PersonalSiteShowcase } from './PersonalSiteShowcase'
import { TemplateMarketplace } from './TemplateMarketplace'
import resumeIllustration from './assets/resume-illustration.svg'
import './landing.css'

export function Landing({ canOpenWorkspace }: { canOpenWorkspace: boolean }) {
  const workspaceHref = canOpenWorkspace ? readerLink({ view: 'career' }) : loginLink()

  return (
    <div className="landing workspace-theme">
      <header className="landing-head">
        <div className="landing-shell">
          <a href="#inicio" className="landing-brand" aria-label="Retro Summer Memo">
            <WorkspaceBrand />
          </a>
          <nav aria-label="Navegación principal">
            <a className="landing-nav-link" href="#demo">Cómo funciona</a>
            <a className="landing-nav-link" href="#auto-updates">Auto-updates</a>
            <a className="landing-nav-link" href="#sitio-personal">Página personal</a>
            <a className="landing-nav-link" href="#templates">Templates</a>
            <a className="landing-nav-link" href="#instalacion">Conectar</a>
            <a className="landing-nav-link" href="#precios">Precios</a>
            <a className="landing-button landing-login" href={workspaceHref}>
              {canOpenWorkspace ? 'Abrir mi espacio' : 'Iniciar sesión'}
            </a>
          </nav>
        </div>
      </header>

      <main className="landing-shell">
        <section id="inicio" className="landing-section landing-intro" aria-labelledby="landing-title" tabIndex={-1}>
          <div className="landing-copy">
            <span className="landing-kicker">Your career, always up to date.</span>
            <h1 id="landing-title">Tu próximo CV,<br />listo para <em>despegar.</em></h1>
            <p>
              Armá CVs precisos para cada vacante conversando con ChatGPT, Claude o Grok, y sumá tu página personal
              minimalista en tu propio dominio.
            </p>
            <div className="landing-actions">
              <a href="#instalacion" className="landing-button is-primary">Conectar mi asistente</a>
              <a href="#templates" className="landing-button">Ver templates</a>
              <a href="#demo" className="landing-text-link">Cómo funciona <span aria-hidden="true">↓</span></a>
            </div>
          </div>
          <div className="landing-intro-art">
            <img src={resumeIllustration} width="1200" height="600" alt="Un CV listo para presentar y tu página personal, creados desde tu espacio Retro Summer Memo." fetchPriority="high" />
          </div>
          <a href="#demo" className="landing-next">Bajá y probalo <span aria-hidden="true">↓</span></a>
        </section>

        <ChatShowcase />
        <LandingMemosShowcase />
        <PersonalSiteShowcase canOpenWorkspace={canOpenWorkspace} />
        <TemplateMarketplace canOpenWorkspace={canOpenWorkspace} />
        <LandingSetup />
        <LandingPricing canOpenWorkspace={canOpenWorkspace} />

        <section className="landing-top-cta" aria-labelledby="landing-top-title">
          <div className="landing-top-cta-copy">
            <span className="landing-kicker">Listo cuando quieras</span>
            <h2 id="landing-top-title">
              Empezá desde una charla y <em>despegá.</em>
            </h2>
            <p>Conectá tu asistente en dos minutos o volvé arriba para repasar el recorrido.</p>
          </div>
          <div className="landing-top-cta-actions">
            <a href={workspaceHref} className="landing-button is-primary">
              {canOpenWorkspace ? 'Abrir mi espacio' : 'Empezar gratis'}
            </a>
            <a href="#inicio" className="landing-button">
              Volver arriba <span aria-hidden="true">↑</span>
            </a>
          </div>
        </section>
      </main>

      <footer className="landing-foot landing-shell">
        <span>Retro Summer Memo</span>
        <span>Podés revocar el acceso de tus asistentes o pausar tu sitio cuando quieras.</span>
        <a href="#inicio" className="landing-text-link">Volver al tope ↑</a>
      </footer>
    </div>
  )
}
