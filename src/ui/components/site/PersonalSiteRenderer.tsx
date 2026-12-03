import { useState } from 'react'
import type { PersonalSiteWork, PublicSitePayload } from '../../../domain/personalSite'
import './personalSite.css'

type SitePageTab = 'home' | 'about' | 'projects'

const currentYear = new Date().getFullYear()

function safeSiteHref(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return undefined
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value)) return value
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const parsed = new URL(candidate)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined
  } catch {
    return undefined
  }
}

function safeImageSrc(raw?: string): string | undefined {
  const value = raw?.trim() ?? ''
  if (!value) return undefined
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(value)) return value
  if (value.startsWith('/')) return value
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined
  } catch {
    return undefined
  }
}

function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '·'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function displayHost(raw: string): string {
  const href = safeSiteHref(raw)
  if (!href) return ''
  if (href.startsWith('mailto:')) return href.slice(7)
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return raw
  }
}

function SocialGlyph({ label, url }: { label: string; url: string }) {
  const key = `${label} ${url}`.toLocaleLowerCase()
  if (key.includes('github')) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-1.05-.01-1.9-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z" />
      </svg>
    )
  }
  if (key.includes('instagram')) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
      </svg>
    )
  }
  if (key.includes('linkedin')) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
      </svg>
    )
  }
  if (key.includes('twitter') || key.includes('x.com') || label.trim().toLocaleLowerCase() === 'x') {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    )
  }
  if (key.includes('mailto:') || key.includes('mail')) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m4 7 8 6 8-6" />
      </svg>
    )
  }
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  )
}

type PersonalSiteRendererProps = {
  payload: PublicSitePayload
  /** Compact mode when rendered inside a preview frame rather than the full browser viewport. */
  embedded?: boolean
  initialTab?: SitePageTab
}

