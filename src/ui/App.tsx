import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isOpen } from '../domain/applicationFilters'
import type { ResumeDocument } from '../domain/model'
import { onboardingCompletion, workspaceSectionAccess } from '../domain/onboardingImport'
import { readerLink } from '../domain/readerRoute'
import type { DocumentStore } from '../ports/documentStore'
import type { InboxStore } from '../ports/inbox'
import type { OAuthConsent } from '../ports/auth'
import { SignOutButton, type ReaderAccount } from './SignOut'
import { useDocumentReader } from './useDocumentReader'
import { useReaderRoute } from './useReaderRoute'
import { ConnectAssistant } from './components/assistant/ConnectAssistant'
import { AutoUpdateSkillToast, CompanionNotification } from './components/assistant/MasterCompanion'
import { prompts } from './components/assistant/prompts'
import { useConnectedApps } from './components/assistant/useConnectedApps'
import { WorkspaceBrand } from './components/brand/WorkspaceBrand'
import { MemoOnboarding } from './components/onboarding/MemoOnboarding'
import { AssistantRequest, ReaderLink, type AssistantContext } from './components/reader/ReaderShared'
import { ApplicationsReader } from './components/reader/ApplicationsReader'
import { CvReader } from './components/reader/CvReader'
import { HomeReader } from './components/reader/HomeReader'
import { IntegrationsReader } from './components/reader/IntegrationsReader'
import { MemoReader } from './components/reader/MemoReader'
import { AchievementsReader } from './components/reader/AchievementsReader'
import { CareerReader } from './components/reader/CareerReader'
import { SettingsReader } from './components/reader/SettingsReader'
import { SiteReader } from './components/reader/SiteReader'
import { UpdatesReader } from './components/reader/UpdatesReader'
import { WorkspaceIcon } from './components/reader/WorkspaceIcon'
import { workspaceSections } from './components/reader/workspaceSections'
import { MasterOnboarding } from './components/reader/MasterOnboarding'
import './reader.css'

export type AssistantAccess = { mcpUrl: string; access: OAuthConsent }

type AppProps = {
  initialDocument: ResumeDocument
  store: DocumentStore
  /** What the user drops in the onboarding for their assistant to read. */
  inbox?: InboxStore
  account?: ReaderAccount
  notice?: string
  assistant?: AssistantAccess
  startedFromLogin?: boolean
}

