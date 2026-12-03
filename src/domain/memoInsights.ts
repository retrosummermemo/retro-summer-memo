/**
 * What the Memo says should happen next, for the assistant to act on with judgment:
 * facts waiting for a yes, sections that exist but no CV uses, CVs built before new relevant
 * achievements arrived, CVs with review findings, open applications without a tailored CV, gaps
 * (roles without achievements, achievements without numbers, skills without evidence) and
 * near-duplicate achievements. Deterministic signals only: the assistant decides.
 */
import { isOpen } from './applicationFilters'
import { ownExperiences } from './assistantBrief'
import { hasResult, reviewCv } from './cvReview'
import { sectionsView } from './content'
import { approvedExperience, experienceEntryIds, type Experience } from './experiences'
import { experienceAddedAt, memoExperienceTimes, memoTimeline, pendingMemo } from './memo'
import type { Cv, ResumeDocument, Snapshot } from './model'

export type CvRefresh = {
  cv_id: string
  title: string
  application?: { id: string; company: string; title: string }
  last_built: string | null
  new_experiences: { id: string; text: string; skills: string[] }[]
}

export type MemoInsights = {
  memo: { total: number; saved: number; pending: number; last_added_at: string | null; by_kind: Record<string, number> }
  pending: { memo_id: string; kind: string; text: string; at: string }[]
  unused_sections: { section_id: string; name: string; entries: string[] }[]
  cv_refresh: CvRefresh[]
  cv_polish: { cv_id: string; title: string; findings: string[] }[]
  applications_without_cv: { application_id: string; company: string; title: string; step: string }[]
  gaps: {
    roles_without_achievements: string[]
    achievements_without_results: { id: string; text: string }[]
    skills_without_evidence: string[]
  }
  duplicates: { ids: [string, string]; texts: [string, string] }[]
  next_steps: string[]
}

const fold = (value: string) => value.toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const stopwords = new Set(
  'de la el los las un una y o en con para por del al que se su sus a lo como mas the and of to in for with on at by an or as from is are be our we you your cv'.split(' '),
)

