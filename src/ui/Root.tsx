import { useEffect, useState, type ReactNode } from 'react'
import { readStoredDocument } from '../adapters/local'
import { openDocument, type OpenedDocument } from '../app/openDocument'
import { detectPublicSiteHost } from '../domain/personalSite'
import { hasReaderRoute, isLoginRoute, readerLink } from '../domain/readerRoute'
import { createBackend, type Backend } from '../backend'
import type { Session } from '../ports/auth'
import type { DocumentStore } from '../ports/documentStore'
import type { InboxStore } from '../ports/inbox'
import App, { type AssistantAccess } from './App'
import { LogoMark } from './components/brand/Brand'
import { Landing } from './components/landing/Landing'
import { PublicSiteView } from './components/site/PublicSiteView'
import { ConsentScreen } from './Consent'
import { consentRequestId } from './consentRoute'
import { SignInCard } from './SignIn'
import { SignOutButton, type ReaderAccount } from './SignOut'

export function Root() {
  const [backend] = useState(createBackend)
  const [publicSiteHost] = useState(() => {
    const extraHosts = String(import.meta.env.VITE_APP_HOSTS ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    return detectPublicSiteHost(window.location.hostname, window.location.search, extraHosts)
  })
  const [initialRoute] = useState(() => {
    const login = isLoginRoute(window.location.pathname, window.location.search)
    const workspace = hasReaderRoute(window.location.search) || login
    return { login, workspace }
  })
  if (publicSiteHost) {
    return <PublicSiteView key={publicSiteHost} host={publicSiteHost} store={backend.publicSites} />
  }
  return <AuthGate backend={backend} workspace={initialRoute.workspace} login={initialRoute.login} />
}

function AuthGate({ backend, workspace, login }: { backend: Backend; workspace: boolean; login: boolean }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  /** Opened by an OAuth client (Claude / ChatGPT via the MCP) asking for access: show the consent step. */
  const [consentId] = useState(() => (backend.kind === 'supabase' ? consentRequestId() : ''))

  useEffect(() => {
    let active = true
    backend.auth.current().then((current) => {
      if (active) setSession(current)
    })
    const unsubscribe = backend.auth.onChange((next) => setSession(next))
    return () => {
      active = false
      unsubscribe()
    }
  }, [backend])

  // If the user landed on /login or ?view=login and is now signed in, move them into the app cleanly.
  useEffect(() => {
    if (session && login && !consentId) {
      window.history.replaceState(null, '', readerLink({ view: 'onboarding' }))
    }
  }, [session, login, consentId])

  if (session === undefined) return <Splash text="Cargando…" />
  if (!consentId && !workspace) return <Landing canOpenWorkspace={Boolean(session)} />
  if (!session) {
    return (
      <SignInCard
        auth={backend.auth}
        devMailbox={backend.kind === 'supabase' ? backend.devMailbox : ''}
        isConsent={Boolean(consentId)}
        isLocal={backend.kind === 'local'}
        lede={
          consentId
            ? 'Iniciá sesión para conectar tu asistente.'
            : 'Sin contraseñas.'
        }
      />
    )
  }
  if (consentId && backend.kind === 'supabase') {
    return <ConsentScreen consent={backend.consent} authorizationId={consentId} email={session.email} />
  }
  return <SignedIn key={session.userId} backend={backend} session={session} startedFromLogin={login} />
}

function SignedIn({ backend, session, startedFromLogin }: { backend: Backend; session: Session; startedFromLogin: boolean }) {
  const [store] = useState(() => (backend.kind === 'supabase' ? backend.storeFor(session) : backend.store))
  const [inbox] = useState(() => (backend.kind === 'supabase' ? backend.inboxFor(session) : backend.inbox))

  async function signOut() {
    await backend.auth.signOut()
    window.location.replace('/')
  }

  const assistant: AssistantAccess | undefined =
    backend.kind === 'supabase' ? { mcpUrl: backend.mcpUrl, access: backend.consent } : undefined

  return (
    <DocumentGate
      store={store}
      inbox={inbox}
      importFromBrowser={backend.kind === 'supabase'}
      account={{ email: session.email, onSignOut: signOut }}
      assistant={assistant}
      startedFromLogin={startedFromLogin}
    />
  )
}

type GateState = { status: 'loading' } | { status: 'ready'; opened: OpenedDocument } | { status: 'error'; message: string }

function DocumentGate({
  store,
  inbox,
  importFromBrowser = false,
  account,
  assistant,
  startedFromLogin = false,
}: {
  store: DocumentStore
  inbox?: InboxStore
  importFromBrowser?: boolean
  account?: ReaderAccount
  assistant?: AssistantAccess
  startedFromLogin?: boolean
}) {
  const [state, setState] = useState<GateState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    openDocument(store, importFromBrowser ? () => readStoredDocument() : undefined).then(
      (opened) => {
        if (active) setState({ status: 'ready', opened })
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      },
    )
    return () => {
      active = false
    }
  }, [store, importFromBrowser, attempt])

  if (state.status === 'loading') return <Splash text="Abriendo tus datos…" />
  if (state.status === 'error') {
    return (
      <Splash text={`No se pudieron abrir tus datos (${store.label}): ${state.message}`}>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setState({ status: 'loading' })
            setAttempt((count) => count + 1)
          }}
        >
          Reintentar
        </button>
        <a href="/" className="button signin-home">Volver al inicio</a>
        {account ? <SignOutButton account={account} className="button" /> : null}
      </Splash>
    )
  }
  const notice =
    state.opened.created === 'imported' ? 'Importamos a tu cuenta los datos que tenías en este navegador.' : undefined
  return (
    <App
      initialDocument={state.opened.document}
      store={store}
      inbox={inbox}
      account={account}
      notice={notice}
      assistant={assistant}
      startedFromLogin={startedFromLogin}
    />
  )
}

function Splash({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="signin workspace-theme">
      <div className="signin-card">
        <LogoMark size={28} />
        <p>{text}</p>
        {children ? <div className="signin-actions">{children}</div> : null}
      </div>
    </div>
  )
}
