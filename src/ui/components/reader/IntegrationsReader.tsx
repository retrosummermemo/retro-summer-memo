import { useMemo, useState } from 'react'
import { fold } from '../../../domain/applicationFilters'
import { updateProfileInfo } from '../../../domain/content'
import {
  SOURCE_META,
  actionLabel,
  appendCollaborationEvents,
  buildCollaborationHistory,
  categoryLabel,
  collaborationStats,
  statusLabel,
  type CollaborationEvent,
  type CollaborationTarget,
  type IntegrationSourceId,
} from '../../../domain/integrations'
import type { ResumeDocument } from '../../../domain/model'
import { calendarDaysAgo, formatDateTime, formatDay } from '../../format'
import { ReaderDialog, type AssistantContext, type Navigate } from './ReaderShared'

type Props = {
  document: ResumeDocument
  assistant: AssistantContext
  verified: boolean
  navigate: Navigate
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}

type CategoryTab = 'all' | 'career' | 'emails' | 'applications'

type ConnectorItem = {
  id: IntegrationSourceId
  name: string
  provider: string
  shortTracks: string
  description: string
  connected: boolean
  href?: string
  actionLabel: string
  busy?: boolean
  onAction: () => void
}

function IntegrationLogo({ id, size = 16 }: { id: IntegrationSourceId; size?: number }) {
  if (id === 'chatgpt') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M12 3a4.5 4.5 0 0 1 4.1 2.65A4.5 4.5 0 0 1 19.5 13a4.5 4.5 0 0 1-2.6 6.2A4.5 4.5 0 0 1 8.4 20 4.5 4.5 0 0 1 4.5 13a4.5 4.5 0 0 1 2.9-6.6A4.5 4.5 0 0 1 12 3Z" />
        <circle cx="12" cy="12" r="2.2" />
      </svg>
    )
  }
  if (id === 'claude') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
      </svg>
    )
  }
  if (id === 'grok') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M7.5 16.5 17 7" />
      </svg>
    )
  }
  if (id === 'gmail') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m4 7 8 6 8-6" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  )
}

function matchesCategory(event: CollaborationEvent, tab: CategoryTab): boolean {
  if (tab === 'all') return true
  if (tab === 'career') return event.category === 'career_update'
  if (tab === 'emails') return event.category === 'email_tracking'
  return event.category === 'application' || event.category === 'calendar_sync' || event.category === 'cv_instance'
}

function dayGroupLabel(iso: string, now: Date): string {
  const days = calendarDaysAgo(iso, now)
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Ayer'
  return formatDay(iso) || 'Actividad'
}