function words(text: string): Set<string> {
  return new Set(
    fold(text)
      .split(/[^a-z0-9+#.]+/)
      .map((word) => word.replace(/^\.+|\.+$/g, ''))
      .filter((word) => word.length > 2 && !stopwords.has(word)),
  )
}

export function latestSnapshot(cv: Cv): { snapshot: Snapshot; createdAt: string } | undefined {
  const latest = [...cv.versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return latest ? { snapshot: latest.snapshot, createdAt: latest.createdAt } : undefined
}

/** Achievement texts printed on a version. */
function printedTexts(snapshot: Snapshot): Set<string> {
  const texts = [
    ...snapshot.roles.flatMap((role) => role.bullets.map((bullet) => bullet.text)),
    ...(snapshot.blocks ?? []).flatMap((block) => block.entries.flatMap((entry) => entry.bullets ?? [])),
  ]
  return new Set(texts.map((text) => fold(text).trim()))
}

/** Entries (roles, projects…) a version prints, by their title and subtitle. */
function printedEntries(snapshot: Snapshot, sections: ReturnType<typeof sectionsView>): Set<string> {
  const keys = new Set([
    ...snapshot.roles.map((role) => `${fold(role.title)}|${fold(role.company)}`),
    ...(snapshot.blocks ?? []).flatMap((block) => block.entries.map((entry) => `${fold(entry.title ?? '')}|${fold(entry.subtitle ?? '')}`)),
  ])
  const ids = new Set<string>()
  for (const section of sections) {
    for (const entry of section.entries) if (keys.has(`${fold(entry.title)}|${fold(entry.subtitle)}`)) ids.add(entry.id)
  }
  return ids
}

/**
 * Does this achievement speak to what the CV is for? It does when it happened somewhere the CV
 * already shows, or shares words with its title, role, company or posting. A CV with no target
 * takes everything.
 */
function relevant(cv: Cv, experience: Experience, shownEntries: Set<string>): boolean {
  if (experienceEntryIds(experience).some((id) => shownEntries.has(id))) return true
  const target = words([cv.title.replace(/^cv\b/i, ''), cv.position, cv.company, cv.posting].join(' '))
  if (target.size === 0) return true
  const own = words([experience.text, ...experience.skills].join(' '))
  for (const word of own) if (target.has(word)) return true
  return experience.skills.some((skill) => target.has(fold(skill)))
}

export function memoInsights(document: ResumeDocument, now: Date = new Date()): MemoInsights {
  const timeline = memoTimeline(document.memo)
  const byKind: Record<string, number> = {}
  for (const entry of timeline) if (entry.status === 'saved') byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1
  const pending = pendingMemo(document.memo)
  const memoTimes = memoExperienceTimes(document.memo)
  const own = ownExperiences(document.bank).filter(approvedExperience)
  const sections = sectionsView(document)
  const statusById = new Map(document.applicationStatuses.map((status) => [status.id, status]))
  const applicationsById = new Map(document.applications.map((application) => [application.id, application]))

  // Sections with content that no CV shows.
  const enabledAnywhere = new Set(document.cvs.flatMap((cv) => cv.enabledSections))
  const unusedSections = sections
    .filter((section) => section.source === 'section' && section.entries.length > 0 && !enabledAnywhere.has(section.id))
    .map((section) => ({ section_id: section.id, name: section.name, entries: section.entries.map((entry) => entry.title).filter(Boolean).slice(0, 8) }))

  // CVs built before relevant achievements arrived.
  const cvRefresh: CvRefresh[] = []
  const cvPolish: MemoInsights['cv_polish'] = []
  for (const cv of document.cvs) {
    const application = cv.applicationId ? applicationsById.get(cv.applicationId) : undefined
    if (application && !isOpen(application, statusById)) continue
    const latest = latestSnapshot(cv)
    if (!latest) continue
    const printed = printedTexts(latest.snapshot)
    const shownEntries = printedEntries(latest.snapshot, sections)
    const fresh = own.filter((experience) => {
      if (!experience.entryId || printed.has(fold(experience.text).trim())) return false
      const added = experienceAddedAt(experience, memoTimes)
      return Boolean(added && added > latest.createdAt) && relevant(cv, experience, shownEntries)
    })
    if (fresh.length > 0) {
      cvRefresh.push({
        cv_id: cv.id,
        title: cv.title,
        ...(application ? { application: { id: application.id, company: application.company, title: application.title } } : {}),
        last_built: latest.createdAt,
        new_experiences: fresh.slice(0, 8).map((experience) => ({ id: experience.id, text: experience.text, skills: experience.skills })),
      })
    }
    const findings = reviewCv(cv, latest.snapshot, document.bank).findings.map((finding) => finding.message)
    if (findings.length > 0) cvPolish.push({ cv_id: cv.id, title: cv.title, findings: findings.slice(0, 4) })
  }

  // Open applications past the "considering" step with no CV of their own.
  const cvApplications = new Set(document.cvs.map((cv) => cv.applicationId).filter(Boolean))
  const applicationsWithoutCv = document.applications
    .filter((application) => {
      const kind = statusById.get(application.statusId)?.kind
      return isOpen(application, statusById) && kind !== 'considering' && kind !== 'offer' && !cvApplications.has(application.id)
    })
    .slice(0, 10)
    .map((application) => ({
      application_id: application.id,
      company: application.company,
      title: application.title,
      step: statusById.get(application.statusId)?.name ?? '',
    }))

  // Gaps.
  const roles = sections.find((section) => section.id === 'experience')?.entries ?? []
  const placed = new Set(own.flatMap(experienceEntryIds))
  const rolesWithout = roles.filter((role) => !placed.has(role.id)).map((role) => [role.title, role.subtitle].filter(Boolean).join(' · '))
  const withoutResults = own.filter((experience) => !hasResult(experience.text)).slice(0, 8).map(({ id, text }) => ({ id, text }))
  const evidenced = new Set(own.flatMap((experience) => experience.skills.map(fold)))
  const mentioned = new Set<string>()
  for (const entry of timeline) {
    if (entry.status !== 'saved' || entry.kind !== 'skill') continue
    const skills = Array.isArray(entry.extra?.skills) ? (entry.extra.skills as unknown[]).filter((skill): skill is string => typeof skill === 'string') : []
    for (const skill of skills.length ? skills : [entry.text]) if (!evidenced.has(fold(skill))) mentioned.add(skill)
  }

  // Near-duplicate achievements (same words, different phrasing).
  const duplicates: MemoInsights['duplicates'] = []
  const bags = own.map((experience) => ({ experience, bag: words(experience.text) }))
  for (let i = 0; i < bags.length && duplicates.length < 6; i++) {
    for (let j = i + 1; j < bags.length && duplicates.length < 6; j++) {
      const a = bags[i]
      const b = bags[j]
      if (a.bag.size < 3 || b.bag.size < 3) continue
      let shared = 0
      for (const word of a.bag) if (b.bag.has(word)) shared++
      const similarity = shared / (a.bag.size + b.bag.size - shared)
      if (similarity >= 0.75) duplicates.push({ ids: [a.experience.id, b.experience.id], texts: [a.experience.text, b.experience.text] })
    }
  }

  const insights: MemoInsights = {
    memo: {
      total: timeline.length,
      saved: timeline.filter((entry) => entry.status === 'saved').length,
      pending: pending.length,
      last_added_at: timeline[0]?.at ?? null,
      by_kind: byKind,
    },
    pending: pending.slice(0, 10).map((entry) => ({ memo_id: entry.id, kind: entry.kind, text: entry.text, at: entry.at })),
    unused_sections: unusedSections,
    cv_refresh: cvRefresh,
    cv_polish: cvPolish,
    applications_without_cv: applicationsWithoutCv,
    gaps: { roles_without_achievements: rolesWithout, achievements_without_results: withoutResults, skills_without_evidence: [...mentioned].slice(0, 10) },
    duplicates,
    next_steps: [],
  }
  insights.next_steps = nextSteps(insights, now)
  return insights
}

/** The same signals as a short, ordered to-do for the assistant. */
function nextSteps(insights: MemoInsights, now: Date): string[] {
  const steps: string[] = []
  if (insights.pending.length > 0) {
    steps.push(`Ask the user about ${insights.pending.length} fact(s) waiting in the Memo ("¿Lo sumo a tu Memo?"), then resolve_memo with their answer.`)
  }
  for (const refresh of insights.cv_refresh.slice(0, 3)) {
    const target = refresh.application ? `the CV for ${refresh.application.company}` : `"${refresh.title}"`
    steps.push(`${target} was built before ${refresh.new_experiences.length} relevant new achievement(s) (${refresh.new_experiences.map((item) => `"${item.text}"`).slice(0, 2).join(', ')}): offer to rebuild it (build_cv with cv_id).`)
  }
  for (const application of insights.applications_without_cv.slice(0, 3)) {
    steps.push(`${application.company} (${application.title}, ${application.step}) has no CV of its own: offer to tailor one (copy_cv with application_id, then build_cv).`)
  }
  for (const section of insights.unused_sections.slice(0, 2)) {
    steps.push(`"${section.name}" has ${section.entries.length} item(s) no CV shows: suggest it where it helps (culture fit, creative or leadership roles), with build_cv section_ids.`)
  }
  if (insights.gaps.roles_without_achievements.length > 0) {
    steps.push(`Interview for achievements in ${insights.gaps.roles_without_achievements.slice(0, 2).join(' and ')} (no achievements yet).`)
  }
  if (insights.gaps.achievements_without_results.length > 0) {
    steps.push(`${insights.gaps.achievements_without_results.length} achievement(s) have no number: ask for the result (%, time, money, users) and update them.`)
  }
  if (insights.gaps.skills_without_evidence.length > 0) {
    steps.push(`Skills mentioned without an achievement behind them: ${insights.gaps.skills_without_evidence.slice(0, 4).join(', ')}. Ask where they used them.`)
  }
  if (insights.duplicates.length > 0) steps.push(`${insights.duplicates.length} pair(s) of achievements say the same thing: offer to merge them.`)
  for (const polish of insights.cv_polish.slice(0, 2)) steps.push(`Polish "${polish.title}": ${polish.findings[0]}`)
  if (steps.length === 0) {
    steps.push(
      insights.memo.total === 0
        ? 'The Memo is empty: listen for anything about their work, projects, learning and interests, and offer to keep it.'
        : `Nothing urgent (checked ${now.toISOString().slice(0, 10)}): keep listening and add what they tell you to the Memo.`,
    )
  }
  return steps
}
