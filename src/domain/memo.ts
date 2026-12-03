/**
 * The Memo: a running record of the user's professional life, fed by what they tell their
 * assistant (a book they are writing, a side project, a course, an achievement at work…).
 *
 * Each memo entry is one fact, kept in the user's words, plus where it was filed: a section
 * (created when the fact needs one, like "Intereses" or "Publicaciones"), an entry of that
 * section (the book, the project, the role) and, for achievements, an experience CVs can use.
 * Private life is not memo material: `privacyCheck` refuses the obvious cases, the assistant's
 * instructions cover the rest.
 */
import { findSection, saveEntry, saveExperience, sectionsView, updateProfileInfo, type EntryInput } from './content'
import { experienceHasEntry, type Experience } from './experiences'
import { readExtra, withExtra, type Extra } from './extra'
import type { ResumeDocument, SectionEntry } from './model'

export type MemoKind =
  | 'achievement'
  | 'project'
  | 'interest'
  | 'learning'
  | 'role'
  | 'education'
  | 'skill'
  | 'goal'
  | 'milestone'
  | 'note'

/** Every kind, with what it is for: the assistant reads these hints. */
export const memoKinds: { kind: MemoKind; label: string; hint: string }[] = [
  { kind: 'achievement', label: 'Logro', hint: 'something they did with a result (a CV bullet): needs the role, project or entry where it happened' },
  { kind: 'project', label: 'Proyecto', hint: 'a side project, a book, a podcast, an app, open source, a startup: filed as an entry of "Proyectos personales" (or a section that fits better, like "Publicaciones")' },
  { kind: 'interest', label: 'Interés', hint: 'a lasting interest that says something about them professionally (chess, marathons, photography, climate tech): filed under "Intereses"' },
  { kind: 'learning', label: 'Aprendizaje', hint: 'a course, a certification, a technology they are learning: filed under "Cursos" or "Certificaciones" when it has a name' },
  { kind: 'role', label: 'Trabajo', hint: 'a job or role: title = role, subtitle = company, in "experience"' },
  { kind: 'education', label: 'Estudio', hint: 'a degree or school: title = degree, subtitle = school, in "education"' },
  { kind: 'skill', label: 'Habilidad', hint: 'a skill or tool they use: kept in the Memo; ask for an achievement that shows it so CVs can back it' },
  { kind: 'goal', label: 'Objetivo', hint: 'what they are looking for (roles, seniority, modality, salary range, industries): kept in the profile' },
  { kind: 'milestone', label: 'Hito', hint: 'a moment: a promotion, a launch, finishing a book, a talk given; update the entry it belongs to' },
  { kind: 'note', label: 'Nota', hint: 'anything else worth remembering about their career' },
]

const kindSet = new Set<string>(memoKinds.map((item) => item.kind))

export type MemoStatus = 'saved' | 'pending' | 'dismissed'

/** Where a fact ended up. */
export type MemoLink = { type: 'section' | 'entry' | 'experience' | 'profile'; id: string; label: string }

export type MemoEntry = {
  id: string
  /** When it was told (ISO). */
  at: string
  /** When it happened, as told: "2026-11", "2024", "" unknown. */
  happenedOn: string
  kind: MemoKind | string
  /** The fact, one or two sentences, in the user's language. */
  text: string
  /** Who brought it in: chatgpt, claude, gemini, web… */
  source: string
  /** Short label of the conversation or material it came from. */
  context: string
  status: MemoStatus
  filed: MemoLink[]
  extra?: Extra
}

/** What the assistant sends for one fact. */
export type MemoInput = {
  text: string
  kind?: string
  happenedOn?: string
  /** Section id or name. A name no section has creates it ("Intereses", "Publicaciones"…). */
  section?: string
  /** The entry the fact belongs to: matched by id, or by title (and subtitle) inside the section; created otherwise. */
  entry?: EntryInput
  /** The CV bullet when the fact is an achievement (action + what + result). */
  achievement?: string
  skills?: string[]
  /** Goals and preferences: profile extra keys (target_roles, modality, salary_expectation…). */
  profile?: Record<string, string>
}

