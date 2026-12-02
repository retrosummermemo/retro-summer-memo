import { Fragment, useMemo, useState, type FormEvent } from 'react'
import { eventKindLabel } from '../../../domain/applicationCompanion'
import { fold } from '../../../domain/applicationFilters'
import {
  deleteExperiences,
  linkExperienceToEntry,
  reorderExperiences,
  reorderSectionEntries,
  saveEntry,
  saveExperience,
  unlinkExperienceFromEntry,
  updateProfileInfo,
} from '../../../domain/content'
import {
  experienceHasEntry,
  personalExperiences,
  reviewStatus,
  type Experience,
  type ReviewDecision,
} from '../../../domain/experiences'
import type { ResumeDocument } from '../../../domain/model'
import type { ReaderRoute } from '../../../domain/readerRoute'
import { applyProfileLinks, extractProfileLinks, onboardingCompletion } from '../../../domain/onboardingImport'
import { safeExternalUrl } from '../../externalUrl'
import { formatDateTime, formatDay } from '../../format'
import { CompanionGlyph } from '../assistant/MasterCompanion'
import { prompts } from '../assistant/prompts'
import { AssistantRequest, EmptyState, ReaderDialog, ReaderLink, type AssistantContext, type Navigate } from './ReaderShared'
import { WorkspaceIcon } from './WorkspaceIcon'
import { careerEntries } from './careerEntries'

type Props = {
  document: ResumeDocument
  assistant: AssistantContext
  navigate: Navigate
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
  initialTab?: 'master' | 'history'
}