export function PersonalSiteRenderer({ payload, embedded = false, initialTab = 'home' }: PersonalSiteRendererProps) {
  const [page, setPage] = useState<SitePageTab>(initialTab)
  const [selectedWork, setSelectedWork] = useState<PersonalSiteWork | null>(null)
  const { templateId } = payload
  const ctaHref = safeSiteHref(payload.ctaUrl)
  const avatarSrc = safeImageSrc(payload.avatarUrl)
  const photos = (payload.photos ?? []).map(safeImageSrc).filter((src): src is string => Boolean(src))
  const displayName = payload.displayName.trim() || 'Tu nombre'
  const mailLink = payload.links.find((item) => item.url.trim().toLocaleLowerCase().startsWith('mailto:'))
  const socialLinks = payload.links.filter((item) => item !== mailLink)

  return (
    <div className={`pspot${embedded ? ' is-embedded' : ''}`} data-template={templateId}>
      <div className="pspot-canvas">
        <header className="pspot-header">
          <div className="pspot-header-left">
            {page !== 'home' ? (
              <button type="button" className="pspot-mini-avatar" onClick={() => setPage('home')} aria-label="Volver al inicio">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={displayName} width="36" height="36" />
                ) : (
                  <span>{initialsFrom(displayName)}</span>
                )}
              </button>
            ) : null}
          </div>

          <nav className="pspot-pill-nav" aria-label="Navegación del sitio personal">
            <button type="button" className={page === 'home' ? 'is-active' : undefined} onClick={() => setPage('home')}>
              Inicio
            </button>
            <button type="button" className={page === 'about' ? 'is-active' : undefined} onClick={() => setPage('about')}>
              Sobre mí
            </button>
            <button type="button" className={page === 'projects' ? 'is-active' : undefined} onClick={() => setPage('projects')}>
              Proyectos
            </button>
          </nav>

          <div className="pspot-header-right">
            {payload.location ? <span className="pspot-location-chip">{payload.location}</span> : null}
          </div>
        </header>

        {page === 'home' ? (
          <main className="pspot-main">
            <section className="pspot-hero">
              {avatarSrc ? (
                <img className="pspot-avatar" src={avatarSrc} alt={displayName} width="64" height="64" />
              ) : (
                <div className="pspot-avatar is-monogram" aria-hidden="true">
                  {initialsFrom(displayName)}
                </div>
              )}

              <h1 className="pspot-headline">{payload.tagline || displayName}</h1>

              {payload.bio ? <p className="pspot-lead">{payload.bio}</p> : null}

              {payload.links.length > 0 ? (
                <div className="pspot-socials" aria-label="Redes y contacto">
                  {payload.links.map((link) => {
                    const href = safeSiteHref(link.url)
                    if (!href) return null
                    const external = !href.startsWith('mailto:')
                    return (
                      <a
                        key={link.id}
                        href={href}
                        className="pspot-social-icon"
                        aria-label={link.label}
                        title={link.label}
                        target={external ? '_blank' : undefined}
                        rel={external ? 'noopener noreferrer' : undefined}
                      >
                        <SocialGlyph label={link.label} url={link.url} />
                      </a>
                    )
                  })}
                </div>
              ) : null}
            </section>

            {photos.length > 0 ? (
              <section className="pspot-photos" aria-label="Galería personal">
                {photos.slice(0, 5).map((src, index) => (
                  <figure key={`${src}-${index}`} className={`pspot-photo is-tilt-${index % 5}`}>
                    <img src={src} alt="" loading="lazy" />
                  </figure>
                ))}
              </section>
            ) : null}

            <section className="pspot-columns">
              <div className="pspot-feed">
                {payload.works.map((work) => {
                  const href = safeSiteHref(work.url)
                  return (
                    <article key={work.id} className="pspot-article">
                      {work.year ? <time className="pspot-article-date">{work.year}</time> : null}
                      <h2>{work.title || 'Proyecto'}</h2>
                      {work.summary ? <p>{work.summary}</p> : null}
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer" className="pspot-article-cta">
                          {work.category?.toLocaleLowerCase() === 'nota' ? 'Leer nota' : 'Ver proyecto'}
                          <span aria-hidden="true">›</span>
                        </a>
                      ) : null}
                    </article>
                  )
                })}
              </div>

              <aside className="pspot-sidebar">
                {payload.now || (ctaHref && payload.ctaLabel) ? (
                  <div className="pspot-card">
                    <h2 className="pspot-card-title">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="14" rx="2.5" />
                        <path d="m4 7 8 6 8-6" />
                      </svg>
                      <span>Ahora & contacto</span>
                    </h2>
                    <p className="pspot-card-copy">
                      {payload.now || 'Siempre abierto a conversar sobre producto, diseño o proyectos nuevos.'}
                    </p>
                    {ctaHref && payload.ctaLabel ? (
                      <a
                        className="pspot-card-button"
                        href={ctaHref}
                        target={ctaHref.startsWith('mailto:') ? undefined : '_blank'}
                        rel={ctaHref.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                      >
                        {payload.ctaLabel}
                      </a>
                    ) : null}
                  </div>
                ) : null}

                {payload.careerHighlights.length > 0 ? (
                  <div className="pspot-card">
                    <h2 className="pspot-card-title">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                        <rect x="3" y="7" width="18" height="13" rx="2" />
                        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                      <span>Trabajo</span>
                    </h2>
                    <ol className="pspot-work-list">
                      {payload.careerHighlights.map((item, index) => {
                        const dates = [item.start, item.end].filter(Boolean).join(' — ')
                        return (
                          <li key={`${item.company}-${item.title}-${index}`} className="pspot-work-row">
                            <span className="pspot-work-badge" aria-hidden="true">
                              {initialsFrom(item.company)}
                            </span>
                            <div className="pspot-work-info">
                              <strong>{item.company}</strong>
                              <span>{item.title}</span>
                            </div>
                            {dates ? <span className="pspot-work-dates">{dates}</span> : null}
                          </li>
                        )
                      })}
                    </ol>
                    <button type="button" className="pspot-card-secondary" onClick={() => setPage('about')}>
                      Conocé mi historia →
                    </button>
                  </div>
                ) : null}
              </aside>
            </section>
          </main>
        ) : null}

        {page === 'about' ? (
          <main className="pspot-main pspot-about">
            <div className="pspot-about-copy">
              <h1 className="pspot-headline">
                {payload.chapters[0]?.title || `Soy ${displayName}.`}
              </h1>
              <div className="pspot-about-prose">
                {payload.chapters.length > 0 ? (
                  payload.chapters.map((chapter, index) => (
                    <div key={chapter.id} className="pspot-about-block">
                      {index > 0 && chapter.title ? <h2>{chapter.title}</h2> : null}
                      {chapter.body.split(/\n\n+/).map((paragraph, pIndex) => (
                        <p key={pIndex}>{paragraph}</p>
                      ))}
                    </div>
                  ))
                ) : (
                  <>
                    {payload.bio ? <p>{payload.bio}</p> : null}
                    {payload.now ? <p>{payload.now}</p> : null}
                  </>
                )}
              </div>
            </div>

            <aside className="pspot-about-aside">
              <div className="pspot-about-portrait">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={displayName} />
                ) : (
                  <div className="pspot-portrait-placeholder">{initialsFrom(displayName)}</div>
                )}
              </div>

              <ul className="pspot-about-links">
                {socialLinks.map((link) => {
                  const href = safeSiteHref(link.url)
                  if (!href) return null
                  return (
                    <li key={link.id}>
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        <SocialGlyph label={link.label} url={link.url} />
                        <span>Seguir en {link.label}</span>
                      </a>
                    </li>
                  )
                })}
                {mailLink && safeSiteHref(mailLink.url) ? (
                  <li className="is-separated">
                    <a href={safeSiteHref(mailLink.url)}>
                      <SocialGlyph label={mailLink.label} url={mailLink.url} />
                      <span>{displayHost(mailLink.url)}</span>
                    </a>
                  </li>
                ) : null}
              </ul>
            </aside>
          </main>
        ) : null}

        {page === 'projects' ? (
          <main className="pspot-main pspot-projects">
            <header className="pspot-projects-head">
              <h1 className="pspot-headline">Cosas que construí y escribí en estos años.</h1>
              <p className="pspot-lead">
                Una selección corta de proyectos, ensayos y experimentos. Actualizados directo desde tus charlas con IA.
              </p>
            </header>

            <ul className="pspot-projects-grid">
              {payload.works.map((work) => {
                const href = safeSiteHref(work.url)
                const host = displayHost(work.url)
                const coverSrc = safeImageSrc(work.imageUrl)
                return (
                  <li key={work.id} className="pspot-project-card is-interactive">
                    <button
                      type="button"
                      className="pspot-project-hit"
                      onClick={() => setSelectedWork(work)}
                      aria-label={`Ver detalle de ${work.title || 'Proyecto'}`}
                    >
                      {coverSrc ? (
                        <div className="pspot-project-cover">
                          <img src={coverSrc} alt={work.title || 'Proyecto'} loading="lazy" />
                        </div>
                      ) : (
                        <span className="pspot-project-badge" aria-hidden="true">
                          {initialsFrom(work.title || 'P')}
                        </span>
                      )}
                      <div className="pspot-project-meta">
                        {work.category ? <span className="pspot-project-cat">{work.category}</span> : null}
                        {work.year ? <span className="pspot-project-year">{work.year}</span> : null}
                      </div>
                      <h2>{work.title || 'Proyecto'}</h2>
                      {work.summary ? <p>{work.summary}</p> : null}
                    </button>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="pspot-project-link">
                        <span>{host || 'Abrir enlace'}</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    ) : null}
                  </li>
                )
              })}
            </ul>

            {selectedWork ? (
              <div
                className="pspot-project-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label={selectedWork.title || 'Detalle del proyecto'}
                onClick={() => setSelectedWork(null)}
              >
                <div className="pspot-project-modal" onClick={(event) => event.stopPropagation()}>
                  <header className="pspot-project-modal-head">
                    <div>
                      <small>
                        {[selectedWork.category, selectedWork.role, selectedWork.year].filter(Boolean).join(' · ') || 'Proyecto'}
                      </small>
                      <h2>{selectedWork.title || 'Proyecto'}</h2>
                    </div>
                    <button type="button" className="pspot-project-modal-close" aria-label="Cerrar" onClick={() => setSelectedWork(null)}>
                      ×
                    </button>
                  </header>
                  {safeImageSrc(selectedWork.imageUrl) ? (
                    <img
                      className="pspot-project-modal-img"
                      src={safeImageSrc(selectedWork.imageUrl)}
                      alt={selectedWork.title || 'Proyecto'}
                    />
                  ) : null}
                  {selectedWork.summary ? <p className="pspot-project-modal-summary">{selectedWork.summary}</p> : null}
                  {safeSiteHref(selectedWork.url) ? (
                    <a
                      href={safeSiteHref(selectedWork.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pspot-card-button"
                    >
                      Visitar {displayHost(selectedWork.url) || 'proyecto'} ↗
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </main>
        ) : null}

        <footer className="pspot-footer">
          <div className="pspot-footer-nav">
            <button type="button" onClick={() => setPage('home')}>Inicio</button>
            <button type="button" onClick={() => setPage('about')}>Sobre mí</button>
            <button type="button" onClick={() => setPage('projects')}>Proyectos</button>
          </div>
          <p>{payload.colophon || `© ${currentYear} ${displayName}`}</p>
        </footer>
      </div>
    </div>
  )
}
