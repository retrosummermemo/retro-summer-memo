import { useEffect, useState, type FormEvent } from 'react'
import type { AuthGateway, SocialProvider } from '../ports/auth'
import { WorkspaceBrand } from './components/brand/WorkspaceBrand'
import './signin.css'

const providerLabel: Record<SocialProvider, string> = { github: 'GitHub', google: 'Google' }

function signInError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : String(reason)
  if (/rate limit/i.test(message)) {
    return 'Se alcanzó el límite de correos de acceso. Usá otro método disponible o volvé a intentar más tarde.'
  }
  return message
}

function SignInForm({ auth, devMailbox, isLocal }: { auth: AuthGateway; devMailbox: string; isLocal: boolean }) {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [providers, setProviders] = useState({ email: true, social: [] as SocialProvider[] })

  useEffect(() => {
    let active = true
    auth.providers().then((available) => {
      if (active) setProviders(available)
    })
    return () => {
      active = false
    }
  }, [auth])

  async function sendLink(event: FormEvent) {
    event.preventDefault()
    const address = email.trim()
    if (!address) return
    setBusy(true)
    setError('')
    try {
      await auth.signInWithEmail(address)
      if (!isLocal) setSentTo(address)
    } catch (reason) {
      setError(signInError(reason))
    } finally {
      setBusy(false)
    }
  }

  async function withProvider(provider: SocialProvider) {
    setBusy(true)
    setError('')
    try {
      await auth.signInWithProvider(provider)
    } catch (reason) {
      setError(signInError(reason))
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <div className="login-sent" role="status">
        <span className="login-sent-icon" aria-hidden="true">
          <MailIcon />
        </span>
        <h2>Revisá tu correo</h2>
        <p>
          Te mandamos un enlace a <strong>{sentTo}</strong>. Abrilo desde este navegador para entrar directo.
        </p>
        {devMailbox ? (
          <p className="login-caption">
            En desarrollo los correos llegan a{' '}
            <a href={devMailbox} target="_blank" rel="noreferrer">
              Mailpit
            </a>
            .
          </p>
        ) : null}
        <button type="button" className="login-text-btn" onClick={() => setSentTo('')}>
          ← Usar otro email
        </button>
      </div>
    )
  }

  return (
    <div className="login-ways">
      {providers.social.length > 0 ? (
        <div className="login-socials">
          {providers.social.map((provider) => (
            <button
              key={provider}
              type="button"
              className="login-social-btn"
              disabled={busy}
              onClick={() => void withProvider(provider)}
            >
              {provider === 'google' ? <GoogleIcon /> : <GitHubIcon />}
              <span>{`Continuar con ${providerLabel[provider]}`}</span>
            </button>
          ))}
        </div>
      ) : null}

      {providers.email && providers.social.length > 0 ? (
        <div className="login-divider" role="separator">
          <span>o con tu email</span>
        </div>
      ) : null}

      {providers.email ? (
        <form className="login-form" onSubmit={(event) => void sendLink(event)}>
          <label className="login-field">
            <span className="login-field-label">Email</span>
            <input
              type="email"
              autoComplete="email"
              autoFocus
              required
              placeholder="vos@email.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button type="submit" className="login-submit" disabled={busy || !email.trim()}>
            <span>{busy ? (isLocal ? 'Entrando…' : 'Enviando…') : isLocal ? 'Entrar a mi espacio' : 'Continuar con email'}</span>
            <span aria-hidden="true">→</span>
          </button>
        </form>
      ) : null}

      {error ? (
        <p className="login-error" role="alert">
          {error}
        </p>
      ) : null}

      {isLocal ? (
        <p className="login-caption">Modo local · se guarda en este navegador.</p>
      ) : null}
    </div>
  )
}

/** Seamless, editorial sign-in view aligned with Retro Summer Memo's dusk palette. */
export function SignInCard({
  auth,
  devMailbox,
  lede,
  isConsent = false,
  isLocal = false,
}: {
  auth: AuthGateway
  devMailbox: string
  lede?: string
  isConsent?: boolean
  isLocal?: boolean
}) {
  return (
    <div className="login-screen workspace-theme">
      <aside className="login-atmosphere">
        <a href="/" className="login-brand" aria-label="Retro Summer Memo · Inicio">
          <WorkspaceBrand />
        </a>

        <div className="login-atmosphere-copy">
          <h2>
            Tu historia profesional, en un solo <em>lugar.</em>
          </h2>
        </div>
      </aside>

      <main className="login-main" aria-labelledby="login-heading">
        <header className="login-topbar">
          <a href="/" className="login-brand login-brand-mobile" aria-label="Retro Summer Memo · Inicio">
            <WorkspaceBrand />
          </a>
          <a href="/" className="login-back">
            <span aria-hidden="true">←</span> Volver
          </a>
        </header>

        <div className="login-content">
          <div className="login-heading">
            <h1 id="login-heading">{isConsent ? 'Autorizá tu asistente' : 'Iniciá sesión'}</h1>
            {lede ? <p>{lede}</p> : null}
          </div>

          <SignInForm auth={auth} devMailbox={devMailbox} isLocal={isLocal} />
        </div>

        <div aria-hidden="true" />
      </main>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12S6.6 21.7 12 21.7c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.2H12Z" />
      <path fill="#34A853" d="M3.4 7.3 6.6 9.6C7.4 7.7 9.5 6 12 6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.3 12 2.3c-3.7 0-7 2.1-8.6 5Z" />
      <path fill="#FBBC05" d="M12 21.7c2.6 0 4.8-.9 6.4-2.4l-3-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.6 3.2 4.9 5.5 8.8 5.5Z" />
      <path fill="#4285F4" d="M21.6 14.4c0-.5-.1-.9-.1-1.2H12v3.9h5.5c-.3 1.4-1.1 2.4-2.1 3l3 2.4c1.8-1.6 3.2-4.1 3.2-8.1Z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  )
}