export function CareerReader({ document: doc, assistant, navigate, onReview, onUpdateDocument, initialTab = 'master' }: Props) {
  const [tab, setTab] = useState<'master' | 'history'>(initialTab)
  const [query, setQuery] = useState('')
  const [activeSkill, setActiveSkill] = useState('')
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')

  // Drag & drop reordering state
  const [dragState, setDragState] = useState<{ sectionId: string; entryId: string } | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  // Add entry popup state
  const [addingToSection, setAddingToSection] = useState<{ id: string; name: string } | null>(null)
  const [newEntryTitle, setNewEntryTitle] = useState('')
  const [newEntrySubtitle, setNewEntrySubtitle] = useState('')
  const [newEntryStart, setNewEntryStart] = useState('')
  const [newEntryEnd, setNewEntryEnd] = useState('')
  const [newEntryLocation, setNewEntryLocation] = useState('')
  const [newEntryDescription, setNewEntryDescription] = useState('')
  const [newEntryUrl, setNewEntryUrl] = useState('')
  const [savingEntry, setSavingEntry] = useState(false)

  // Add/edit achievement (logro + habilidades) inside an experience
  const [editingAchievement, setEditingAchievement] = useState<{ entryId: string; entryTitle: string; item?: Experience } | null>(null)
  const [achievementMode, setAchievementMode] = useState<'existing' | 'new'>('new')
  const [existingSearch, setExistingSearch] = useState('')
  const [selectedExistingIds, setSelectedExistingIds] = useState<Set<string>>(() => new Set())
  const [achievementText, setAchievementText] = useState('')
  const [achievementSkills, setAchievementSkills] = useState('')
  const [savingAchievement, setSavingAchievement] = useState(false)
  const [targetByPendingId, setTargetByPendingId] = useState<Record<string, string>>({})
  const [expandedEntries, setExpandedEntries] = useState<Set<string>>(() => new Set())
  const [selectedWorkExpId, setSelectedWorkExpId] = useState<string | null>(null)
  const [dragWorkExp, setDragWorkExp] = useState<{ entryId: string; id: string } | null>(null)
  const [dragOverWorkExpId, setDragOverWorkExpId] = useState<string | null>(null)

  function toggleEntryExpanded(entryId: string) {
    setExpandedEntries((prev) => {
      const next = new Set(prev)
      if (next.has(entryId)) next.delete(entryId)
      else next.add(entryId)
      return next
    })
  }

  async function handleDropWorkExp(entryId: string, targetId: string) {
    if (!dragWorkExp || dragWorkExp.entryId !== entryId || dragWorkExp.id === targetId) {
      setDragWorkExp(null)
      setDragOverWorkExpId(null)
      return
    }
    const draggedId = dragWorkExp.id
    setDragWorkExp(null)
    setDragOverWorkExpId(null)
    await onUpdateDocument((current) => reorderExperiences(current, draggedId, targetId))
  }

  // Inline header identity editor (replaces separate "Mis datos" page)
  const [editingHeader, setEditingHeader] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftEmail, setDraftEmail] = useState('')
  const [draftLocation, setDraftLocation] = useState('')
  const [newLink, setNewLink] = useState('')
  const [savingHeader, setSavingHeader] = useState(false)

  const entries = useMemo(() => careerEntries(doc), [doc])
  const pending = useMemo(() => doc.bank.filter((item) => reviewStatus(item) === 'pending'), [doc.bank])
  const approved = useMemo(() => personalExperiences(doc.bank, doc.knowledge), [doc.bank, doc.knowledge])
  const status = useMemo(() => onboardingCompletion(doc), [doc])

  const entryIds = useMemo(() => new Set(entries.map((item) => item.entry.id)), [entries])
  const pendingByEntry = useMemo(() => {
    const map = new Map<string, Experience[]>()
    for (const item of pending) {
      const key = item.entryId && entryIds.has(item.entryId) ? item.entryId : '__unlinked__'
      map.set(key, [...(map.get(key) ?? []), item])
    }
    return map
  }, [pending, entryIds])

  const topSkills = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>()
    for (const item of approved) {
      for (const raw of item.skills) {
        const label = raw.trim()
        if (!label) continue
        const key = fold(label)
        const current = counts.get(key)
        counts.set(key, { label: current?.label ?? label, count: (current?.count ?? 0) + 1 })
      }
    }
    return [...counts.values()]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 14)
      .map((item) => item.label)
  }, [approved])

  const needle = fold(query.trim())
  const skillNeedle = fold(activeSkill)

  const visibleEntries = useMemo(() => {
    return entries.filter(({ title, entry, linked, sectionName }) => {
      const rolePending = pendingByEntry.get(entry.id) ?? []
      const allItems = [...linked, ...rolePending]
      const matchesSkill =
        !skillNeedle || allItems.some((item) => item.skills.some((skill) => fold(skill) === skillNeedle))
      if (!matchesSkill) return false
      if (!needle) return true
      const haystack = fold(
        [
          title,
          sectionName,
          entry.subtitle,
          entry.description,
          entry.location,
          ...allItems.flatMap((item) => [item.text, ...item.skills]),
        ].join(' '),
      )
      return haystack.includes(needle)
    })
  }, [entries, pendingByEntry, needle, skillNeedle])

  const linkableAchievements = useMemo(() => {
    if (!editingAchievement || editingAchievement.item) return []
    const needleText = fold(existingSearch.trim())
    return approved.filter((item) => {
      if (experienceHasEntry(item, editingAchievement.entryId)) return false
      if (!needleText) return true
      return fold([item.text, ...item.skills].join(' ')).includes(needleText)
    })
  }, [approved, editingAchievement, existingSearch])

  const sectionOrder = useMemo(() => [...new Set(visibleEntries.map((item) => item.sectionId))], [visibleEntries])
  const profileFields = doc.profile.fields.filter((field) => field.value.trim())
  const profileLinks = profileFields.filter((field) => field.kind === 'link')

  function openHeaderEditor() {
    const emailField = doc.profile.fields.find((f) => f.kind === 'email' || fold(f.label) === 'email')
    const locField = doc.profile.fields.find((f) => fold(f.label) === 'location' || fold(f.label) === 'ubicacion')
    setDraftName(doc.profile.name)
    setDraftEmail(emailField?.value ?? '')
    setDraftLocation(locField?.value ?? '')
    setNewLink('')
    setEditingHeader(true)
  }

  async function saveHeaderEditor(event: FormEvent) {
    event.preventDefault()
    setSavingHeader(true)
    setNotice('')
    try {
      const linksToAdd = newLink.trim() ? extractProfileLinks(newLink) : []
      await onUpdateDocument((current) => {
        const fields: { label: string; value: string; kind: 'email' | 'text' }[] = []
        const removeFields: string[] = []
        if (draftEmail.trim()) fields.push({ label: 'Email', value: draftEmail.trim(), kind: 'email' })
        else removeFields.push('Email')
        if (draftLocation.trim()) fields.push({ label: 'Location', value: draftLocation.trim(), kind: 'text' })
        else removeFields.push('Location')

        let next = updateProfileInfo(current, {
          name: draftName.trim(),
          fields,
          removeFields,
        })
        if (linksToAdd.length > 0) next = applyProfileLinks(next, linksToAdd)
        return next
      })
      setNewLink('')
      setEditingHeader(false)
    } finally {
      setSavingHeader(false)
    }
  }

  async function removeProfileField(label: string) {
    setSavingHeader(true)
    try {
      await onUpdateDocument((current) => updateProfileInfo(current, { removeFields: [label] }))
    } finally {
      setSavingHeader(false)
    }
  }

  async function decide(item: Experience, decision: ReviewDecision) {
    setBusyId(item.id)
    setNotice('')
    try {
      await onReview(item, decision)
      setNotice(decision === 'approved' ? 'Incorporado a tu Master.' : 'Propuesta descartada.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos guardar el cambio.')
    } finally {
      setBusyId('')
    }
  }

  function toggleSkill(skill: string) {
    setActiveSkill((current) => (fold(current) === fold(skill) ? '' : skill))
  }

  function openAddEntryModal(sectionId: string, sectionName: string) {
    setAddingToSection({ id: sectionId, name: sectionName })
    setNewEntryTitle('')
    setNewEntrySubtitle('')
    setNewEntryStart('')
    setNewEntryEnd('')
    setNewEntryLocation('')
    setNewEntryDescription('')
    setNewEntryUrl('')
  }

  async function handleSaveNewEntry(event: FormEvent) {
    event.preventDefault()
    if (!addingToSection || !newEntryTitle.trim()) return
    setSavingEntry(true)
    setNotice('')
    try {
      await onUpdateDocument((current) =>
        saveEntry(current, addingToSection.id, {
          title: newEntryTitle.trim(),
          subtitle: newEntrySubtitle.trim(),
          start: newEntryStart.trim(),
          end: newEntryEnd.trim(),
          location: newEntryLocation.trim(),
          description: newEntryDescription.trim(),
          url: newEntryUrl.trim(),
        }).document,
      )
      setNotice(`Agregado a ${addingToSection.name}.`)
      setAddingToSection(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos agregar la entrada.')
    } finally {
      setSavingEntry(false)
    }
  }

  function openAddAchievement(entryId: string, entryTitle: string) {
    const hasExisting = approved.some((item) => !experienceHasEntry(item, entryId))
    setEditingAchievement({ entryId, entryTitle })
    setAchievementMode(hasExisting ? 'existing' : 'new')
    setExistingSearch('')
    setSelectedExistingIds(new Set())
    setAchievementText('')
    setAchievementSkills('')
  }

  function openEditAchievement(entryId: string, entryTitle: string, item: Experience) {
    setEditingAchievement({ entryId, entryTitle, item })
    setAchievementMode('new')
    setAchievementText(item.text)
    setAchievementSkills(item.skills.join(', '))
  }

  function toggleExistingAchievement(id: string) {
    setSelectedExistingIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleLinkExistingAchievements(event: FormEvent) {
    event.preventDefault()
    if (!editingAchievement || selectedExistingIds.size === 0) return
    setSavingAchievement(true)
    setNotice('')
    const ids = [...selectedExistingIds]
    try {
      await onUpdateDocument((current) => {
        let next = current
        for (const id of ids) next = linkExperienceToEntry(next, id, editingAchievement.entryId)
        return next
      })
      setNotice(ids.length === 1 ? 'Logro vinculado.' : `${ids.length} logros vinculados.`)
      setEditingAchievement(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos vincular los logros.')
    } finally {
      setSavingAchievement(false)
    }
  }

  async function handleSaveAchievement(event: FormEvent) {
    event.preventDefault()
    if (!editingAchievement || !achievementText.trim()) return
    setSavingAchievement(true)
    setNotice('')
    const seen = new Set<string>()
    const skills = achievementSkills
      .split(',')
      .map((s) => s.trim())
      .filter((s) => {
        if (!s) return false
        const key = fold(s)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    try {
      await onUpdateDocument((current) =>
        saveExperience(current, {
          ...(editingAchievement.item
            ? { id: editingAchievement.item.id }
            : { level: 2, entryId: editingAchievement.entryId }),
          text: achievementText.trim(),
          skills,
        }).document,
      )
      setNotice(editingAchievement.item ? 'Logro actualizado.' : 'Logro agregado a tu Master.')
      setEditingAchievement(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos guardar el logro.')
    } finally {
      setSavingAchievement(false)
    }
  }

  async function handleUnlinkAchievement(id: string, entryId: string) {
    setSavingAchievement(true)
    setNotice('')
    try {
      await onUpdateDocument((current) => unlinkExperienceFromEntry(current, id, entryId))
      setNotice('Logro quitado de esta experiencia.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos quitar el logro.')
    } finally {
      setSavingAchievement(false)
    }
  }

  async function handleDeleteAchievement(id: string) {
    setSavingAchievement(true)
    setNotice('')
    try {
      await onUpdateDocument((current) => deleteExperiences(current, [id]))
      setNotice('Logro eliminado del Master.')
      if (editingAchievement?.item?.id === id) setEditingAchievement(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos eliminar el logro.')
    } finally {
      setSavingAchievement(false)
    }
  }

  async function handleDropRow(sectionId: string, targetEntryId: string) {
    if (!dragState || dragState.sectionId !== sectionId || dragState.entryId === targetEntryId) {
      setDragState(null)
      setDragOverId(null)
      return
    }
    const draggedId = dragState.entryId
    setDragState(null)
    setDragOverId(null)
    await onUpdateDocument((current) => reorderSectionEntries(current, sectionId, draggedId, targetEntryId))
  }

  function resolvedTargetEntryId(item: Experience): string {
    if (item.id in targetByPendingId) return targetByPendingId[item.id]
    if (item.entryId && entryIds.has(item.entryId)) return item.entryId
    return entries[0]?.entry.id ?? ''
  }

  async function acceptPendingWithTarget(item: Experience) {
    const targetEntryId = resolvedTargetEntryId(item)
    setBusyId(item.id)
    setNotice('')
    try {
      await onUpdateDocument((current) =>
        saveExperience(current, {
          id: item.id,
          entryId: targetEntryId,
          level: 2,
          extra: {
            ...(item.extra ?? {}),
            reviewStatus: 'approved',
            reviewedAt: new Date().toISOString(),
          },
        }).document,
      )
      setNotice(
        targetEntryId && entryLabelById.has(targetEntryId)
          ? `Incluido en ${entryLabelById.get(targetEntryId)}.`
          : 'Novedad incorporada a tu Master.',
      )
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos guardar el cambio.')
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
          const targetEntryId = resolvedTargetEntryId(item)
          next = saveExperience(next, {
            id: item.id,
            entryId: targetEntryId,
            level: 2,
            extra: {
              ...(item.extra ?? {}),
              reviewStatus: 'approved',
              reviewedAt: nowIso,
            },
          }).document
        }
        return next
      })
      setNotice('Novedades incorporadas a tu Master CV.')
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
    const samples: { text: string; skills: string[]; entryId: string }[] = [
      {
        text: 'Diseñé e integré endpoints REST con validación de esquemas y tests de integración.',
        skills: ['REST APIs', 'TypeScript', 'Testing'],
        entryId: firstEntryId,
      },
      {
        text: 'Implementé automatizaciones con MCP para mantener sincronizado el perfil profesional desde conversaciones.',
        skills: ['MCP', 'Automatización', 'Node.js'],
        entryId: secondEntryId,
      },
      {
        text: 'Mejoré la observabilidad de servicios en producción con métricas de latencia y alertas.',
        skills: ['Observability', 'Cloud'],
        entryId: firstEntryId,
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
              source: 'chat',
            },
          }).document
        }
        return next
      })
      setNotice('Cargamos 3 novedades de ejemplo para que pruebes asignarlas e incluirlas.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos cargar los ejemplos.')
    } finally {
      setBusyId('')
    }
  }

  const entryLabelById = useMemo(
    () => new Map(entries.map((item) => [item.entry.id, item.title])),
    [entries],
  )

  const historyFeed = useMemo(() => {
    type HistoryEntry = {
      id: string
      at: string
      kind: 'cv' | 'application' | 'master' | 'milestone'
      title: string
      detail?: string
      badge?: string
      to?: ReaderRoute
    }
    const items: HistoryEntry[] = []

    for (const cv of doc.cvs) {
      cv.versions.forEach((version, index) => {
        if (!version.createdAt) return
        items.push({
          id: `cv:${cv.id}:${version.id}`,
          at: version.createdAt,
          kind: 'cv',
          title: `${cv.title} · v${index + 1}`,
          detail: [cv.company, cv.position].filter(Boolean).join(' · ') || 'Instancia de CV generada',
          badge: version.snapshot.placeholder ? 'Borrador' : 'CV generado',
          to: { view: 'cvs', cvId: cv.id, versionId: version.id },
        })
      })
    }

    for (const app of doc.applications) {
      for (const event of app.events) {
        if (!event.at) continue
        items.push({
          id: `app:${app.id}:${event.id}`,
          at: event.at,
          kind: 'application',
          title: `${app.company} · ${app.title}`,
          detail: event.text || eventKindLabel(event.kind),
          badge: eventKindLabel(event.kind),
          to: { view: 'applications', applicationId: app.id },
        })
      }
    }

    for (const exp of doc.bank) {
      const st = reviewStatus(exp)
      const isReviewed = exp.extra?.reviewStatus === 'approved' || exp.extra?.reviewStatus === 'dismissed'
      if (!isReviewed) continue
      const ts =
        (typeof exp.extra?.reviewedAt === 'string' && exp.extra.reviewedAt) ||
        (typeof exp.extra?.updatedAt === 'string' && exp.extra.updatedAt) ||
        (typeof exp.extra?.createdAt === 'string' && exp.extra.createdAt) ||
        ''
      items.push({
        id: `bank:${exp.id}`,
        at: ts,
        kind: 'master',
        title: exp.text,
        detail: [
          exp.entryId ? entryLabelById.get(exp.entryId) : undefined,
          exp.skills.length > 0 ? exp.skills.slice(0, 4).join(', ') : undefined,
        ]
          .filter(Boolean)
          .join(' · '),
        badge: st === 'approved' ? 'Aceptado en Master' : 'Descartado',
      })
    }

    if (typeof doc.profile.extra?.assistantVerifiedAt === 'string') {
      items.push({
        id: 'milestone:assistant',
        at: doc.profile.extra.assistantVerifiedAt,
        kind: 'milestone',
        title: 'Asistente MCP conectado y verificado',
        detail: 'ChatGPT / Claude autorizado para actualizar tu perfil',
        badge: 'Conexión',
      })
    }

    if (status.completedAt) {
      items.push({
        id: 'milestone:onboarding',
        at: status.completedAt,
        kind: 'milestone',
        title: 'Onboarding completado',
        detail: `${entries.length} experiencias y ${approved.length} logros en tu base`,
        badge: 'Perfil',
      })
    }

    return items.sort((a, b) => b.at.localeCompare(a.at))
  }, [doc, entryLabelById, status.completedAt, entries.length, approved.length])

  const showControls = entries.length + approved.length >= 2 || topSkills.length > 0

  return (
    <main className="reader-page master-page" id="reader-content" tabIndex={-1}>
      <header className="master-topbar">
        <div className="master-topbar-title">
          <CompanionGlyph size={34} hasAlert={pending.length > 0} />
          <div>
            <h1>Mi Perfil</h1>
            <span className="master-topbar-sub">
              {doc.cvs.length > 0 ? (
                <>
                  Master CV y novedades ·{' '}
                  <ReaderLink to={{ view: 'cvs' }} navigate={navigate}>
                    {doc.cvs.length} {doc.cvs.length === 1 ? 'instancia' : 'instancias'} →
                  </ReaderLink>
                </>
              ) : (
                'Tu Master CV y el historial de cambios'
              )}
            </span>
          </div>
        </div>

        <div className="master-topbar-actions">
          <AssistantRequest
            label="Crear CV para un aviso"
            assistant={assistant}
            prompt={prompts.buildCv}
          />
        </div>
      </header>

      {/* Top: compact status bar pointing to Novedades view when pending items exist */}
      {pending.length > 0 ? (
        <div className="master-chat-inbox-idle is-pending" role="status">
          <span className="reader-dot is-live" aria-hidden="true" />
          <span>
            <strong>
              {pending.length} {pending.length === 1 ? 'novedad pendiente' : 'novedades pendientes'}
            </strong>{' '}
            · Revisalas y elegí en qué experiencia incluirlas.
          </span>
          <button type="button" className="reader-button is-primary" onClick={() => navigate({ view: 'updates' })}>
            Ir a Novedades ({pending.length})
          </button>
        </div>
      ) : (
        <div className="master-chat-inbox-idle" role="status">
          <span className="reader-dot is-live" aria-hidden="true" />
          <span>
            <strong>Master al día</strong> · Las nuevas habilidades o logros de tus chats aparecen en{' '}
            <ReaderLink to={{ view: 'updates' }} navigate={navigate}>
              Novedades
            </ReaderLink>
            .
          </span>
        </div>
      )}

      <div className="profile-tabs" role="tablist" aria-label="Secciones de Mi Perfil">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'master'}
          className={tab === 'master' ? 'profile-tab is-active' : 'profile-tab'}
          onClick={() => setTab('master')}
        >
          <WorkspaceIcon name="career" size={15} />
          <span>Master CV</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'history'}
          className={tab === 'history' ? 'profile-tab is-active' : 'profile-tab'}
          onClick={() => setTab('history')}
        >
          <WorkspaceIcon name="history" size={15} />
          <span>Historial</span>
        </button>
      </div>

      {notice ? (
        <p className="master-notice" role="status">
          {notice}
        </p>
      ) : null}

      {tab === 'master' ? (
        <>
          {/* Subtle Notion / Linear-style inline filter bar */}
          {showControls ? (
            <div className="master-filter-bar">
              <input
                className="master-filter-input"
                type="search"
                aria-label="Filtrar mi Master"
                placeholder="Filtrar…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {topSkills.length > 0 ? (
                <select
                  className={activeSkill ? 'master-filter-select is-active' : 'master-filter-select'}
                  aria-label="Filtrar por habilidad"
                  value={activeSkill}
                  onChange={(event) => setActiveSkill(event.target.value)}
                >
                  <option value="">Habilidad: Todas</option>
                  {topSkills.map((skill) => (
                    <option key={skill} value={skill}>
                      {skill}
                    </option>
                  ))}
                </select>
              ) : null}
              {query || activeSkill ? (
                <button
                  type="button"
                  className="master-filter-clear"
                  onClick={() => {
                    setQuery('')
                    setActiveSkill('')
                  }}
                >
                  × Limpiar
                </button>
              ) : null}
            </div>
          ) : null}

      {/* The Grand Interactive Master CV Document */}
      <article className="master-sheet" aria-label="Documento CV Master">
        {/* Interactive Identity & Links Header */}
        <header className="master-sheet-head">
          {editingHeader ? (
            <form className="master-head-editor" onSubmit={(event) => void saveHeaderEditor(event)}>
              <div className="master-editor-grid">
                <label>
                  <span>Nombre</span>
                  <input
                    type="text"
                    autoFocus
                    placeholder="Tu nombre y apellido"
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    placeholder="vos@email.com"
                    value={draftEmail}
                    onChange={(event) => setDraftEmail(event.target.value)}
                  />
                </label>
                <label>
                  <span>Ubicación</span>
                  <input
                    type="text"
                    placeholder="Ciudad, país"
                    value={draftLocation}
                    onChange={(event) => setDraftLocation(event.target.value)}
                  />
                </label>
                <label>
                  <span>Sumar enlace</span>
                  <input
                    type="text"
                    placeholder="linkedin.com/in/... o tuportfolio.com"
                    value={newLink}
                    onChange={(event) => setNewLink(event.target.value)}
                  />
                </label>
              </div>

              {profileLinks.length > 0 ? (
                <div className="master-editor-links">
                  {profileLinks.map((field) => (
                    <span key={field.id} className="master-editor-chip">
                      <strong>{field.label}</strong>
                      <span>{field.value.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')}</span>
                      <button
                        type="button"
                        aria-label={`Quitar ${field.label}`}
                        disabled={savingHeader}
                        onClick={() => void removeProfileField(field.label)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="master-editor-actions">
                <button type="submit" className="reader-button is-primary" disabled={savingHeader}>
                  {savingHeader ? 'Guardando…' : 'Guardar'}
                </button>
                <button type="button" className="reader-button" onClick={() => setEditingHeader(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="master-sheet-identity">
                <h2 className={!doc.profile.name.trim() ? 'is-empty' : undefined}>
                  {doc.profile.name.trim() || 'Tu nombre'}
                </h2>
                {profileFields.length > 0 ? (
                  <div className="master-sheet-contact">
                    {profileFields.map((field) => {
                      const href = field.kind === 'link' ? safeExternalUrl(field.value) : undefined
                      const label =
                        field.kind === 'link'
                          ? field.value.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
                          : field.value
                      return href ? (
                        <a key={field.id} href={href} target="_blank" rel="noreferrer">
                          {label}
                        </a>
                      ) : (
                        <span key={field.id}>{label}</span>
                      )
                    })}
                  </div>
                ) : (
                  <button type="button" className="master-inline-prompt" onClick={openHeaderEditor}>
                    + Sumar contacto y enlaces
                  </button>
                )}
              </div>

              <div className="master-head-tools">
                <button type="button" className="master-quiet-btn" onClick={openHeaderEditor}>
                  Editar datos
                </button>
                <ReaderLink to={{ view: 'onboarding' }} navigate={navigate} className="master-quiet-btn">
                  Importar
                </ReaderLink>
              </div>
            </>
          )}
        </header>

        {/* Full-length CV Sections in table format */}
        {sectionOrder.length > 0 ? (
          sectionOrder.map((sectionId) => {
            const group = visibleEntries.filter((item) => item.sectionId === sectionId)
            const sectionName = group[0]?.sectionName ?? ''
            return (
              <section key={sectionId} className="master-section" aria-label={sectionName}>
                <div className="master-section-head">
                  <h3>{sectionName}</h3>
                  <button
                    type="button"
                    className="master-quiet-btn"
                    onClick={() => openAddEntryModal(sectionId, sectionName)}
                  >
                    + Agregar
                  </button>
                </div>

                <div className="hub-table-wrap">
                  <table className="hub-table master-table">
                    <thead>
                      <tr>
                        <th scope="col">Puesto / Entrada</th>
                        <th scope="col">Período</th>
                        <th scope="col" className="master-col-summary">Logros y habilidades</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.map(({ entry, title, dates, linked }) => {
                        const rolePending = pendingByEntry.get(entry.id) ?? []
                        const linkHref = safeExternalUrl(entry.url)
                        const isDragging = dragState?.sectionId === sectionId && dragState.entryId === entry.id
                        const isDragOver = dragState?.sectionId === sectionId && dragOverId === entry.id && dragState.entryId !== entry.id
                        const isExpanded = expandedEntries.has(entry.id)
                        const entrySkills: string[] = []
                        const seenSkills = new Set<string>()
                        for (const item of linked) {
                          for (const raw of item.skills) {
                            const skill = raw.trim()
                            if (!skill) continue
                            const key = fold(skill)
                            if (seenSkills.has(key)) continue
                            seenSkills.add(key)
                            entrySkills.push(skill)
                          }
                        }
                        return (
                          <Fragment key={entry.id}>
                            <tr
                              className={[
                                'master-table-row',
                                'is-clickable',
                                isExpanded ? 'is-expanded' : '',
                                isDragging ? 'is-dragging' : '',
                                isDragOver ? 'is-drag-over' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              draggable
                              aria-expanded={isExpanded}
                              tabIndex={0}
                              onClick={() => toggleEntryExpanded(entry.id)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault()
                                  toggleEntryExpanded(entry.id)
                                }
                              }}
                              onDragStart={(event) => {
                                setDragState({ sectionId, entryId: entry.id })
                                event.dataTransfer.effectAllowed = 'move'
                                event.dataTransfer.setData('text/plain', entry.id)
                              }}
                              onDragOver={(event) => {
                                if (!dragState || dragState.sectionId !== sectionId) return
                                event.preventDefault()
                                event.dataTransfer.dropEffect = 'move'
                                if (dragOverId !== entry.id) setDragOverId(entry.id)
                              }}
                              onDrop={(event) => {
                                event.preventDefault()
                                void handleDropRow(sectionId, entry.id)
                              }}
                              onDragEnd={() => {
                                setDragState(null)
                                setDragOverId(null)
                              }}
                            >
                              <td className="master-cell-entry">
                                <div className="master-entry-headline">
                                  <span className="master-row-chevron" aria-hidden="true">
                                    {isExpanded ? '▾' : '▸'}
                                  </span>
                                  <div>
                                    <strong>{title}</strong>
                                    {entry.subtitle.trim() && entry.subtitle.trim() !== title ? (
                                      <span className="master-entry-org">{entry.subtitle}</span>
                                    ) : null}
                                  </div>
                                </div>
                              </td>
                              <td className="master-cell-dates">
                                {dates ? <time>{dates}</time> : <span className="hub-match-empty">—</span>}
                                {entry.location ? <small>{entry.location}</small> : null}
                              </td>
                              <td className="master-cell-summary">
                                <span className="master-summary-counts">
                                  {linked.length > 0
                                    ? `${linked.length} ${linked.length === 1 ? 'logro' : 'logros'}`
                                    : 'Sin logros'}
                                  {entrySkills.length > 0
                                    ? ` · ${entrySkills.length} ${entrySkills.length === 1 ? 'habilidad' : 'habilidades'}`
                                    : ''}
                                  {rolePending.length > 0 ? ` · +${rolePending.length} pendiente` : ''}
                                </span>
                              </td>
                            </tr>
                            {isExpanded ? (
                              <tr className="master-detail-row">
                                <td colSpan={3}>
                                  <div className="master-detail-panel">
                                    {entry.description && entry.description.trim() !== title ? (
                                      <p className="master-entry-desc">{entry.description}</p>
                                    ) : null}
                                    {linkHref ? (
                                      <a href={linkHref} target="_blank" rel="noreferrer" className="master-entry-url">
                                        {entry.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')} ↗
                                      </a>
                                    ) : null}

                                    <div className="master-detail-split">
                                      <div className="master-detail-group">
                                        <span className="master-detail-label">Work experiences</span>
                                        <ul className="master-work-stack" aria-label="Work experiences">
                                          {linked.map((item) => {
                                            const isExpSelected = selectedWorkExpId === item.id
                                            const isExpDragging = dragWorkExp?.entryId === entry.id && dragWorkExp.id === item.id
                                            const isExpDragOver = dragWorkExp?.entryId === entry.id && dragOverWorkExpId === item.id && dragWorkExp.id !== item.id
                                            return (
                                              <li
                                                key={item.id}
                                                className={[
                                                  'master-work-item',
                                                  isExpSelected ? 'is-selected' : '',
                                                  isExpDragging ? 'is-dragging' : '',
                                                  isExpDragOver ? 'is-drag-over' : '',
                                                ]
                                                  .filter(Boolean)
                                                  .join(' ')}
                                                draggable
                                                onDragStart={(event) => {
                                                  event.stopPropagation()
                                                  setDragWorkExp({ entryId: entry.id, id: item.id })
                                                  event.dataTransfer.effectAllowed = 'move'
                                                  event.dataTransfer.setData('text/plain', item.id)
                                                }}
                                                onDragOver={(event) => {
                                                  if (!dragWorkExp || dragWorkExp.entryId !== entry.id) return
                                                  event.preventDefault()
                                                  event.stopPropagation()
                                                  event.dataTransfer.dropEffect = 'move'
                                                  if (dragOverWorkExpId !== item.id) setDragOverWorkExpId(item.id)
                                                }}
                                                onDrop={(event) => {
                                                  event.preventDefault()
                                                  event.stopPropagation()
                                                  void handleDropWorkExp(entry.id, item.id)
                                                }}
                                                onDragEnd={(event) => {
                                                  event.stopPropagation()
                                                  setDragWorkExp(null)
                                                  setDragOverWorkExpId(null)
                                                }}
                                              >
                                                <button
                                                  type="button"
                                                  className="master-work-item-btn"
                                                  aria-pressed={isExpSelected}
                                                  onClick={() =>
                                                    setSelectedWorkExpId((prev) => (prev === item.id ? null : item.id))
                                                  }
                                                >
                                                  {item.text}
                                                </button>
                                                <div className="master-work-item-actions">
                                                  <button
                                                    type="button"
                                                    className="master-quiet-btn"
                                                    onClick={() => openEditAchievement(entry.id, title, item)}
                                                  >
                                                    Editar
                                                  </button>
                                                  <button
                                                    type="button"
                                                    className="master-quiet-btn is-danger"
                                                    aria-label={`Quitar: ${item.text}`}
                                                    disabled={savingAchievement}
                                                    onClick={() => void handleUnlinkAchievement(item.id, entry.id)}
                                                  >
                                                    ×
                                                  </button>
                                                </div>
                                              </li>
                                            )
                                          })}
                                        </ul>
                                        <div className="master-work-add-row">
                                          <button
                                            type="button"
                                            className="master-chip master-chip-add"
                                            onClick={() => openAddAchievement(entry.id, title)}
                                          >
                                            + Agregar work experience
                                          </button>
                                        </div>
                                      </div>

                                      <div className="master-detail-group master-detail-skills-col">
                                        <span className="master-detail-label">Habilidades</span>
                                        {entrySkills.length > 0 ? (
                                          <div className="master-chip-flow">
                                            {entrySkills.map((skill) => {
                                              const activeItem = linked.find((item) => item.id === selectedWorkExpId)
                                              const isLit = activeItem
                                                ? activeItem.skills.some((s) => fold(s) === fold(skill))
                                                : false
                                              const isFiltered = fold(activeSkill) === fold(skill)
                                              return (
                                                <button
                                                  key={skill}
                                                  type="button"
                                                  className={[
                                                    'master-chip',
                                                    isLit ? 'is-lit' : '',
                                                    isFiltered ? 'is-selected' : '',
                                                  ]
                                                    .filter(Boolean)
                                                    .join(' ')}
                                                  onClick={() => toggleSkill(skill)}
                                                >
                                                  {skill}
                                                </button>
                                              )
                                            })}
                                          </div>
                                        ) : (
                                          <span className="hub-match-empty">—</span>
                                        )}
                                      </div>
                                    </div>

                                    {rolePending.length > 0 ? (
                                      <ul className="master-pending-list" aria-label="Propuestas para este puesto">
                                        {rolePending.map((item) => (
                                          <li key={item.id} className="master-pending-card">
                                            <div>
                                              <span className="master-pending-badge">Nuevo desde tus chats</span>
                                              <p>{item.text}</p>
                                              {item.skills.length > 0 ? (
                                                <div className="master-inline-skills">
                                                  {item.skills.map((skill) => (
                                                    <span key={skill} className="master-chip is-pending">
                                                      + {skill}
                                                    </span>
                                                  ))}
                                                </div>
                                              ) : null}
                                            </div>
                                            <div className="master-pending-actions">
                                              <button
                                                type="button"
                                                className="reader-button is-primary"
                                                disabled={busyId === item.id}
                                                onClick={() => void decide(item, 'approved')}
                                              >
                                                Aprobar
                                              </button>
                                              <button
                                                type="button"
                                                className="reader-button"
                                                disabled={busyId === item.id}
                                                onClick={() => void decide(item, 'dismissed')}
                                              >
                                                Descartar
                                              </button>
                                            </div>
                                          </li>
                                        ))}
                                      </ul>
                                    ) : null}

                                    <div className="master-entry-hover-action">
                                      <AssistantRequest
                                        label="Enriquecer con asistente"
                                        assistant={assistant}
                                        prompt={`Revisemos ${title} (section_id=${sectionId}, entry_id=${entry.id}). Consultá mis datos y proponé para revisión los logros y habilidades que surjan de nuestra conversación.`}
                                      />
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          })
        ) : query || activeSkill ? (
          <div className="master-empty-inline">
            <p>Sin coincidencias para ese filtro.</p>
            <button
              type="button"
              className="reader-button"
              onClick={() => {
                setQuery('')
                setActiveSkill('')
              }}
            >
              Mostrar todo
            </button>
          </div>
        ) : (
          <EmptyState icon="career" title="Tu recorrido aparecerá acá">
            <p>Importá tu LinkedIn, un CV anterior o conversá con tu asistente para empezar.</p>
            <ReaderLink to={{ view: 'onboarding' }} navigate={navigate} className="reader-button is-primary">
              Importar experiencia →
            </ReaderLink>
          </EmptyState>
        )}

        {/* Quiet editorial colophon recording onboarding & Master milestones */}
        <footer className="master-sheet-foot" aria-label="Estado de tu Master">
          <div className="master-foot-summary">
            {status.finished ? (
              <span className="master-foot-done">
                ✓ {status.completedAt ? `Onboarding completado el ${formatDay(status.completedAt)}` : 'Onboarding completado'}
              </span>
            ) : (
              <ReaderLink to={{ view: 'onboarding' }} navigate={navigate}>
                Completar onboarding →
              </ReaderLink>
            )}
            <span>·</span>
            <span>
              {entries.length} {entries.length === 1 ? 'experiencia' : 'experiencias'}
            </span>
            <span>·</span>
            <span>
              {approved.length} {approved.length === 1 ? 'logro' : 'logros'}
            </span>
            {doc.cvs.length > 0 ? (
              <>
                <span>·</span>
                <ReaderLink to={{ view: 'cvs' }} navigate={navigate}>
                  {doc.cvs.length} {doc.cvs.length === 1 ? 'instancia' : 'instancias'}
                </ReaderLink>
              </>
            ) : null}
          </div>
        </footer>
      </article>
        </>
      ) : (
        <div className="profile-history-layout" role="tabpanel" aria-label="Novedades e historial">
          <section className="profile-history-card">
            <header className="profile-history-head">
              <div>
                <h2>Novedades detectadas en tus chats</h2>
                <p>Elegí en qué experiencia incluir cada logro o habilidad detectada y aceptala para mantener tu Master actualizado.</p>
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
            </header>

            {pending.length > 0 ? (
              <ul className="novedades-list" aria-label="Novedades pendientes">
                {pending.map((item) => {
                  const selectedTarget = resolvedTargetEntryId(item)
                  const detectedAt = typeof item.extra?.detectedAt === 'string' ? item.extra.detectedAt : ''
                  return (
                    <li key={item.id} className="novedad-card">
                      <div className="novedad-card-main">
                        <div className="novedad-card-meta">
                          <span className="novedad-badge">Detectado en chat</span>
                          {detectedAt ? <time dateTime={detectedAt}>{formatDay(detectedAt)}</time> : null}
                        </div>
                        <p className="novedad-text">{item.text}</p>
                        {item.skills.length > 0 ? (
                          <div className="master-chip-flow">
                            {item.skills.map((skill) => (
                              <span key={skill} className="master-chip is-pending">
                                + {skill}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className="novedad-card-controls">
                        <label className="novedad-target">
                          <span>Incluir en experiencia</span>
                          <select
                            className="master-filter-select is-active"
                            value={selectedTarget}
                            disabled={busyId !== ''}
                            onChange={(event) =>
                              setTargetByPendingId((prev) => ({
                                ...prev,
                                [item.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">General (sin experiencia)</option>
                            {entries.map((entryItem) => (
                              <option key={entryItem.entry.id} value={entryItem.entry.id}>
                                {entryItem.title}
                                {entryItem.entry.subtitle.trim() && entryItem.entry.subtitle.trim() !== entryItem.title
                                  ? ` · ${entryItem.entry.subtitle}`
                                  : ''}
                                {entryItem.dates ? ` (${entryItem.dates})` : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="novedad-actions">
                          <button
                            type="button"
                            className="reader-button is-primary"
                            disabled={busyId !== ''}
                            onClick={() => void acceptPendingWithTarget(item)}
                          >
                            {busyId === item.id ? 'Guardando…' : 'Aceptar e incluir'}
                          </button>
                          <button
                            type="button"
                            className="reader-button"
                            disabled={busyId !== ''}
                            onClick={() => void decide(item, 'dismissed')}
                          >
                            Descartar
                          </button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="novedades-empty">
                <p className="profile-history-empty">
                  No tenés novedades pendientes. Cuando menciones nuevos logros o habilidades en ChatGPT o Claude, aparecerán acá para que elijas en qué experiencia incluirlos.
                </p>
              </div>
            )}
          </section>

          <section className="profile-history-card">
            <header className="profile-history-head">
              <div>
                <h2>Historial de cambios</h2>
                <p>Registro cronológico de cambios en tu Master CV, instancias generadas y movimientos de tus búsquedas.</p>
              </div>
              <span className="profile-history-count">{historyFeed.length} {historyFeed.length === 1 ? 'registro' : 'registros'}</span>
            </header>

            {historyFeed.length > 0 ? (
              <div className="hub-table-wrap">
                <table className="hub-table">
                  <thead>
                    <tr>
                      <th scope="col">Cambio</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Detalle</th>
                      <th scope="col">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyFeed.map((item) => (
                      <tr key={item.id}>
                        <td>
                          {item.to ? (
                            <ReaderLink to={item.to} navigate={navigate} className="profile-timeline-title">
                              {item.title}
                            </ReaderLink>
                          ) : (
                            <strong className="profile-timeline-title">{item.title}</strong>
                          )}
                        </td>
                        <td>
                          {item.badge ? <span className="profile-timeline-badge">{item.badge}</span> : '—'}
                        </td>
                        <td className="hub-muted-date">{item.detail || '—'}</td>
                        <td className="hub-cell-date hub-muted-date">
                          {item.at ? <time dateTime={item.at}>{formatDateTime(item.at)}</time> : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="profile-history-empty">
                Todavía no hay cambios registrados en tu historial.
              </p>
            )}
          </section>
        </div>
      )}

      {addingToSection ? (
        <ReaderDialog
          title={`Agregar a ${addingToSection.name}`}
          onClose={() => setAddingToSection(null)}
        >
          <form className="master-add-dialog-form" onSubmit={(event) => void handleSaveNewEntry(event)}>
            <label>
              <span>Título / Puesto *</span>
              <input
                type="text"
                autoFocus
                required
                placeholder="Ej: Product Designer, Lic. en Sistemas, Proyecto X"
                value={newEntryTitle}
                onChange={(event) => setNewEntryTitle(event.target.value)}
              />
            </label>
            <label>
              <span>Empresa / Institución / Subtítulo</span>
              <input
                type="text"
                placeholder="Ej: Acme Corp, UBA"
                value={newEntrySubtitle}
                onChange={(event) => setNewEntrySubtitle(event.target.value)}
              />
            </label>
            <div className="master-add-dialog-row">
              <label>
                <span>Inicio</span>
                <input
                  type="text"
                  placeholder="Ej: 2023"
                  value={newEntryStart}
                  onChange={(event) => setNewEntryStart(event.target.value)}
                />
              </label>
              <label>
                <span>Fin</span>
                <input
                  type="text"
                  placeholder="Ej: Actualidad"
                  value={newEntryEnd}
                  onChange={(event) => setNewEntryEnd(event.target.value)}
                />
              </label>
            </div>
            <label>
              <span>Ubicación</span>
              <input
                type="text"
                placeholder="Ej: Remoto · Buenos Aires"
                value={newEntryLocation}
                onChange={(event) => setNewEntryLocation(event.target.value)}
              />
            </label>
            <label>
              <span>Descripción breve</span>
              <textarea
                rows={3}
                placeholder="Resumen de responsabilidades o foco principal…"
                value={newEntryDescription}
                onChange={(event) => setNewEntryDescription(event.target.value)}
              />
            </label>
            <label>
              <span>Enlace (opcional)</span>
              <input
                type="url"
                placeholder="https://..."
                value={newEntryUrl}
                onChange={(event) => setNewEntryUrl(event.target.value)}
              />
            </label>
            <div className="reader-actions">
              <button type="submit" className="reader-button is-primary" disabled={savingEntry || !newEntryTitle.trim()}>
                {savingEntry ? 'Guardando…' : 'Guardar'}
              </button>
              <button type="button" className="reader-button" onClick={() => setAddingToSection(null)}>
                Cancelar
              </button>
            </div>
          </form>
        </ReaderDialog>
      ) : null}

      {editingAchievement ? (
        <ReaderDialog
          title={
            editingAchievement.item
              ? `Editar logro · ${editingAchievement.entryTitle}`
              : `Agregar logro · ${editingAchievement.entryTitle}`
          }
          onClose={() => { if (!savingAchievement) setEditingAchievement(null) }}
        >
          {!editingAchievement.item ? (
            <div className="master-picker-tabs" role="tablist" aria-label="Modo para agregar logro">
              <button
                type="button"
                role="tab"
                aria-selected={achievementMode === 'existing'}
                className={achievementMode === 'existing' ? 'master-picker-tab is-active' : 'master-picker-tab'}
                onClick={() => setAchievementMode('existing')}
              >
                Seleccionar existente
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={achievementMode === 'new'}
                className={achievementMode === 'new' ? 'master-picker-tab is-active' : 'master-picker-tab'}
                onClick={() => setAchievementMode('new')}
              >
                Crear nuevo
              </button>
            </div>
          ) : null}

          {!editingAchievement.item && achievementMode === 'existing' ? (
            <form className="master-add-dialog-form" onSubmit={(event) => void handleLinkExistingAchievements(event)}>
              <input
                type="search"
                className="master-picker-search"
                aria-label="Buscar logro existente"
                placeholder="Buscar logros de tu Master…"
                value={existingSearch}
                onChange={(event) => setExistingSearch(event.target.value)}
              />
              {linkableAchievements.length > 0 ? (
                <ul className="master-picker-list" aria-label="Logros disponibles para vincular">
                  {linkableAchievements.map((item) => {
                    const checked = selectedExistingIds.has(item.id)
                    return (
                      <li key={item.id}>
                        <label className={checked ? 'master-picker-item is-checked' : 'master-picker-item'}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleExistingAchievement(item.id)}
                          />
                          <div>
                            <span>{item.text}</span>
                            {item.skills.length > 0 ? (
                              <small>{item.skills.join(' · ')}</small>
                            ) : null}
                          </div>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="reader-muted">
                  {existingSearch.trim()
                    ? 'No hay logros que coincidan con esa búsqueda.'
                    : 'No tenés otros logros disponibles para vincular acá. Creá uno nuevo.'}
                </p>
              )}
              <div className="reader-actions">
                <button
                  type="submit"
                  className="reader-button is-primary"
                  disabled={savingAchievement || selectedExistingIds.size === 0}
                >
                  {savingAchievement ? 'Vinculando…' : `Vincular (${selectedExistingIds.size})`}
                </button>
                <button
                  type="button"
                  className="reader-button"
                  disabled={savingAchievement}
                  onClick={() => setEditingAchievement(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <form className="master-add-dialog-form" onSubmit={(event) => void handleSaveAchievement(event)}>
              <label>
                <span>Logro *</span>
                <textarea
                  rows={3}
                  autoFocus
                  required
                  placeholder="Ej: Crear APIs REST, liderar migración a TypeScript…"
                  value={achievementText}
                  onChange={(event) => setAchievementText(event.target.value)}
                />
              </label>
              <label>
                <span>Habilidades (separadas por coma)</span>
                <input
                  type="text"
                  placeholder="Ej: TypeScript, REST APIs, PostgreSQL"
                  value={achievementSkills}
                  onChange={(event) => setAchievementSkills(event.target.value)}
                />
              </label>
              <div className="reader-actions">
                <button
                  type="submit"
                  className="reader-button is-primary"
                  disabled={savingAchievement || !achievementText.trim()}
                >
                  {savingAchievement ? 'Guardando…' : 'Guardar'}
                </button>
                {editingAchievement.item ? (
                  <button
                    type="button"
                    className="reader-button is-danger"
                    disabled={savingAchievement}
                    onClick={() => void handleDeleteAchievement(editingAchievement.item!.id)}
                  >
                    Eliminar del Master
                  </button>
                ) : null}
                <button
                  type="button"
                  className="reader-button"
                  disabled={savingAchievement}
                  onClick={() => setEditingAchievement(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </ReaderDialog>
      ) : null}
    </main>
  )
}