export default function App({ initialDocument, store, inbox, account, notice, assistant, startedFromLogin = false }: AppProps) {
  const { doc, connection, error, updatedAt, retry, reviewExperience, updateDocument } = useDocumentReader(store, initialDocument)
  const { route, navigate } = useReaderRoute()
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(Boolean(notice))
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('rsm-sidebar-collapsed') === '1'
    } catch {
      return false
    }
  })
  const scrollRef = useRef<HTMLDivElement>(null)
  const connections = useConnectedApps(assistant?.access)
  const authorized = (connections.apps?.length ?? 0) > 0
  const verified = authorized && typeof doc.profile.extra?.assistantVerifiedAt === 'string'
  const access: AssistantContext = { available: Boolean(assistant), authorized, onConnect: () => setAssistantOpen(true) }
  const onboardingStatus = onboardingCompletion(doc)
  const sectionAccess = workspaceSectionAccess(doc)
  const currentSectionAccess = sectionAccess[route.view]
  const statusById = new Map(doc.applicationStatuses.map((status) => [status.id, status]))
  const openApplicationsCount = doc.applications.filter((application) => isOpen(application, statusById)).length
  const sectionLabel =
    route.view === 'onboarding'
      ? 'Onboarding'
      : route.view === 'memo'
        ? 'Memo'
        : route.view === 'applications'
        ? 'Postulaciones'
        : route.view === 'achievements' || route.view === 'profile'
          ? 'Mi Perfil'
          : workspaceSections.find(({ view }) => view === route.view)?.label
  const connectionLabel = error ? 'No se pudo actualizar' : connection === 'live' ? 'En vivo' : connection === 'offline' ? 'Reconectando' : 'Conectando'
  const assistantLabel = verified ? 'Asistente conectado' : authorized ? 'Verificar conexión' : connections.apps === null ? 'Conexión MCP' : 'Conectar asistente'
  const location = readerLink(route)

  // After signing in from the login screen, send users without a finished base straight into interactive onboarding.
  const routedOnMount = useRef(false)
  useEffect(() => {
    if (routedOnMount.current) return
    routedOnMount.current = true
    if (startedFromLogin) {
      const target = onboardingCompletion(initialDocument).finished ? { view: 'home' as const } : { view: 'onboarding' as const }
      navigate(target, true)
    }
  }, [startedFromLogin, initialDocument, navigate])

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [location])

  const isDetailView = (route.view === 'cvs' && Boolean(route.cvId)) || (route.view === 'applications' && Boolean(route.applicationId))

  if (route.view === 'onboarding') {
    return (
      <div className="onboard-shell workspace-theme">
        <MemoOnboarding
          document={doc}
          inbox={inbox}
          mcpUrl={assistant?.mcpUrl}
          apps={assistant ? connections.apps : []}
          verified={verified}
          refreshApps={connections.refresh}
          onManageConnections={assistant ? () => setAssistantOpen(true) : undefined}
          onUpdateDocument={updateDocument}
          onOpenMemo={() => navigate({ view: 'memo' })}
        />
        {assistant && assistantOpen ? (
          <ConnectAssistant
            mcpUrl={assistant.mcpUrl}
            apps={connections.apps}
            onDisconnect={connections.disconnect}
            onClose={() => {
              setAssistantOpen(false)
              void connections.refresh()
            }}
          />
        ) : null}
      </div>
    )
  }

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('rsm-sidebar-collapsed', next ? '1' : '0')
      } catch {
        // Ignore storage restrictions
      }
      return next
    })
  }

  return <div className={`reader-app workspace-theme${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
    <button type="button" className="reader-skip" onClick={() => document.getElementById('reader-content')?.focus()}>Ir al contenido</button>
    <aside className="reader-sidebar">
      <div className="reader-sidebar-head">
        <a href="/" className="reader-brand" aria-label="Retro Summer Memo · Inicio" title="Retro Summer Memo"><WorkspaceBrand /></a>
        <button
          type="button"
          className="reader-sidebar-toggle"
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
          title={sidebarCollapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
          onClick={toggleSidebar}
        >
          <WorkspaceIcon name="sidebar" size={16} />
        </button>
      </div>
      <nav aria-label="Secciones principales">
        <ReaderLink
          to={{ view: 'onboarding' }}
          navigate={navigate}
          current={false}
          className="reader-nav-onboarding"
          title={onboardingStatus.finished ? 'Onboarding (Listo)' : `Onboarding (${onboardingStatus.completedCount}/3)`}
        >
          <WorkspaceIcon name="sparkle" />
          <span>Onboarding</span>
          <small className={`reader-nav-badge${onboardingStatus.finished ? ' is-done' : ''}`}>
            {onboardingStatus.finished ? '✓' : `${onboardingStatus.completedCount}/3`}
          </small>
        </ReaderLink>
        {workspaceSections.map(({ view, label }) => {
          const isCurrent =
            route.view === view ||
            (view === 'career' && (route.view === 'achievements' || route.view === 'profile'))
          const itemAccess = sectionAccess[view]
          if (!itemAccess.enabled) {
            return (
              <button
                key={view}
                type="button"
                disabled
                className="reader-nav-disabled"
                aria-disabled="true"
                title={itemAccess.reason ?? 'Completá el onboarding para desbloquear esta sección'}
              >
                <WorkspaceIcon name={view} />
                <span>{label}</span>
                <span className="reader-nav-lock" aria-hidden="true">
                  <WorkspaceIcon name="lock" size={13} />
                </span>
              </button>
            )
          }
          return (
            <ReaderLink key={view} to={{ view }} navigate={navigate} current={isCurrent} title={label}>
              <WorkspaceIcon name={view} />
              <span>{label}</span>
              {view === 'applications' && openApplicationsCount > 0 ? (
                <small className="reader-nav-badge">{openApplicationsCount}</small>
              ) : null}
              {view === 'updates' && onboardingStatus.pendingCount > 0 ? (
                <small className="reader-nav-badge">+{onboardingStatus.pendingCount}</small>
              ) : null}
              {view === 'site' && doc.personalSite.published && doc.personalSite.customDomain ? (
                <small className="reader-nav-badge is-done">Live</small>
              ) : null}
            </ReaderLink>
          )
        })}
      </nav>
      {assistant ? (
        <div className="reader-sidebar-footer">
          <button type="button" className="reader-connection" onClick={access.onConnect} title={assistantLabel}>
            <span className="reader-connection-icon"><WorkspaceIcon name="plug" /></span>
            <span className="reader-connection-text"><strong>{assistantLabel}</strong><small>ChatGPT o Claude</small></span>
            {verified ? <span className="reader-dot is-live" /> : <WorkspaceIcon name="chevron" size={14} />}
          </button>
        </div>
      ) : null}
    </aside>
    <div className="reader-main">
      <header className="reader-header">
        <div className="reader-breadcrumb">Espacio personal<WorkspaceIcon name="chevron" size={13} /><span>{sectionLabel}</span></div>
        <div className="reader-account">
          {account && connection !== 'local' ? <div className="reader-sync" role="status" title={'Última actualización ' + updatedAt.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}><span className={connection === 'live' && !error ? 'reader-dot is-live' : 'reader-dot'} />{connectionLabel}</div> : null}
          <CompanionNotification document={doc} navigate={navigate} onReview={reviewExperience} />
          {assistant ? <button type="button" className="reader-mobile-connect" onClick={access.onConnect} aria-label={assistantLabel}><WorkspaceIcon name="plug" /></button> : null}
          <a className="reader-home-link" href="/">Inicio</a>
          {account ? <SignOutButton account={account} className="reader-button reader-signout" /> : null}
        </div>
      </header>
      <div className="reader-scroll" ref={scrollRef}>
        {error || connection === 'offline' ? <div className="reader-banner" role={error ? 'alert' : 'status'}><span>{error ? `${error} Seguís viendo la última información disponible.` : 'Reconectando para actualizar tus datos.'}</span><button type="button" className="reader-button" onClick={retry}>Reintentar</button></div> : null}
        {notice && noticeOpen ? <div className="reader-banner"><span>{notice}</span><button type="button" aria-label="Cerrar aviso" onClick={() => setNoticeOpen(false)}>×</button></div> : null}
        {assistant && connections.apps !== null && !verified ? <section className="reader-onboarding">
          <div className="reader-connection-icon"><WorkspaceIcon name="plug" /></div>
          <div><h2>{authorized ? 'Verificá el conector desde el chat' : 'Conectá ChatGPT o Claude'}</h2><p>{authorized ? 'Probá el acceso a tu perfil con un pedido desde tu asistente.' : 'Autorizá Retro Summer Memo para cargar tu perfil y generar CVs desde tu asistente.'}</p></div>
          {authorized ? <AssistantRequest label="Verificar conexión" assistant={access} prompt={prompts.verifyConnection} /> : <button type="button" className="reader-button" onClick={access.onConnect}>Conectar asistente</button>}
        </section> : null}
        {!isDetailView && route.view !== 'site' && route.view !== 'settings' ? <MasterOnboarding document={doc} navigate={navigate} /> : null}
        {!currentSectionAccess.enabled ? (
          <main className="reader-page" id="reader-content" tabIndex={-1}>
            <section className="reader-empty">
              <span><WorkspaceIcon name="lock" size={23} /></span>
              <h2>{sectionLabel} está bloqueada</h2>
              <p>{currentSectionAccess.reason || 'Completá el onboarding para cargar tu información y desbloquear esta sección.'}</p>
              <ReaderLink to={{ view: 'onboarding' }} navigate={navigate} className="reader-button is-primary">
                <WorkspaceIcon name="sparkle" size={15} />
                Ir al onboarding
              </ReaderLink>
            </section>
          </main>
        ) : route.view === 'home' ? <HomeReader document={doc} assistant={access} verified={verified} navigate={navigate} onReview={reviewExperience} /> :
          route.view === 'settings' ? <SettingsReader document={doc} assistant={access} onUpdateDocument={updateDocument} /> :
          route.view === 'integrations' ? <IntegrationsReader document={doc} assistant={access} verified={verified} navigate={navigate} onUpdateDocument={updateDocument} /> :
          route.view === 'site' ? <SiteReader document={doc} assistant={access} onUpdateDocument={updateDocument} /> :
          route.view === 'achievements' ? <AchievementsReader document={doc} assistant={access} onReview={reviewExperience} /> :
          route.view === 'career' || route.view === 'profile' ? <CareerReader document={doc} navigate={navigate} assistant={access} onReview={reviewExperience} onUpdateDocument={updateDocument} /> :
          route.view === 'updates' ? <UpdatesReader document={doc} navigate={navigate} onReview={reviewExperience} onUpdateDocument={updateDocument} /> :
          route.view === 'memo' ? <MemoReader document={doc} navigate={navigate} assistant={access} onUpdateDocument={updateDocument} /> :
          route.view === 'cvs' ? <CvReader document={doc} cvId={route.cvId} versionId={route.versionId} navigate={navigate} assistant={access} onUpdateDocument={updateDocument} /> :
          <ApplicationsReader document={doc} applicationId={route.applicationId} navigate={navigate} assistant={access} onUpdateDocument={updateDocument} />}
      </div>
    </div>
    <AutoUpdateSkillToast document={doc} navigate={navigate} onReview={reviewExperience} />
    {assistant && assistantOpen ? <ConnectAssistant mcpUrl={assistant.mcpUrl} apps={connections.apps} onDisconnect={connections.disconnect} onClose={() => { setAssistantOpen(false); void connections.refresh() }} /> : null}
  </div>
}