export type RememberOptions = {
  /** The user said yes (or asked to save it): file it now. Otherwise it waits in the Memo as pending. */
  confirmed: boolean
  source?: string
  context?: string
  now?: Date
}

export type RememberedItem = {
  memo_id: string
  text: string
  status: MemoStatus | 'already_in_memo'
  filed: MemoLink[]
  created: string[]
}

export type SkippedItem = { text: string; reason: string }

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export function readMemo(value: unknown): MemoEntry[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((raw) => {
    if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.text !== 'string') return []
    const entry: MemoEntry = {
      id: raw.id,
      at: typeof raw.at === 'string' ? raw.at : new Date(0).toISOString(),
      happenedOn: typeof raw.happenedOn === 'string' ? raw.happenedOn : '',
      kind: typeof raw.kind === 'string' && raw.kind ? raw.kind : 'note',
      text: raw.text,
      source: typeof raw.source === 'string' ? raw.source : '',
      context: typeof raw.context === 'string' ? raw.context : '',
      status: raw.status === 'pending' || raw.status === 'dismissed' ? raw.status : 'saved',
      filed: Array.isArray(raw.filed) ? raw.filed.filter(isMemoLink) : [],
    }
    return [withExtra(entry, readExtra(raw, ['id', 'at', 'happenedOn', 'kind', 'text', 'source', 'context', 'status', 'filed']))]
  })
}

/** Newest first. */
export function memoTimeline(memo: MemoEntry[]): MemoEntry[] {
  return [...memo].sort((a, b) => b.at.localeCompare(a.at))
}

export function pendingMemo(memo: MemoEntry[]): MemoEntry[] {
  return memoTimeline(memo).filter((entry) => entry.status === 'pending')
}

export function kindLabel(kind: string): string {
  return memoKinds.find((item) => item.kind === kind)?.label ?? kind
}

// ---------------------------------------------------------------------------
// Privacy
// ---------------------------------------------------------------------------

/**
 * Private life is not memo material. These patterns catch the clear cases (the user's own health,
 * beliefs, orientation, relationships, legal or money trouble, ids and secrets). Professional
 * facts about those fields are fine ("Lideré la app de turnos de un hospital").
 */
