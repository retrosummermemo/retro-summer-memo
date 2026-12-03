import { useState, type FormEvent } from 'react'
import {
  addStatus,
  removeStatus,
  statusKinds,
  type Application,
  type ApplicationStatus,
  type ApplicationStatusKind,
} from '../../../domain/applications'
import type { ResumeDocument } from '../../../domain/model'
import type { AssistantContext } from './ReaderShared'
import { WorkspaceIcon } from './WorkspaceIcon'
import '../../applications.css'

export function SettingsReader({
  document: doc,
  assistant,
  onUpdateDocument,
}: {
  document: ResumeDocument
  assistant: AssistantContext
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}) {
  const [draftStatuses, setDraftStatuses] = useState<ApplicationStatus[]>(() => doc.applicationStatuses)
  const [draftApplications, setDraftApplications] = useState<Application[]>(() => doc.applications)
  const [syncedKey, setSyncedKey] = useState(() => JSON.stringify(doc.applicationStatuses))
  const [removing, setRemoving] = useState<{ id: string; fallbackId: string } | null>(null)
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')

  const incomingKey = JSON.stringify(doc.applicationStatuses)
  const dirty = JSON.stringify(draftStatuses) !== syncedKey

  if (incomingKey !== syncedKey && !dirty) {
    setDraftStatuses(doc.applicationStatuses)
    setDraftApplications(doc.applications)
    setSyncedKey(incomingKey)
  }

  const autoUpdateEnabled = doc.profile.extra?.autoUpdateNotifications !== false
  const autoApproveKnown = doc.profile.extra?.autoUpdateSkillToast !== false

  const counts = new Map<string, number>()
  for (const application of draftApplications) {
    counts.set(application.statusId, (counts.get(application.statusId) ?? 0) + 1)
  }

  function patch(id: string, change: Partial<ApplicationStatus>) {
    setSavedNotice('')
    setDraftStatuses((current) => current.map((status) => (status.id === id ? { ...status, ...change } : status)))
  }

  function move(index: number, delta: number) {
    setSavedNotice('')
    setDraftStatuses((current) => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(index + delta, 0, item)
      return next
    })
  }

  function handleAdd(event: FormEvent) {
    event.preventDefault()
    if (!newName.trim()) return
    setSavedNotice('')
    const result = addStatus(draftStatuses, newName)
    setDraftStatuses(result.statuses)
    setNewName('')
  }

  function startRemove(index: number) {
    const id = draftStatuses[index].id
    const fallback = draftStatuses[index - 1] ?? draftStatuses[index + 1]
    if (!fallback) return
    if ((counts.get(id) ?? 0) === 0) {
      setSavedNotice('')
      setDraftStatuses((current) => current.filter((status) => status.id !== id))
      return
    }
    setRemoving({ id, fallbackId: fallback.id })
  }

  function confirmRemove() {
    if (!removing) return
    setSavedNotice('')
    const result = removeStatus(draftStatuses, draftApplications, removing.id, removing.fallbackId)
    setDraftStatuses(result.statuses)
    setDraftApplications(result.applications)
    setRemoving(null)
  }

  async function handleSaveStatuses() {
    setSaving(true)
    try {
      await onUpdateDocument((current) => ({
        ...current,
        applicationStatuses: draftStatuses,
        applications: draftApplications,
      }))
      setSyncedKey(JSON.stringify(draftStatuses))
      setSavedNotice('Etapas guardadas')
    } finally {
      setSaving(false)
    }
  }

  async function toggleExtraFlag(key: 'autoUpdateNotifications' | 'autoUpdateSkillToast', next: boolean) {
    await onUpdateDocument((current) => ({
      ...current,
      profile: {
        ...current.profile,
        extra: {
          ...(current.profile.extra ?? {}),
          [key]: next,
        },
      },
    }))
  }

  return (
    <main className="reader-page" id="reader-content" tabIndex={-1}>
      <div className="reader-page-heading">
        <div>
          <span className="reader-eyebrow">Preferencias del espacio</span>
          <h1>Configuración</h1>
          <p>Ordená las etapas de tus postulaciones y configurá los avisos de auto-update cuando tu asistente detecta nuevas habilidades.</p>
        </div>
      </div>

      <div className="settings-stack">
        {/* Card 1: Pipeline Etapas */}
        <section className="reader-panel settings-card" aria-labelledby="settings-stages-title">
          <div className="settings-card-head">
            <div>
              <h2 id="settings-stages-title">Etapas de tus postulaciones</h2>
              <p className="reader-muted">
                Definí en qué orden avanzan tus búsquedas. El tipo indica si sigue en preparación, en curso, con oferta o cerrada.
              </p>
            </div>
            <button
              type="button"
              className="reader-button is-primary"
              disabled={saving || !dirty}
              onClick={() => void handleSaveStatuses()}
            >
              {saving ? 'Guardando…' : dirty ? 'Guardar etapas' : 'Al día'}
            </button>
          </div>

          {savedNotice ? (
            <p className="settings-saved-pill" role="status">
              <WorkspaceIcon name="check" size={14} />
              <span>{savedNotice}</span>
            </p>
          ) : null}

          <ol className="pipeline-status-list">
            {draftStatuses.map((status, index) => (
              <li key={status.id}>
                <div className="pipeline-status-row">
                  <input
                    type="color"
                    className="pipeline-color"
                    aria-label={`Color de ${status.name}`}
                    value={status.color}
                    onChange={(event) => patch(status.id, { color: event.target.value })}
                  />
                  <input
                    className="pipeline-name"
                    aria-label="Nombre de etapa"
                    value={status.name}
                    onChange={(event) => patch(status.id, { name: event.target.value })}
                    onBlur={(event) => {
                      if (!event.target.value.trim()) patch(status.id, { name: 'Etapa' })
                    }}
                  />
                  <select
                    aria-label={`Tipo de ${status.name}`}
                    value={status.kind}
                    onChange={(event) => patch(status.id, { kind: event.target.value as ApplicationStatusKind })}
                  >
                    {statusKinds.map((item) => (
                      <option key={item.kind} value={item.kind}>
                        {item.label}
                      </option>
                    ))}
                    {statusKinds.some((item) => item.kind === status.kind) ? null : (
                      <option value={status.kind}>{status.kind} (en proceso)</option>
                    )}
                  </select>
                  <span className="pipeline-count" title="Postulaciones en esta etapa">
                    {counts.get(status.id) ?? 0}
                  </span>
                  <div className="pipeline-order">
                    <button type="button" aria-label="Subir" disabled={index === 0} onClick={() => move(index, -1)}>
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label="Bajar"
                      disabled={index === draftStatuses.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar ${status.name}`}
                      disabled={draftStatuses.length === 1}
                      onClick={() => startRemove(index)}
                    >
                      ×
                    </button>
                  </div>
                </div>

                {removing?.id === status.id ? (
                  <div className="pipeline-remove-confirm">
                    <span>
                      {counts.get(status.id)} {counts.get(status.id) === 1 ? 'postulación pasa' : 'postulaciones pasan'} a
                    </span>
                    <select
                      aria-label="Mover a"
                      value={removing.fallbackId}
                      onChange={(event) => setRemoving({ ...removing, fallbackId: event.target.value })}
                    >
                      {draftStatuses
                        .filter((item) => item.id !== status.id)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                    <button type="button" className="reader-button is-danger" onClick={confirmRemove}>
                      Mover y eliminar
                    </button>
                    <button type="button" className="reader-button" onClick={() => setRemoving(null)}>
                      Cancelar
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>

          <form className="pipeline-add-form" onSubmit={handleAdd}>
            <input
              aria-label="Nueva etapa"
              value={newName}
              placeholder="Nueva etapa, ej. Entrevista cultural, Live coding…"
              onChange={(event) => setNewName(event.target.value)}
            />
            <button type="submit" className="reader-button" disabled={!newName.trim()}>
              Agregar etapa
            </button>
          </form>
        </section>

        {/* Card 2: Auto-update CV & Skill Notifications */}
        <section className="reader-panel settings-card" aria-labelledby="settings-autoupdate-title">
          <div className="settings-card-head">
            <div>
              <h2 id="settings-autoupdate-title">Auto-update de CV y detección de habilidades</h2>
              <p className="reader-muted">
                Cuando mencionás una tecnología, herramienta o logro nuevo en tu chat, el conector lo detecta y te avisa para mantener tu Master actualizado.
              </p>
            </div>
          </div>

          <div className="settings-toggles">
            <label className="settings-toggle-row">
              <input
                type="checkbox"
                checked={autoUpdateEnabled}
                onChange={(event) => void toggleExtraFlag('autoUpdateNotifications', event.target.checked)}
              />
              <div>
                <strong>Notificar nuevas habilidades detectadas en el chat</strong>
                <small>Activa la campana de auto-update cuando llegan propuestas o nuevas habilidades desde tu asistente.</small>
              </div>
            </label>

            <label className="settings-toggle-row">
              <input
                type="checkbox"
                checked={autoApproveKnown}
                onChange={(event) => void toggleExtraFlag('autoUpdateSkillToast', event.target.checked)}
              />
              <div>
                <strong>Mostrar aviso emergente en vivo (auto-update)</strong>
                <small>Muestra una alerta flotante en cuanto tu chat detecta una nueva habilidad mientras tenés abierto tu espacio.</small>
              </div>
            </label>
          </div>
        </section>

        {/* Card 3: MCP Connection */}
        {assistant.available ? (
          <section className="reader-panel settings-card settings-card-inline" aria-labelledby="settings-mcp-title">
            <div>
              <h2 id="settings-mcp-title">Conexión con asistentes (MCP)</h2>
              <p className="reader-muted">
                {assistant.authorized
                  ? 'Tenés al menos un asistente autorizado con acceso a tu espacio.'
                  : 'Todavía no conectaste ChatGPT, Claude ni Grok.'}
              </p>
            </div>
            <button type="button" className="reader-button" onClick={assistant.onConnect}>
              <WorkspaceIcon name="plug" size={16} />
              Administrar conexión
            </button>
          </section>
        ) : null}
      </div>
    </main>
  )
}
