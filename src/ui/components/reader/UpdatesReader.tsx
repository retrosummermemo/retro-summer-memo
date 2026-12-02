import { useEffect, useMemo, useRef, useState } from 'react'
import { saveExperience } from '../../../domain/content'
import { includeExperienceInCvs } from '../../../domain/documentOps'
import { reviewStatus, withExperienceEntries, type Experience, type ReviewDecision } from '../../../domain/experiences'
import { normalizeIntegrationSource, sourceDisplayName } from '../../../domain/integrations'
import type { ResumeDocument } from '../../../domain/model'
import { formatDay } from '../../format'
import { EmptyState, ReaderLink, type Navigate } from './ReaderShared'
import { careerEntries } from './careerEntries'

type Props = {
  document: ResumeDocument
  navigate: Navigate
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}

type EntryOption = {
  id: string
  title: string
  subtitle: string
}

function ExperienceMultiSelect({
  options,
  selectedIds,
  disabled,
  onToggle,
}: {
  options: EntryOption[]
  selectedIds: string[]
  disabled: boolean
  onToggle: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const selectedLabels = options
    .filter((opt) => selectedIds.includes(opt.id))
    .map((opt) => opt.title)

  const summary =
    selectedLabels.length === 0
      ? 'General (sin experiencia)'
      : selectedLabels.length === 1
        ? selectedLabels[0]
        : `${selectedLabels[0]} (+${selectedLabels.length - 1})`

  return (
    <div className="novedad-multiselect" ref={rootRef}>
      <button
        type="button"
        className="novedad-multiselect-trigger"
        aria-expanded={open}
        disabled={disabled || options.length === 0}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{summary}</span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>

      {open && options.length > 0 ? (
        <div className="novedad-multiselect-menu" role="listbox" aria-multiselectable="true">
          {options.map((opt) => {
            const checked = selectedIds.includes(opt.id)
            return (
              <label key={opt.id} className={checked ? 'novedad-multiselect-option is-checked' : 'novedad-multiselect-option'}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(opt.id)}
                />
                <span>
                  <strong>{opt.title}</strong>
                  {opt.subtitle ? <small>{opt.subtitle}</small> : null}
                </span>
              </label>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export function UpdatesReader({ document: doc, navigate, onReview, onUpdateDocument }: Props) {
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')
  const [targetIdsByPendingId, setTargetIdsByPendingId] = useState<Record<string, string[]>>({})
  const [cvTargetByPendingId, setCvTargetByPendingId] = useState<Record<string, string>>({})

  const entries = useMemo(() => careerEntries(doc), [doc])
  const entryIds = useMemo(() => new Set(entries.map((item) => item.entry.id)), [entries])
  const entryLabelById = useMemo(
    () => new Map(entries.map((item) => [item.entry.id, item.title])),
    [entries],
  )
  const entryOptions = useMemo<EntryOption[]>(
    () =>
      entries.map((item) => ({
        id: item.entry.id,
        title: item.title,
        subtitle: item.entry.subtitle.trim() && item.entry.subtitle.trim() !== item.title ? item.entry.subtitle.trim() : '',
      })),
    [entries],
  )
  const pending = useMemo(() => doc.bank.filter((item) => reviewStatus(item) === 'pending'), [doc.bank])

  function resolvedTargetIds(item: Experience): string[] {
    if (item.id in targetIdsByPendingId) {
      return targetIdsByPendingId[item.id].filter((id) => entryIds.has(id))
    }
    if (item.entryId && entryIds.has(item.entryId)) return [item.entryId]
    return entries[0] ? [entries[0].entry.id] : []
  }

  function toggleTarget(item: Experience, entryId: string) {
    const current = resolvedTargetIds(item)
    const next = current.includes(entryId) ? current.filter((id) => id !== entryId) : [...current, entryId]
    setTargetIdsByPendingId((prev) => ({ ...prev, [item.id]: next }))
  }

  function resolvedCvIds(itemId: string): string[] {
    const chosen = cvTargetByPendingId[itemId] ?? ''
    if (!chosen) return []
    if (chosen === '__all__') return doc.cvs.map((cv) => cv.id)
    return doc.cvs.some((cv) => cv.id === chosen) ? [chosen] : []
  }

  function applyPendingApproval(current: ResumeDocument, item: Experience, targetIds: string[], nowIso: string): ResumeDocument {
    let next = saveExperience(current, {
      id: item.id,
      entryId: targetIds[0] ?? '',
      level: 2,
      extra: {
        ...(item.extra ?? {}),
        reviewStatus: 'approved',
        reviewedAt: nowIso,
      },
    }).document
    if (targetIds.length > 1) {
      next = {
        ...next,
        bank: next.bank.map((exp) => (exp.id === item.id ? withExperienceEntries(exp, targetIds) : exp)),
      }
    }
    return next
  }

  async function acceptPending(item: Experience) {
    const targetIds = resolvedTargetIds(item)
    const selectedCvs = resolvedCvIds(item.id)
    setBusyId(item.id)
    setNotice('')
    try {
      await onUpdateDocument((current) => {
        let next = applyPendingApproval(current, item, targetIds, new Date().toISOString())
        if (selectedCvs.length > 0) {
          next = includeExperienceInCvs(next, item.id, targetIds[0] ?? '', selectedCvs)
        }
        return next
      })
      const labels = targetIds.map((id) => entryLabelById.get(id)).filter(Boolean)
      const expNote = labels.length > 0 ? `en ${labels.join(', ')}` : 'en tu Master'
      const cvNote =
        selectedCvs.length > 0
          ? ` y en ${selectedCvs.length} ${selectedCvs.length === 1 ? 'instancia' : 'instancias'}`
          : ''
      setNotice(`Incluido ${expNote}${cvNote}.`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos guardar el cambio.')
    } finally {
      setBusyId('')
    }
  }

  async function dismissPending(item: Experience) {
    setBusyId(item.id)
    setNotice('')
    try {
      await onReview(item, 'dismissed')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos descartar la novedad.')
    } finally {
      setBusyId('')
    }
  }

  async function approveAllPending() {
    setBusyId('all')
    setNotice('')
    try {
      await onUpdateDocument((current) => {
        let next = current
        const nowIso = new Date().toISOString()
        for (const item of pending) {
          const targetIds = resolvedTargetIds(item)
          const selectedCvs = resolvedCvIds(item.id)
          next = applyPendingApproval(next, item, targetIds, nowIso)
          if (selectedCvs.length > 0) {
            next = includeExperienceInCvs(next, item.id, targetIds[0] ?? '', selectedCvs)
          }
        }
        return next
      })
      setNotice('Novedades incorporadas a tu Master.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos guardar los cambios.')
    } finally {
      setBusyId('')
    }
  }

  async function loadSampleNovedades() {
    setBusyId('sample')
    setNotice('')
    const firstEntryId = entries[0]?.entry.id ?? ''
    const secondEntryId = entries[1]?.entry.id ?? firstEntryId
    const nowIso = new Date().toISOString()
    const samples = [
      {
        text: 'Diseñé e integré endpoints REST con validación de esquemas y tests de integración.',
        skills: ['REST APIs', 'TypeScript', 'Testing'],
        entryId: firstEntryId,
        source: 'claude',
        sourceContext: 'Chat en Claude · Revisión de sprint backend',
      },
      {
        text: 'Implementé automatizaciones con MCP para mantener actualizado el perfil profesional.',
        skills: ['MCP', 'Automatización', 'Node.js'],
        entryId: secondEntryId,
        source: 'chatgpt',
        sourceContext: 'Chat en ChatGPT · Automatizaciones MCP',
      },
      {
        text: 'Mejoré la observabilidad de servicios en producción con métricas de latencia y alertas.',
        skills: ['Observability', 'Cloud'],
        entryId: firstEntryId,
        source: 'grok',
        sourceContext: 'Chat en Grok · Incidente de latencia p95',
      },
    ]
    try {
      await onUpdateDocument((current) => {
        let next = current
        for (const sample of samples) {
          next = saveExperience(next, {
            text: sample.text,
            skills: sample.skills,
            entryId: sample.entryId,
            extra: {
              reviewStatus: 'pending',
              detectedAt: nowIso,
              source: sample.source,
              sourceContext: sample.sourceContext,
            },
          }).document
        }
        return next
      })
      setNotice('Cargamos 3 novedades de ejemplo.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos cargar los ejemplos.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <main className="reader-page" id="reader-content" tabIndex={-1}>
      <div className="reader-page-heading">
        <div>
          <h1>Novedades</h1>
          <p>
            Se incorporan a tu{' '}
            <ReaderLink to={{ view: 'career' }} navigate={navigate}>
              Master CV
            </ReaderLink>
            . Elegí una o más experiencias y decidí qué sumar.
          </p>
        </div>
        <div className="novedades-head-actions">
          <button
            type="button"
            className="reader-button"
            disabled={busyId !== ''}
            onClick={() => void loadSampleNovedades()}
          >
            Cargar ejemplos
          </button>
          {pending.length > 1 ? (
            <button
              type="button"
              className="reader-button is-primary"
              disabled={busyId !== ''}
              onClick={() => void approveAllPending()}
            >
              Aceptar todas ({pending.length})
            </button>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p className="master-notice" role="status">
          {notice}
        </p>
      ) : null}

      {pending.length > 0 ? (
        <ul className="novedades-list" aria-label="Novedades pendientes">
          {pending.map((item) => {
            const selectedTargets = resolvedTargetIds(item)
            const selectedCv = cvTargetByPendingId[item.id] ?? ''
            const detectedAt = typeof item.extra?.detectedAt === 'string' ? item.extra.detectedAt : ''
            const sourceId = normalizeIntegrationSource(item.extra?.source, 'claude')
            const sourceContext = typeof item.extra?.sourceContext === 'string' ? item.extra.sourceContext.trim() : ''
            return (
              <li key={item.id} className="novedad-card">
                <div className="novedad-card-top">
                  <div>
                    <p className="novedad-text">{item.text}</p>
                    <p className="novedad-origin">
                      <span className={`collab-source-pill is-${sourceId}`}>{sourceDisplayName(sourceId)}</span>
                      {sourceContext ? <span className="novedad-origin-context">{sourceContext}</span> : null}
                    </p>
                  </div>
                  {detectedAt ? (
                    <time className="novedad-date" dateTime={detectedAt}>
                      {formatDay(detectedAt)}
                    </time>
                  ) : null}
                </div>

                {item.skills.length > 0 ? (
                  <div className="master-chip-flow">
                    {item.skills.map((skill) => (
                      <span key={skill} className="master-chip is-pending">
                        + {skill}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="novedad-controls">
                  <div className="novedad-target">
                    <span>Experiencias (Master)</span>
                    <ExperienceMultiSelect
                      options={entryOptions}
                      selectedIds={selectedTargets}
                      disabled={busyId !== ''}
                      onToggle={(entryId) => toggleTarget(item, entryId)}
                    />
                  </div>

                  {doc.cvs.length > 0 ? (
                    <label className="novedad-target">
                      <span>Incluir en instancia</span>
                      <select
                        className="master-filter-select"
                        value={selectedCv}
                        disabled={busyId !== ''}
                        onChange={(event) =>
                          setCvTargetByPendingId((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                      >
                        <option value="">Solo en Master</option>
                        {doc.cvs.length > 1 ? <option value="__all__">Todas ({doc.cvs.length})</option> : null}
                        {doc.cvs.map((cv) => (
                          <option key={cv.id} value={cv.id}>
                            {[cv.title || cv.position || 'CV', cv.company].filter(Boolean).join(' · ')}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>

                <div className="novedad-actions">
                  <button
                    type="button"
                    className="reader-button is-primary"
                    disabled={busyId !== ''}
                    onClick={() => void acceptPending(item)}
                  >
                    {busyId === item.id ? 'Guardando…' : 'Aceptar'}
                  </button>
                  <button
                    type="button"
                    className="reader-button"
                    disabled={busyId !== ''}
                    onClick={() => void dismissPending(item)}
                  >
                    Descartar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon="updates" title="Estás al día">
          <p>
            Cuando hables con Claude, ChatGPT o Grok sobre tu último mes, las novedades aparecerán acá para que decidas qué sumar a tu Master.
          </p>
          <button
            type="button"
            className="reader-button is-primary"
            disabled={busyId !== ''}
            onClick={() => void loadSampleNovedades()}
          >
            Cargar ejemplos de novedades
          </button>
        </EmptyState>
      )}
    </main>
  )
}