const privatePatterns: { reason: string; pattern: RegExp }[] = [
  {
    reason: 'health',
    pattern:
      /\b(me (diagnosticaron|operaron|internaron)|tengo (depresi|ansiedad|c[aá]ncer|diabetes|vih|hiv|tdah|adhd|bipolar|un tumor|una enfermedad)|estoy (embarazada|en tratamiento|con licencia m[eé]dica|medicad)|mi (terapeuta|psic[oó]log|psiquiatra|diagn[oó]stico|medicaci[oó]n)|i (was|got) diagnosed|i have (depression|anxiety|cancer|diabetes|adhd)|my (therapist|diagnosis|medication)|i'?m pregnant)/i,
  },
  {
    reason: 'beliefs',
    pattern: /\b(soy (cat[oó]lic|jud[ií]|musulm|evang[eé]lic|cristian|ateo|agn[oó]stic|budista)|voto (a|por)|milito en|estoy afiliad[oa] (a|al)|i'?m (catholic|jewish|muslim|christian|atheist)|i vote(d)? for)/i,
  },
  {
    reason: 'orientation',
    pattern: /\b(soy (gay|lesbiana|bisexual|trans|no binari)|i'?m (gay|lesbian|bisexual|transgender|non-binary))\b/i,
  },
  {
    reason: 'relationships',
    pattern: /\b(me (separ[eé]|divorci[eé]|pele[eé] con mi)|mi (ex|novi[oa]|pareja|espos[oa]|marido) (me|y yo)|my (ex|girlfriend|boyfriend|wife|husband) and i)\b/i,
  },
  {
    reason: 'legal_or_money_trouble',
    pattern: /\b(antecedentes penales|me (arrestaron|demandaron|embargaron)|tengo (deudas|un juicio)|criminal record|i was arrested|my debts?)\b/i,
  },
  {
    reason: 'identifier',
    pattern: /\b(dni|cuit|cuil|pasaporte|passport|ssn|social security)\b[^\n]{0,12}\d{6,}|\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/i,
  },
  { reason: 'secret', pattern: /\b(contrase[nñ]a|password|api[ _-]?key|token)\b\s*[:=]/i },
]

export function privacyCheck(text: string): { private: false } | { private: true; reason: string } {
  for (const { reason, pattern } of privatePatterns) if (pattern.test(text)) return { private: true, reason }
  return { private: false }
}

// ---------------------------------------------------------------------------
// Sections a fact can need
// ---------------------------------------------------------------------------

/** Families of section names, with the name a new one gets. The first alias is the built-in id when there is one. */
const sectionFamilies: { name: string; aliases: string[] }[] = [
  { name: 'Proyectos personales', aliases: ['projects', 'proyectos', 'proyectos personales', 'personal projects', 'side projects', 'emprendimientos'] },
  { name: 'Intereses', aliases: ['intereses', 'interests', 'hobbies', 'pasatiempos', 'aficiones', 'passions', 'pasiones'] },
  { name: 'Publicaciones', aliases: ['publicaciones', 'publications', 'libros', 'books', 'escritos', 'writing', 'articulos', 'articles', 'blog'] },
  { name: 'Charlas', aliases: ['charlas', 'talks', 'conferencias', 'speaking', 'presentaciones', 'podcasts'] },
  { name: 'Cursos', aliases: ['cursos', 'courses', 'capacitaciones', 'trainings', 'formacion complementaria', 'formacion continua', 'aprendizaje', 'learning'] },
  { name: 'Certificaciones', aliases: ['certificaciones', 'certifications', 'certificados', 'licencias', 'licenses'] },
  { name: 'Idiomas', aliases: ['idiomas', 'languages'] },
  { name: 'Voluntariado', aliases: ['voluntariado', 'volunteering', 'volunteer', 'trabajo voluntario', 'ong', 'comunidad', 'community'] },
  { name: 'Premios', aliases: ['premios', 'awards', 'reconocimientos', 'honors', 'distinciones'] },
  { name: 'Docencia', aliases: ['docencia', 'teaching', 'mentoring', 'mentorias'] },
]

const defaultSectionByKind: Partial<Record<MemoKind, string>> = {
  project: 'Proyectos personales',
  interest: 'Intereses',
  learning: 'Cursos',
  role: 'experience',
  education: 'education',
}

const fold = (value: string) =>
  value.toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * The section a name means: an existing one by id or name, or one of the same family ("Hobbies"
 * finds "Intereses"). Undefined when the user has none yet; `sectionName` then says what to call it.
 */
export function resolveSection(document: ResumeDocument, idOrName: string): { id: string; name: string } | undefined {
  const direct = findSection(document, idOrName)
  if (direct) return { id: direct.id, name: direct.name }
  const family = familyOf(idOrName)
  if (!family) return undefined
  const member = document.sections.find((section) => family.aliases.includes(section.id) || familyOf(section.name) === family)
  return member ? { id: member.id, name: member.name } : undefined
}

/** The name a new section gets: the family's usual name, or the one given. */
export function sectionName(idOrName: string): string {
  return familyOf(idOrName)?.name ?? idOrName.trim()
}

function familyOf(name: string) {
  const wanted = fold(name)
  return sectionFamilies.find((family) => family.aliases.some((alias) => fold(alias) === wanted))
}

// ---------------------------------------------------------------------------
// Remembering
// ---------------------------------------------------------------------------

/**
 * Adds facts to the Memo. Confirmed ones are filed right away (section, entry, achievement,
 * profile); unconfirmed ones wait as pending with their plan, until `resolveMemo`.
 * Repeating a fact already in the Memo changes nothing.
 */
export function remember(
  document: ResumeDocument,
  items: MemoInput[],
  options: RememberOptions,
): { document: ResumeDocument; remembered: RememberedItem[]; skipped: SkippedItem[] } {
  const now = (options.now ?? new Date()).toISOString()
  let next = document
  const remembered: RememberedItem[] = []
  const skipped: SkippedItem[] = []
  for (const raw of items) {
    const item = cleanInput(raw)
    if (!item.text) continue
    const privacy = privacyCheck([item.text, item.achievement ?? '', item.entry?.description ?? ''].join(' '))
    if (privacy.private) {
      skipped.push({ text: item.text, reason: privacy.reason })
      continue
    }
    const id = memoId(item)
    // The same fact told again, even if it was saved under another id (imported, or older data).
    const existing =
      next.memo.find((entry) => entry.id === id && entry.status !== 'dismissed') ??
      next.memo.find((entry) => entry.status !== 'dismissed' && entry.kind === item.kind && fold(entry.text) === fold(item.text))
    if (existing) {
      if (existing.status === 'pending' && options.confirmed) {
        const resolved = resolveMemo(next, [existing.id], 'saved', options.now)
        next = resolved.document
        remembered.push(...resolved.resolved)
      } else {
        remembered.push({ memo_id: existing.id, text: existing.text, status: 'already_in_memo', filed: existing.filed, created: [] })
      }
      continue
    }
    const base: MemoEntry = {
      id,
      at: now,
      happenedOn: item.happenedOn ?? '',
      kind: item.kind ?? 'note',
      text: item.text,
      source: options.source?.trim() || 'assistant',
      context: options.context?.trim() ?? '',
      status: 'pending',
      filed: [],
    }
    if (!options.confirmed) {
      next = { ...next, memo: [...next.memo.filter((entry) => entry.id !== id), { ...base, extra: { plan: item, ...skillsExtra(item) } }] }
      remembered.push({ memo_id: id, text: item.text, status: 'pending', filed: [], created: [] })
      continue
    }
    const filing = file(next, item, { confirmed: true, source: base.source, now })
    next = {
      ...filing.document,
      memo: [...filing.document.memo.filter((entry) => entry.id !== id), withExtra({ ...base, status: 'saved' as const, filed: filing.filed }, item.skills?.length ? skillsExtra(item) : undefined)],
    }
    remembered.push({ memo_id: id, text: item.text, status: 'saved', filed: filing.filed, created: filing.created })
  }
  return { document: next, remembered, skipped }
}

/** Files pending facts (decision "saved") or drops them ("dismissed"). */
export function resolveMemo(
  document: ResumeDocument,
  ids: string[],
  decision: 'saved' | 'dismissed',
  now: Date = new Date(),
): { document: ResumeDocument; resolved: RememberedItem[] } {
  let next = document
  const resolved: RememberedItem[] = []
  for (const id of ids) {
    const entry = next.memo.find((item) => item.id === id)
    if (!entry) throw new Error(`No existe el recuerdo ${id} en el Memo.`)
    if (entry.status !== 'pending') {
      resolved.push({ memo_id: id, text: entry.text, status: entry.status, filed: entry.filed, created: [] })
      continue
    }
    if (decision === 'dismissed') {
      next = { ...next, memo: next.memo.map((item) => (item.id === id ? { ...item, status: 'dismissed' } : item)) }
      resolved.push({ memo_id: id, text: entry.text, status: 'dismissed', filed: [], created: [] })
      continue
    }
    const plan = cleanInput(isRecord(entry.extra?.plan) ? (entry.extra.plan as MemoInput) : { text: entry.text, kind: entry.kind })
    const filing = file(next, plan, { confirmed: true, source: entry.source, now: now.toISOString() })
    const { plan: _plan, ...extra } = entry.extra ?? {}
    next = {
      ...filing.document,
      memo: filing.document.memo.map((item) =>
        item.id === id ? withExtra({ ...item, status: 'saved' as const, filed: filing.filed, extra: undefined }, Object.keys(extra).length ? extra : undefined) : item,
      ),
    }
    resolved.push({ memo_id: id, text: entry.text, status: 'saved', filed: filing.filed, created: filing.created })
  }
  return { document: next, resolved }
}

/** Removes facts from the Memo. What was filed (entries, achievements) stays: those have their own delete tools. */
export function forgetMemo(document: ResumeDocument, ids: string[]): ResumeDocument {
  const gone = new Set(ids)
  return { ...document, memo: document.memo.filter((entry) => !gone.has(entry.id)) }
}

function skillsExtra(item: MemoInput): Extra {
  return item.skills?.length ? { skills: item.skills } : {}
}

function cleanInput(raw: MemoInput): MemoInput {
  const kind = raw.kind?.trim().toLocaleLowerCase()
  return {
    ...raw,
    text: raw.text?.trim() ?? '',
    kind: kind && kindSet.has(kind) ? kind : kind || 'note',
    happenedOn: raw.happenedOn?.trim() ?? '',
    section: raw.section?.trim() || undefined,
    achievement: raw.achievement?.trim() || undefined,
    skills: raw.skills?.map((skill) => skill.trim()).filter(Boolean),
  }
}

/** Same fact, same id: a 64-bit FNV-1a of its kind and words. Enough to spot repeats, not a secret. */
export function memoId(item: Pick<MemoInput, 'text' | 'kind'>): string {
  const input = `${item.kind ?? 'note'}|${fold(item.text)}`
  let hash = 0xcbf29ce484222325n
  for (const char of input) {
    hash ^= BigInt(char.codePointAt(0)!)
    hash = BigInt.asUintN(64, hash * 0x100000001b3n)
  }
  return `memo-${hash.toString(16).padStart(16, '0')}`
}

function file(
  document: ResumeDocument,
  item: MemoInput,
  { source, now }: { confirmed: true; source: string; now: string },
): { document: ResumeDocument; filed: MemoLink[]; created: string[] } {
  let next = document
  const filed: MemoLink[] = []
  const created: string[] = []
  const kind = item.kind as MemoKind

  // Goals and preferences live in the profile.
  if (item.profile && Object.keys(item.profile).length > 0) {
    next = updateProfileInfo(next, { extra: item.profile })
    for (const key of Object.keys(item.profile)) filed.push({ type: 'profile', id: key, label: key })
  }

  const wantsEntry = Boolean(item.entry && (item.entry.id || item.entry.title?.trim()))
  const sectionHint = item.section ?? (wantsEntry ? defaultSectionByKind[kind] : undefined)
  let entryId: string | undefined
  if (wantsEntry) {
    const located = item.entry!.id ? locateEntry(next, item.entry!.id) : undefined
    if (item.entry!.id && !located) throw new Error(`No existe la entrada ${item.entry!.id}: usá list_sections, o mandá title para crearla.`)
    let sectionId = located?.sectionId
    if (!sectionId) {
      if (!sectionHint) throw new Error(`"${item.text}": decí en qué sección va (section), por ejemplo "Proyectos personales" o "Intereses".`)
      const found = resolveSection(next, sectionHint)
      if (!found) created.push(`section:${sectionName(sectionHint)}`)
      sectionId = found?.id ?? sectionName(sectionHint)
    }
    const match = located ? located.entry : findEntry(next, sectionId, item.entry!)
    const saved = saveEntry(next, sectionId, { ...definedOnly(item.entry!), id: match?.id })
    if (!match) created.push(`entry:${item.entry!.title ?? saved.entryId}`)
    next = saved.document
    entryId = saved.entryId
    const section = next.sections.find((candidate) => candidate.id === saved.sectionId)!
    if (!filed.some((link) => link.type === 'section' && link.id === section.id)) filed.push({ type: 'section', id: section.id, label: section.name })
    const entry = locateEntry(next, entryId)!.entry
    filed.push({ type: 'entry', id: entryId, label: [entry.title, entry.subtitle].filter(Boolean).join(' · ') || entryId })
  } else if (item.section && kind !== 'achievement') {
    // A section with no entry yet (the user just said they want one): create it, empty.
    const found = resolveSection(next, item.section)
    if (!found) {
      const saved = saveEntry(next, sectionName(item.section), { title: item.text.slice(0, 80) })
      created.push(`section:${sectionName(item.section)}`, `entry:${item.text.slice(0, 80)}`)
      next = saved.document
      entryId = saved.entryId
      const section = next.sections.find((candidate) => candidate.id === saved.sectionId)!
      filed.push({ type: 'section', id: section.id, label: section.name }, { type: 'entry', id: entryId, label: item.text.slice(0, 80) })
    } else {
      filed.push({ type: 'section', id: found.id, label: found.name })
    }
  }

  const bullet = item.achievement ?? (kind === 'achievement' ? item.text : undefined)
  if (bullet) {
    const duplicate = next.bank.find(
      (experience) => fold(experience.text) === fold(bullet) && (!entryId || experienceHasEntry(experience, entryId)),
    )
    if (duplicate) {
      filed.push({ type: 'experience', id: duplicate.id, label: duplicate.text })
    } else {
      const saved = saveExperience(next, {
        text: bullet,
        entryId,
        skills: item.skills,
        category: kind === 'achievement' ? undefined : kindLabel(kind),
        extra: { memo: true, addedAt: now, source },
      })
      next = saved.document
      created.push(`experience:${bullet}`)
      filed.push({ type: 'experience', id: saved.experienceId, label: bullet })
    }
  }
  return { document: next, filed, created }
}

function definedOnly(entry: EntryInput): EntryInput {
  return Object.fromEntries(
    Object.entries(entry).filter(([key, value]) => key !== 'id' && value !== undefined && !(typeof value === 'string' && !value.trim())),
  ) as EntryInput
}

/** An entry of any section by id. */
export function locateEntry(document: ResumeDocument, entryId: string): { sectionId: string; entry: SectionEntry } | undefined {
  for (const section of sectionsView(document)) {
    const entry = section.entries.find((candidate) => candidate.id === entryId)
    if (entry) return { sectionId: section.id, entry }
  }
  return undefined
}

function findEntry(document: ResumeDocument, sectionIdOrName: string, wanted: EntryInput): SectionEntry | undefined {
  const section = sectionsView(document).find((candidate) => candidate.id === sectionIdOrName || fold(candidate.name) === fold(sectionIdOrName))
  if (!section || !wanted.title?.trim()) return undefined
  const title = fold(wanted.title)
  const subtitle = wanted.subtitle ? fold(wanted.subtitle) : ''
  return section.entries.find((entry) => fold(entry.title) === title && (!subtitle || !entry.subtitle || fold(entry.subtitle) === subtitle))
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Experiences created through the Memo, with when. */
export function memoExperienceTimes(memo: MemoEntry[]): Map<string, string> {
  const times = new Map<string, string>()
  for (const entry of memo) {
    if (entry.status !== 'saved') continue
    for (const link of entry.filed) if (link.type === 'experience' && !times.has(link.id)) times.set(link.id, entry.at)
  }
  return times
}

/** When an experience reached the bank: the Memo entry that brought it, or its own timestamps. */
export function experienceAddedAt(experience: Experience, memoTimes: Map<string, string>): string | undefined {
  const fromMemo = memoTimes.get(experience.id)
  if (fromMemo) return fromMemo
  for (const key of ['addedAt', 'detectedAt', 'createdAt']) {
    const value = experience.extra?.[key]
    if (typeof value === 'string' && value) return value
  }
  return undefined
}

function isMemoLink(value: unknown): value is MemoLink {
  return (
    isRecord(value) &&
    ['section', 'entry', 'experience', 'profile'].includes(String(value.type)) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string'
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
