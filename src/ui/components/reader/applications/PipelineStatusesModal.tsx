import { useState, type FormEvent } from 'react'
import {
  addStatus,
  removeStatus,
  statusKinds,
  type Application,
  type ApplicationStatus,
  type ApplicationStatusKind,
} from '../../../../domain/applications'
import { ReaderDialog } from '../ReaderShared'

export function PipelineStatusesModal({
  statuses,
  applications,
  onSave,
  onClose,
}: {
  statuses: ApplicationStatus[]
  applications: Application[]
  onSave: (nextStatuses: ApplicationStatus[], nextApplications: Application[]) => Promise<void> | void
  onClose: () => void
}) {
  const [draftStatuses, setDraftStatuses] = useState<ApplicationStatus[]>(statuses)
  const [draftApplications, setDraftApplications] = useState<Application[]>(applications)
  const [removing, setRemoving] = useState<{ id: string; fallbackId: string } | null>(null)
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)

  const counts = new Map<string, number>()
  for (const application of draftApplications) {
    counts.set(application.statusId, (counts.get(application.statusId) ?? 0) + 1)
  }

  function patch(id: string, change: Partial<ApplicationStatus>) {
    setDraftStatuses((current) => current.map((status) => (status.id === id ? { ...status, ...change } : status)))
  }

  function move(index: number, delta: number) {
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
    const result = addStatus(draftStatuses, newName)
    setDraftStatuses(result.statuses)
    setNewName('')
  }

  function startRemove(index: number) {
    const id = draftStatuses[index].id
    const fallback = draftStatuses[index - 1] ?? draftStatuses[index + 1]
    if (!fallback) return
    if ((counts.get(id) ?? 0) === 0) {
      setDraftStatuses((current) => current.filter((status) => status.id !== id))
      return
    }
    setRemoving({ id, fallbackId: fallback.id })
  }

  function confirmRemove() {
    if (!removing) return
    const result = removeStatus(draftStatuses, draftApplications, removing.id, removing.fallbackId)
    setDraftStatuses(result.statuses)
    setDraftApplications(result.applications)
    setRemoving(null)
  }

  async function handleSave() {
    setSaving(true)
    try {
      await onSave(draftStatuses, draftApplications)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <ReaderDialog title="Etapas de tu proceso" onClose={onClose} className="app-modal-dialog">
      <p className="reader-muted">
        Personalizá las instancias de tus postulaciones en orden. El tipo define si sigue en preparación, en curso o cerrada.
      </p>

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
          Agregar
        </button>
      </form>

      <div className="app-form-actions">
        <span />
        <div className="app-form-buttons">
          <button type="button" className="reader-button" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="reader-button is-primary" disabled={saving} onClick={handleSave}>
            {saving ? 'Guardando…' : 'Guardar etapas'}
          </button>
        </div>
      </div>
    </ReaderDialog>
  )
}
