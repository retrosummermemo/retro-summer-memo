import { saveEntry, sectionsView, updateProfileInfo } from './content'
import { personalExperiences, reviewStatus } from './experiences'
import { parseLinkedInPaste } from './linkedinImport'
import type { EducationEntry, Job, ProfileField, ResumeDocument } from './model'
import type { ReaderRoute } from './readerRoute'

export type DetectedLink = {
  id: string
  label: string
  url: string
}

export type ParsedOnboardingMaterial = {
  name: string
  email: string
  phone: string
  location: string
  links: DetectedLink[]
  jobs: Job[]
  education: EducationEntry[]
  rawLength: number
}

export type AttachedCvFile = {
  id: string
  name: string
  size: number
  kind: 'parsed' | 'attach-in-chat'
  extractedText: string
  parsed: ParsedOnboardingMaterial | null
}

export type LiveDiffSummary = {
  nameChanged: boolean
  addedFieldIds: string[]
  addedEntryIds: string[]
  addedExperienceIds: string[]
  messages: string[]
}

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}/
const URL_TOKEN_RE = /(?:https?:\/\/|www\.)[^\s<>()[\]"',;]+|(?:linkedin\.com\/in\/|github\.com\/|gitlab\.com\/|behance\.net\/|dribbble\.com\/|x\.com\/|twitter\.com\/|medium\.com\/@?)[^\s<>()[\]"',;]+/gi

const PLATFORM_RULES: { match: RegExp; id: string; label: string }[] = [
  { match: /linkedin\.com/i, id: 'linkedin', label: 'LinkedIn' },
  { match: /github\.com/i, id: 'github', label: 'GitHub' },
  { match: /gitlab\.com/i, id: 'gitlab', label: 'GitLab' },
  { match: /behance\.net/i, id: 'behance', label: 'Behance' },
  { match: /dribbble\.com/i, id: 'dribbble', label: 'Dribbble' },
  { match: /(?:x\.com|twitter\.com)/i, id: 'x', label: 'X' },
  { match: /medium\.com/i, id: 'medium', label: 'Medium' },
  { match: /substack\.com/i, id: 'substack', label: 'Substack' },
  { match: /notion\.site|notion\.so/i, id: 'notion', label: 'Notion' },
  { match: /youtube\.com|youtu\.be/i, id: 'youtube', label: 'YouTube' },
]

function normalizeUrl(raw: string): string {
  const cleaned = raw.trim().replace(/[).,;:!?]+$/, '')
  if (!cleaned) return ''
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`
}

export function classifyLink(rawUrl: string): DetectedLink | null {
  const url = normalizeUrl(rawUrl)
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (!parsed.hostname.includes('.')) return null
  const rule = PLATFORM_RULES.find((item) => item.match.test(parsed.hostname))
  if (rule) return { id: rule.id, label: rule.label, url }
  const host = parsed.hostname.replace(/^www\./i, '')
  return { id: 'website', label: host.length <= 26 ? 'Portfolio / Web' : 'Website', url }
}

/** Extracts unique, classified profile links from arbitrary text or newline/space-separated URLs. */
export function extractProfileLinks(raw: string): DetectedLink[] {
  const matches = raw.match(URL_TOKEN_RE) ?? []
  const seen = new Set<string>()
  const links: DetectedLink[] = []
  for (const token of matches) {
    const classified = classifyLink(token)
    if (!classified) continue
    const key = classified.url.toLocaleLowerCase().replace(/\/+$/, '')
    if (seen.has(key)) continue
    seen.add(key)
    links.push(classified)
  }
  return links
}

/** Parses pasted LinkedIn profile text, old CV text, or links into structured onboarding fields. */
export function parseOnboardingMaterial(raw: string): ParsedOnboardingMaterial {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { name: '', email: '', phone: '', location: '', links: [], jobs: [], education: [], rawLength: 0 }
  }
  const links = extractProfileLinks(trimmed)
  const email = trimmed.match(EMAIL_RE)?.[0]?.trim() ?? ''
  const phoneMatch = trimmed.match(PHONE_RE)?.[0]?.trim() ?? ''
  const phoneDigits = phoneMatch.replace(/\D/g, '')
  const phone = phoneDigits.length >= 8 && phoneDigits.length <= 15 ? phoneMatch : ''
  const linkedin = parseLinkedInPaste(trimmed)

  return {
    name: linkedin.name,
    email,
    phone,
    location: linkedin.location,
    links,
    jobs: linkedin.jobs,
    education: linkedin.education,
    rawLength: trimmed.length,
  }
}

export function describeParsedMaterial(parsed: ParsedOnboardingMaterial): string[] {
  const badges: string[] = []
  if (parsed.name) badges.push(parsed.name)
  if (parsed.email) badges.push(parsed.email)
  if (parsed.phone) badges.push('Teléfono')
  if (parsed.location) badges.push(parsed.location)
  for (const link of parsed.links) badges.push(link.label)
  if (parsed.jobs.length) {
    badges.push(`${parsed.jobs.length} ${parsed.jobs.length === 1 ? 'empresa' : 'empresas'}`)
  }
  if (parsed.education.length) {
    badges.push(`${parsed.education.length} ${parsed.education.length === 1 ? 'estudio' : 'estudios'}`)
  }
  return badges
}

function fold(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

/** Merges detected links directly into the profile without overwriting unrelated fields. */
export function applyProfileLinks(document: ResumeDocument, links: DetectedLink[]): ResumeDocument {
  if (links.length === 0) return document
  const fields: { label: string; value: string; kind: ProfileField['kind'] }[] = []
  let webIndex = 0
  for (const link of links) {
    const label = link.id === 'website'
      ? (webIndex++ === 0 ? 'Website' : `Portfolio ${webIndex}`)
      : link.label
    fields.push({ label, value: link.url, kind: 'link' })
  }
  return updateProfileInfo(document, { fields })
}

/** Merges parsed onboarding text/CV into the document without duplicating existing roles or studies. */
export function applyOnboardingMaterial(document: ResumeDocument, parsed: ParsedOnboardingMaterial): ResumeDocument {
  const fields: { label: string; value: string; kind: ProfileField['kind'] }[] = []
  if (parsed.email) fields.push({ label: 'Email', value: parsed.email, kind: 'email' })
  if (parsed.phone) fields.push({ label: 'Phone', value: parsed.phone, kind: 'phone' })
  if (parsed.location) fields.push({ label: 'Location', value: parsed.location, kind: 'text' })

  let next = updateProfileInfo(document, {
    ...(parsed.name && !document.profile.name.trim() ? { name: parsed.name } : {}),
    fields,
  })
  next = applyProfileLinks(next, parsed.links)

  const existingRoles = new Set(
    next.profile.jobs.flatMap((job) =>
      job.roles.map((role) => `${fold(job.company)}::${fold(role.title)}`),
    ),
  )
  for (const job of parsed.jobs) {
    for (const role of job.roles) {
      const key = `${fold(job.company)}::${fold(role.title)}`
      if (!job.company.trim() && !role.title.trim()) continue
      if (existingRoles.has(key)) continue
      existingRoles.add(key)
      next = saveEntry(next, 'experience', {
        title: role.title,
        subtitle: job.company,
        location: role.location,
        start: role.start,
        end: role.end,
      }).document
    }
  }

  const existingEducation = new Set(
    next.profile.education.map((entry) => `${fold(entry.school)}::${fold(entry.degree)}`),
  )
  for (const edu of parsed.education) {
    const key = `${fold(edu.school)}::${fold(edu.degree)}`
    if (!edu.school.trim() && !edu.degree.trim()) continue
    if (existingEducation.has(key)) continue
    existingEducation.add(key)
    next = saveEntry(next, 'education', {
      title: edu.degree,
      subtitle: edu.school,
      start: edu.start,
      end: edu.end,
    }).document
  }

  return next
}

/** Computes what newly arrived between two document snapshots for live onboarding highlights. */
export function diffDocumentProgress(previous: ResumeDocument, current: ResumeDocument): LiveDiffSummary {
  const nameChanged = Boolean(current.profile.name.trim() && current.profile.name.trim() !== previous.profile.name.trim())

  const prevFields = new Map(previous.profile.fields.map((field) => [field.id, field.value.trim()]))
  const addedFieldIds = current.profile.fields
    .filter((field) => field.value.trim() && prevFields.get(field.id) !== field.value.trim())
    .map((field) => field.id)

  const prevEntryIds = new Set(sectionsView(previous).flatMap((section) => section.entries.map((entry) => entry.id)))
  const addedEntryIds = sectionsView(current)
    .flatMap((section) => section.entries)
    .filter((entry) => !prevEntryIds.has(entry.id))
    .map((entry) => entry.id)

  const prevExpIds = new Set(previous.bank.map((item) => item.id))
  const addedExperienceIds = current.bank
    .filter((item) => !prevExpIds.has(item.id) && reviewStatus(item) !== 'dismissed')
    .map((item) => item.id)

  const messages: string[] = []
  if (nameChanged) messages.push(`Perfil: ${current.profile.name.trim()}`)
  if (addedFieldIds.length > 0) {
    messages.push(`+${addedFieldIds.length} ${addedFieldIds.length === 1 ? 'dato de contacto' : 'datos de contacto'}`)
  }
  if (addedEntryIds.length > 0) {
    messages.push(`+${addedEntryIds.length} ${addedEntryIds.length === 1 ? 'entrada en tu trayectoria' : 'entradas en tu trayectoria'}`)
  }
  if (addedExperienceIds.length > 0) {
    messages.push(`+${addedExperienceIds.length} ${addedExperienceIds.length === 1 ? 'logro nuevo' : 'logros nuevos'}`)
  }

  return { nameChanged, addedFieldIds, addedEntryIds, addedExperienceIds, messages }
}

export function onboardingCompletion(doc: ResumeDocument) {
  const extra = doc.profile.extra ?? {}
  const filledFields = doc.profile.fields.filter((field) => field.value.trim()).length
  const totalEntries = sectionsView(doc).reduce((sum, section) => sum + section.entries.length, 0)
  const pendingCount = doc.bank.filter((item) => reviewStatus(item) === 'pending').length
  const approvedCount = personalExperiences(doc.bank, doc.knowledge).length

  const personalDone = extra.onboardingPersonalCompleted === true || (Boolean(doc.profile.name.trim()) && filledFields >= 2)
  const historyDone = extra.onboardingHistoryCompleted === true || totalEntries > 0
  const learningDone = extra.onboardingLearningCompleted === true || (pendingCount + approvedCount) > 0

  const completedCount = [personalDone, historyDone, learningDone].filter(Boolean).length
  const allFlaggedDone =
    extra.onboardingPersonalCompleted === true &&
    extra.onboardingHistoryCompleted === true &&
    extra.onboardingLearningCompleted === true
  const completedAt = typeof extra.onboardingCompletedAt === 'string' ? extra.onboardingCompletedAt : null
  const finished = extra.onboardingCompleted === true || Boolean(completedAt) || completedCount === 3

  return {
    personalDone,
    historyDone,
    learningDone,
    completedCount,
    allDone: completedCount === 3,
    allFlaggedDone,
    finished,
    completedAt,
    filledFields,
    totalEntries,
    pendingCount,
    approvedCount,
  }
}

/** Marks the guided onboarding flow as completed with a timestamp in profile.extra. */
export function markOnboardingCompleted(doc: ResumeDocument, completedAt = new Date().toISOString()): ResumeDocument {
  return updateProfileInfo(doc, {
    extra: {
      onboardingCompleted: true,
      onboardingCompletedAt: completedAt,
    },
  })
}

export type SectionAccess = {
  enabled: boolean
  reason?: string
}

/**
 * Determines which workspace sections are unlocked based on available profile/onboarding data.
 * Sections without backing data remain disabled until the user progresses through onboarding.
 */
export function workspaceSectionAccess(doc: ResumeDocument): Record<ReaderRoute['view'], SectionAccess> {
  const status = onboardingCompletion(doc)
  const hasCareerInfo =
    status.finished ||
    status.historyDone ||
    status.totalEntries > 0 ||
    (Boolean(doc.profile.name.trim()) && status.filledFields > 0)
  const hasUpdatesInfo =
    status.finished ||
    status.learningDone ||
    status.pendingCount > 0 ||
    status.approvedCount > 0 ||
    status.totalEntries > 0
  const hasCvsInfo =
    status.finished ||
    doc.cvs.length > 0 ||
    (status.totalEntries > 0 && (status.personalDone || status.filledFields > 0))
  const hasApplicationsInfo = status.finished || doc.applications.length > 0

  const careerAccess: SectionAccess = hasCareerInfo
    ? { enabled: true }
    : { enabled: false, reason: 'Completá el paso 1 del onboarding para desbloquear tu perfil.' }

  return {
    onboarding: { enabled: true },
    memo: { enabled: true },
    home: { enabled: true },
    site: { enabled: true },
    integrations: { enabled: true },
    settings: { enabled: true },
    career: careerAccess,
    profile: careerAccess,
    achievements: careerAccess,
    updates: hasUpdatesInfo
      ? { enabled: true }
      : { enabled: false, reason: 'Cargá tu experiencia en el onboarding para recibir novedades.' },
    cvs: hasCvsInfo
      ? { enabled: true }
      : { enabled: false, reason: 'Completá tu perfil en el onboarding para crear instancias de CV.' },
    applications: hasApplicationsInfo
      ? { enabled: true }
      : { enabled: false, reason: 'Completá el onboarding para empezar a seguir tus postulaciones.' },
  }
}

/** Reads an attached CV file in the browser: extracts text from .txt/.md/.html/.docx, or marks PDFs ready for ChatGPT. */
export async function readAttachedCvFile(file: File): Promise<AttachedCvFile> {
  const id = crypto.randomUUID()
  const lower = file.name.toLocaleLowerCase()
  const isPlainText = /\.(txt|md|markdown|csv|json|rtf)$/i.test(lower) || file.type.startsWith('text/')
  const isHtml = /\.(html?)$/i.test(lower) || file.type === 'text/html'
  const isDocx = /\.docx$/i.test(lower) || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

  try {
    if (isPlainText || isHtml) {
      const raw = await file.text()
      const text = isHtml ? stripHtml(raw) : raw
      return {
        id,
        name: file.name,
        size: file.size,
        kind: 'parsed',
        extractedText: text,
        parsed: parseOnboardingMaterial(text),
      }
    }

    if (isDocx) {
      const text = await extractDocxText(await file.arrayBuffer())
      if (text.trim()) {
        return {
          id,
          name: file.name,
          size: file.size,
          kind: 'parsed',
          extractedText: text,
          parsed: parseOnboardingMaterial(text),
        }
      }
    }
  } catch {
    // Fall back gracefully to attaching the file in ChatGPT.
  }

  return {
    id,
    name: file.name,
    size: file.size,
    kind: 'attach-in-chat',
    extractedText: '',
    parsed: null,
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Minimal zero-dependency DOCX XML text extractor using Web DecompressionStream. */
async function extractDocxText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  let offset = 0
  while (offset + 30 <= bytes.length) {
    // ZIP local file header signature 0x04034b50
    if (view.getUint32(offset, true) !== 0x04034b50) break
    const method = view.getUint16(offset + 8, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const nameLen = view.getUint16(offset + 26, true)
    const extraLen = view.getUint16(offset + 28, true)
    const nameStart = offset + 30
    const dataStart = nameStart + nameLen + extraLen
    const entryName = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen))

    if (entryName === 'word/document.xml' && compressedSize > 0 && dataStart + compressedSize <= bytes.length) {
      const payload = bytes.subarray(dataStart, dataStart + compressedSize)
      let xml = ''
      if (method === 0) {
        xml = new TextDecoder().decode(payload)
      } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const stream = new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        xml = await new Response(stream).text()
      }
      if (!xml) return ''
      return xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:tab\/>/g, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    }

    if (compressedSize === 0) break
    offset = dataStart + compressedSize
  }
  return ''
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