export function IntegrationsReader({ document: doc, assistant, verified, navigate, onUpdateDocument }: Props) {
  const [savingKey, setSavingKey] = useState('')
  const [notice, setNotice] = useState('')
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all')
  const [sourceFilter, setSourceFilter] = useState<IntegrationSourceId | 'all'>('all')
  const [query, setQuery] = useState('')
  const [connectionsOpen, setConnectionsOpen] = useState(false)
  const [connectionQuery, setConnectionQuery] = useState('')
  const [now] = useState(() => new Date())

  const gmailSync = doc.profile.extra?.googleConnected === true && doc.profile.extra?.googleGmailSync !== false
  const calendarSync = doc.profile.extra?.googleConnected === true && doc.profile.extra?.googleCalendarSync !== false
  const aiConnected = assistant.authorized && verified

  const history = useMemo(() => buildCollaborationHistory(doc), [doc])
  const stats = useMemo(() => collaborationStats(history, now), [history, now])

  const filteredEvents = useMemo(() => {
    const terms = fold(query).split(/\s+/).filter(Boolean)
    return history.filter((event) => {
      if (!matchesCategory(event, categoryTab)) return false
      if (sourceFilter !== 'all' && event.source !== sourceFilter) return false
      if (terms.length === 0) return true
      const haystack = fold(
        [
          event.title,
          event.summary,
          event.sourceContext,
          SOURCE_META[event.source].name,
          categoryLabel(event.category),
          actionLabel(event.action),
          ...(event.meta ?? []),
        ].join(' '),
      )
      return terms.every((term) => haystack.includes(term))
    })
  }, [history, categoryTab, sourceFilter, query])

  const groupedEvents = useMemo(() => {
    const groups: { key: string; label: string; items: CollaborationEvent[] }[] = []
    const indexByKey = new Map<string, number>()
    for (const event of filteredEvents) {
      const label = dayGroupLabel(event.at, now)
      const existingIndex = indexByKey.get(label)
      if (existingIndex === undefined) {
        indexByKey.set(label, groups.length)
        groups.push({ key: label, label, items: [event] })
      } else {
        groups[existingIndex].items.push(event)
      }
    }
    return groups
  }, [filteredEvents, now])

  function openTarget(target: CollaborationTarget) {
    if (target.kind === 'application') {
      navigate({ view: 'applications', applicationId: target.applicationId })
      return
    }
    if (target.kind === 'updates') {
      navigate({ view: 'updates' })
      return
    }
    if (target.kind === 'cv') {
      navigate({ view: 'cvs', cvId: target.cvId, versionId: target.versionId })
      return
    }
    navigate({ view: 'career' })
  }

  async function toggleGoogle(field: 'googleGmailSync' | 'googleCalendarSync', currentVal: boolean) {
    setSavingKey(field)
    setNotice('')
    const nextVal = !currentVal
    const source: IntegrationSourceId = field === 'googleGmailSync' ? 'gmail' : 'calendar'
    try {
      await onUpdateDocument((current) => {
        const nowIso = new Date().toISOString()
        const updated = updateProfileInfo(current, {
          extra: {
            ...(current.profile.extra ?? {}),
            googleConnected:
              nextVal ||
              (field === 'googleGmailSync'
                ? current.profile.extra?.googleCalendarSync === true
                : current.profile.extra?.googleGmailSync === true),
            [field]: nextVal,
          },
        })
        return appendCollaborationEvents(updated, [
          {
            id: `toggle-${source}-${nowIso}`,
            at: nowIso,
            source,
            sourceContext: `${SOURCE_META[source].name} · Configuración`,
            category: source === 'gmail' ? 'email_tracking' : 'calendar_sync',
            action: 'synced',
            title: nextVal ? `${SOURCE_META[source].name} activado` : `${SOURCE_META[source].name} pausado`,
            summary: nextVal
              ? source === 'gmail'
                ? 'Seguimiento automático de respuestas de recruiters y follow-ups.'
                : 'Sincronización automática de entrevistas y calls en tus postulaciones.'
              : `Se pausó la recolección desde ${SOURCE_META[source].name}.`,
            status: 'applied',
          },
        ])
      })
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos guardar el cambio.')
    } finally {
      setSavingKey('')
    }
  }

  const connectors: ConnectorItem[] = [
    {
      id: 'gmail',
      name: 'Gmail',
      provider: 'Google · Email',
      shortTracks: 'Respuestas y follow-ups',
      description: 'Detecta respuestas de recruiters, confirmaciones de envío y alertas de seguimiento.',
      connected: gmailSync,
      actionLabel: savingKey === 'googleGmailSync' ? '…' : gmailSync ? 'Pausar' : 'Activar',
      busy: savingKey !== '',
      onAction: () => void toggleGoogle('googleGmailSync', gmailSync),
    },
    {
      id: 'calendar',
      name: 'Google Calendar',
      provider: 'Google · Agenda',
      shortTracks: 'Entrevistas y agenda',
      description: 'Vincula entrevistas, llamadas y recordatorios directamente a cada postulación.',
      connected: calendarSync,
      actionLabel: savingKey === 'googleCalendarSync' ? '…' : calendarSync ? 'Pausar' : 'Activar',
      busy: savingKey !== '',
      onAction: () => void toggleGoogle('googleCalendarSync', calendarSync),
    },
    {
      id: 'claude',
      name: 'Claude',
      provider: 'Anthropic · MCP',
      shortTracks: 'Logros y CVs · MCP',
      description: 'Recolecta logros de tus conversaciones y arma versiones de CV a medida.',
      connected: aiConnected,
      href: SOURCE_META.claude.href,
      actionLabel: assistant.authorized ? 'Configurar' : 'Activar',
      onAction: () => {
        setConnectionsOpen(false)
        assistant.onConnect()
      },
    },
    {
      id: 'chatgpt',
      name: 'ChatGPT',
      provider: 'OpenAI · MCP',
      shortTracks: 'Postulaciones y CVs · MCP',
      description: 'Registra postulaciones, actualiza etapas y genera CVs desde tus chats.',
      connected: aiConnected,
      href: SOURCE_META.chatgpt.href,
      actionLabel: assistant.authorized ? 'Configurar' : 'Activar',
      onAction: () => {
        setConnectionsOpen(false)
        assistant.onConnect()
      },
    },
    {
      id: 'grok',
      name: 'Grok',
      provider: 'xAI · MCP',
      shortTracks: 'Detección rápida · MCP',
      description: 'Detecta habilidades técnicas y novedades de tu trabajo diario.',
      connected: aiConnected,
      href: SOURCE_META.grok.href,
      actionLabel: assistant.authorized ? 'Configurar' : 'Activar',
      onAction: () => {
        setConnectionsOpen(false)
        assistant.onConnect()
      },
    },
  ]

  const connectionTerms = fold(connectionQuery).split(/\s+/).filter(Boolean)
  const filteredConnectors =
    connectionTerms.length === 0
      ? connectors
      : connectors.filter((item) => {
          const hay = fold(`${item.name} ${item.provider} ${item.shortTracks} ${item.description}`)
          return connectionTerms.every((term) => hay.includes(term))
        })

  const connectedCount = connectors.filter((c) => c.connected).length

  return (
    <main className="reader-page integrations-clean" id="reader-content" tabIndex={-1}>
      {/* Minimal Vercel-style header */}
      <header className="int-header">
        <div>
          <div className="int-title-line">
            <h1>Integraciones</h1>
            <span className="int-pro-tag">Pro</span>
          </div>
          <p className="int-subtitle">
            Historial de colaboración con trazabilidad de origen para carrera, emails y postulaciones.
          </p>
        </div>
        <div className="int-actions">
          <button
            type="button"
            className="reader-button is-primary"
            onClick={() => {
              setConnectionQuery('')
              setConnectionsOpen(true)
            }}
          >
            Conexiones ({connectedCount}/{connectors.length})
          </button>
        </div>
      </header>

      {notice ? (
        <p className="master-notice" role="status">
          {notice}
        </p>
      ) : null}

      {/* Flat inline stats bar (zero cards) */}
      <div className="int-stats-bar" aria-label="Resumen de trazabilidad">
        <div className="int-stat">
          <strong>{stats.total}</strong>
          <span>eventos registrados</span>
        </div>
        <div className="int-stat">
          <strong>{stats.careerUpdates}</strong>
          <span>updates de carrera</span>
        </div>
        <div className="int-stat">
          <strong>{stats.emailsTracked}</strong>
          <span>emails seguidos</span>
        </div>
        <div className="int-stat">
          <strong>{stats.applicationsAndAgenda}</strong>
          <span>postulaciones y agenda</span>
        </div>
      </div>

      {/* Two-column asymmetric layout: Collaboration Feed (main) + Connectors Rail (right) */}
      <div className="int-columns">
        {/* Left: Linear/Vercel style activity log */}
        <section className="int-feed-col" aria-labelledby="collab-history-title">
          <div className="int-feed-bar">
            <div className="int-feed-bar-left">
              <h2 id="collab-history-title" className="sr-only">
                Historial de colaboración
              </h2>
              <div className="clean-tabs" role="tablist" aria-label="Filtrar historial por categoría">
                {(
                  [
                    ['all', 'Todo', stats.total],
                    ['career', 'Carrera', stats.careerUpdates],
                    ['emails', 'Emails', stats.emailsTracked],
                    ['applications', 'Postulaciones', stats.applicationsAndAgenda],
                  ] as const
                ).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={categoryTab === id}
                    className={categoryTab === id ? 'clean-tab is-active' : 'clean-tab'}
                    onClick={() => setCategoryTab(id)}
                  >
                    {label}
                    <span className="clean-tab-count">{count}</span>
                  </button>
                ))}
              </div>
            </div>

            <input
              type="search"
              className="int-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filtrar historial…"
              aria-label="Filtrar historial de colaboración"
            />
          </div>

          {sourceFilter !== 'all' ? (
            <div className="int-active-filter">
              <span>
                Mostrando solo origen: <strong>{SOURCE_META[sourceFilter].name}</strong>
              </span>
              <button type="button" className="clean-text-link" onClick={() => setSourceFilter('all')}>
                Ver todas las fuentes
              </button>
            </div>
          ) : null}

          {groupedEvents.length > 0 ? (
            <div className="int-timeline">
              {groupedEvents.map((group) => (
                <div key={group.key} className="int-day-group">
                  <div className="int-day-label">{group.label}</div>
                  <ol className="int-event-list">
                    {group.items.map((event) => {
                      const needsAttention = event.status === 'pending' || event.status === 'needs_review'
                      return (
                        <li key={event.id} className="int-event-row">
                          <span className={`int-event-icon is-${event.source}`} aria-hidden="true">
                            <IntegrationLogo id={event.source} size={15} />
                          </span>

                          <div className="int-event-content">
                            <div className="int-event-headline">
                              <span className="int-event-title">{event.title}</span>
                              <span className="int-event-sep" aria-hidden="true">·</span>
                              <span className={`int-event-source is-${event.source}`}>
                                {SOURCE_META[event.source].name}
                              </span>
                              {needsAttention ? (
                                <span className="int-event-flag">{statusLabel(event.status)}</span>
                              ) : null}
                            </div>

                            {event.summary ? <p className="int-event-summary">{event.summary}</p> : null}

                            <div className="int-event-provenance">
                              {event.sourceContext ? (
                                <span className="int-event-origin">↳ {event.sourceContext}</span>
                              ) : null}
                              {event.target ? (
                                <button
                                  type="button"
                                  className="clean-text-link int-event-link"
                                  onClick={() => openTarget(event.target!)}
                                >
                                  {event.target.label} →
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <time className="int-event-time" dateTime={event.at} title={formatDateTime(event.at)}>
                            {formatDateTime(event.at)}
                          </time>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ))}
            </div>
          ) : history.length > 0 ? (
            <div className="int-empty">
              <p>Sin registros para este filtro.</p>
              <button
                type="button"
                className="clean-text-link"
                onClick={() => {
                  setCategoryTab('all')
                  setSourceFilter('all')
                  setQuery('')
                }}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="int-empty">
              <p>
                Acá vas a ver cada logro recolectado, cada respuesta de recruiter en Gmail y cada entrevista sincronizada con su origen exacto.
              </p>
              <div className="int-empty-actions">
                <button
                  type="button"
                  className="reader-button is-primary"
                  onClick={() => {
                    setConnectionQuery('')
                    setConnectionsOpen(true)
                  }}
                >
                  Activar una conexión
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Quiet connectors rail (also acts as source filter) */}
        <aside className="int-rail" aria-label="Conectores">
          <div className="rail-head">
            <h3>Conectores</h3>
            <button
              type="button"
              className="clean-text-link"
              onClick={() => {
                setConnectionQuery('')
                setConnectionsOpen(true)
              }}
            >
              Buscar / activar
            </button>
          </div>

          <ul className="int-connector-list">
            {connectors.map((item) => {
              const count = stats.bySource[item.id].count
              const isSelected = sourceFilter === item.id
              return (
                <li key={item.id} className={isSelected ? 'int-connector-row is-selected' : 'int-connector-row'}>
                  <button
                    type="button"
                    className="int-connector-select"
                    onClick={() => setSourceFilter((prev) => (prev === item.id ? 'all' : item.id))}
                    title={`Filtrar historial por ${item.name}`}
                  >
                    <span className={`int-connector-icon is-${item.id}`} aria-hidden="true">
                      <IntegrationLogo id={item.id} size={15} />
                    </span>
                    <span className="int-connector-text">
                      <span className="int-connector-name-line">
                        <strong>{item.name}</strong>
                        <span
                          className={item.connected ? 'clean-dot is-live' : 'clean-dot'}
                          title={item.connected ? 'Conectado' : 'Disponible'}
                          aria-label={item.connected ? 'Conectado' : 'Disponible'}
                        />
                        {count > 0 ? <span className="int-connector-count">{count}</span> : null}
                      </span>
                      <small>{item.shortTracks}</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    className={item.connected ? 'int-connector-action' : 'int-connector-action is-connect'}
                    disabled={item.busy}
                    onClick={item.onAction}
                  >
                    {item.actionLabel}
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>
      </div>

      {connectionsOpen ? (
        <ReaderDialog title="Conexiones" onClose={() => setConnectionsOpen(false)} className="int-connections-dialog">
          <p className="int-dialog-sub">
            Buscá y activá tus integraciones para recolectar logros, seguir emails de recruiters y sincronizar entrevistas.
          </p>
          <input
            type="search"
            className="int-dialog-search"
            value={connectionQuery}
            onChange={(event) => setConnectionQuery(event.target.value)}
            placeholder="Buscar Gmail, Calendar, Claude, ChatGPT, Grok…"
            aria-label="Buscar conexiones"
            autoFocus
          />

          {filteredConnectors.length > 0 ? (
            <ul className="int-dialog-list">
              {filteredConnectors.map((item) => (
                <li key={item.id} className="int-dialog-row">
                  <span className={`int-connector-icon is-${item.id}`} aria-hidden="true">
                    <IntegrationLogo id={item.id} size={17} />
                  </span>
                  <div className="int-dialog-info">
                    <div className="int-connector-name-line">
                      <strong>{item.name}</strong>
                      <span className="int-dialog-provider">{item.provider}</span>
                      <span
                        className={item.connected ? 'clean-dot is-live' : 'clean-dot'}
                        title={item.connected ? 'Conectado' : 'Disponible'}
                      />
                    </div>
                    <p>{item.description}</p>
                  </div>
                  <button
                    type="button"
                    className={item.connected ? 'reader-button' : 'reader-button is-primary'}
                    disabled={item.busy}
                    onClick={item.onAction}
                  >
                    {item.actionLabel}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="int-dialog-empty">No encontramos conexiones para “{connectionQuery}”.</p>
          )}
        </ReaderDialog>
      ) : null}
    </main>
  )
}
