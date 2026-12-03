/**
 * Visual answers in the chat (MCP Apps, rendered by ChatGPT, Claude and other clients that
 * support them): the HTML of each widget, the metadata a tool needs to show one, and the data
 * each widget draws, built from the document.
 */
import cvScript from 'virtual:mcp-widget/cv'
import memoScript from 'virtual:mcp-widget/memo'
import { sectionsView } from '../domain/content'
import { rememberGraph } from '../domain/documentOps'
import { approvedExperience } from '../domain/experiences'
import { DEFAULT_ACCENT, fonts } from '../domain/fonts'
import { kindLabel, memoTimeline, type MemoEntry } from '../domain/memo'
import { memoInsights } from '../domain/memoInsights'
import { memoSuggestions } from '../domain/memoSuggestions'
import { buildResume, type Cv, type CvVersion, type ResumeDocument, type Snapshot } from '../domain/model'
import { readerLink } from '../domain/readerRoute'
import { reviewCv, type CvFinding } from '../domain/cvReview'
import { APP_URL } from './guide'
import type { CvView, CvViewSection, MemoView, MemoViewFact } from './widgets/types'

export const WIDGET_MIME_TYPE = 'text/html;profile=mcp-app'
export const CV_WIDGET = 'ui://retro-summer-memo/cv-v1.html'
export const MEMO_WIDGET = 'ui://retro-summer-memo/memo-v1.html'

export const widgets = [
  { uri: CV_WIDGET, name: 'cv-view', title: 'CV', description: 'A CV drawn as it prints, with its review.', script: cvScript },
  { uri: MEMO_WIDGET, name: 'memo-view', title: 'Memo', description: "The user's Memo: facts, pending ones and next steps.", script: memoScript },
]

/** The widget's whole page: everything inline, nothing loaded from elsewhere. */
export function widgetHtml(title: string, script: string): string {
  const safe = script.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body><div id="root"></div><script>${safe}</script></body></html>`
}

/** What a tool declares to be shown with a widget (MCP Apps, plus the older keys some hosts still read). */
export function widgetMeta(uri: string) {
  return { ui: { resourceUri: uri }, 'ui/resourceUri': uri, 'openai/outputTemplate': uri }
}

/** What a widget resource declares: no external origins, a border around it. */
export const widgetResourceMeta = { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } }

// ---------------------------------------------------------------------------
// CV
// ---------------------------------------------------------------------------

const findingLabels: Record<string, string> = {
  length: 'Largo: dejarlo en 1–2 páginas',
  summary: 'Resumen: 2–4 líneas para este puesto',
  'recent-role': 'Un trabajo reciente sin logros',
  'too-many': 'Demasiados logros en un puesto: quedarse con los más relevantes',
  results: 'Logros sin resultados medibles (números, %, escala)',
  wording: 'Redacción: empezar con un verbo de acción y el resultado; acortar',
  ats: 'La plantilla usa columnas: los filtros automáticos pueden leerla mal',
  contact: 'Falta nombre o email en el encabezado',
  keywords: 'Palabras del aviso que tu experiencia respalda y el CV no muestra',
}

function findingLabel(finding: CvFinding): string | null {
  if (finding.kind === 'keywords' && finding.message.startsWith('No posting')) return null
  return findingLabels[finding.kind] ?? null
}

function dates(start: string, end: string): string {
  return [start, end].filter(Boolean).join(' – ')
}

export function cvView(document: ResumeDocument, cv: Cv, version?: CvVersion): CvView {
  const withGraph = rememberGraph(document).find((item) => item.id === cv.id) ?? cv
  const snapshot: Snapshot =
    version?.snapshot ?? buildResume(withGraph.nodes, withGraph.edges, cv.summary, { sections: document.sections, bank: document.bank })
  const names = new Map((snapshot.presentation?.sections ?? document.sections).map((section) => [section.id, section.name]))
  const parts = new Map<string, CvViewSection>()
  if (snapshot.roles.length > 0) {
    parts.set('experience', {
      title: names.get('experience') ?? 'Experiencia',
      items: snapshot.roles.map((role) => ({
        title: role.title,
        subtitle: [role.company, role.location].filter(Boolean).join(' · '),
        meta: dates(role.start, role.end),
        bullets: role.bullets.map((bullet) => bullet.text),
      })),
    })
  }
  if (snapshot.education?.length) {
    parts.set('education', {
      title: names.get('education') ?? 'Educación',
      items: snapshot.education.map((entry) => ({ title: entry.degree, subtitle: entry.school, meta: dates(entry.start, entry.end), bullets: [] })),
    })
  }
  for (const block of snapshot.blocks ?? []) {
    parts.set(block.id, {
      title: block.name,
      items: block.entries.map((entry) => ({
        title: entry.title ?? entry.text,
        subtitle: entry.subtitle ?? '',
        meta: entry.dates ?? '',
        ...(entry.description ? { text: entry.description } : {}),
        bullets: entry.bullets ?? [],
      })),
    })
  }
  const skills = snapshot.skills ?? snapshot.skillGroups.flatMap((group) => group.skills)
  if (skills.length > 0) parts.set('skills', { title: names.get('skills') ?? 'Skills', items: [], inline: [...new Set(skills)] })
  const order = [...(cv.sectionOrder ?? []), 'experience', 'education', ...[...parts.keys()].filter((id) => id !== 'skills'), 'skills']
  const sections = [...new Set(order)].flatMap((id) => (parts.has(id) ? [parts.get(id)!] : []))

  const index = version ? cv.versions.findIndex((item) => item.id === version.id) : -1
  const review = reviewCv(cv, snapshot, document.bank)
  const findings = [...new Set(review.findings.map(findingLabel).filter((label): label is string => Boolean(label)))]
  const target = [cv.position, cv.company].filter(Boolean).join(' · ')
  return {
    kind: 'cv',
    cv_id: cv.id,
    title: cv.title || 'CV',
    target,
    version: version ? { id: version.id, label: `v${index + 1}`, created_at: version.createdAt } : null,
    accent: cv.accentColor || DEFAULT_ACCENT,
    serif: fonts.find((font) => font.id === cv.fontId)?.kind === 'serif',
    name: snapshot.profile.name,
    headline: cv.position,
    contact: snapshot.profile.fields.map((field) => field.value.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')).filter(Boolean),
    summary: snapshot.summary,
    sections,
    review: { pages: review.estimatedPages, findings },
    open_url: readerLink({ view: 'cvs', cvId: cv.id, ...(version ? { versionId: version.id } : {}) }, APP_URL),
    suggestions: [
      ...(findings.length ? [{ label: 'Pulilo', prompt: `Puli mi CV «${cv.title}» según su revisión y mostrámelo de nuevo.` }] : []),
      { label: 'Más corto', prompt: `Dejá mi CV «${cv.title}» en una página, con lo más relevante.` },
      { label: 'Más foco en resultados', prompt: `Reescribí los logros de «${cv.title}» con más foco en resultados medibles (sin inventar números: preguntame).` },
      ...(cv.applicationId ? [] : [{ label: 'Adaptarlo a un aviso', prompt: `Quiero adaptar «${cv.title}» a un aviso: te paso el link.` }]),
    ],
  }
}

/** The CV's text for clients without widgets and for the model. */
export function cvText(view: CvView): string {
  const lines = [`${view.title}${view.version ? ` (${view.version.label})` : ' (borrador)'}${view.target ? ` — ${view.target}` : ''}`, view.name, view.contact.join(' · ')]
  if (view.summary) lines.push('', view.summary)
  for (const section of view.sections) {
    lines.push('', section.title.toUpperCase())
    if (section.inline?.length) lines.push(section.inline.join(', '))
    for (const item of section.items) {
      lines.push(`${item.title}${item.subtitle ? ` — ${item.subtitle}` : ''}${item.meta ? ` (${item.meta})` : ''}`)
      if (item.text) lines.push(item.text)
      for (const bullet of item.bullets) lines.push(`• ${bullet}`)
    }
  }
  if (view.review.findings.length) lines.push('', `Para pulir: ${view.review.findings.join('; ')}`)
  lines.push('', `Ver y descargar: ${view.open_url}`)
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Memo
// ---------------------------------------------------------------------------

const monthFormat = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function factView(entry: MemoEntry): MemoViewFact {
  return {
    memo_id: entry.id,
    kind: entry.kind,
    kind_label: kindLabel(entry.kind),
    text: entry.text,
    filed: entry.filed.filter((link) => link.type !== 'experience').map((link) => link.label),
    source: entry.source,
    at: entry.at,
  }
}

export function memoView(document: ResumeDocument, now: Date, recent = 12): MemoView {
  const timeline = memoTimeline(document.memo)
  const saved = timeline.filter((entry) => entry.status === 'saved')
  const months: MemoView['months'] = []
  for (const entry of saved.slice(0, recent)) {
    const label = monthFormat.format(new Date(entry.at))
    const month = months.at(-1)?.label === label ? months.at(-1)! : (months.push({ label, facts: [] }), months.at(-1)!)
    month.facts.push(factView(entry))
  }
  const sections = sectionsView(document)
    .filter((section) => section.source !== 'none' && section.entries.length > 0)
    .map((section) => ({ name: section.name, count: section.entries.length }))
  const insights = memoInsights(document, now)
  return {
    kind: 'memo',
    name: document.profile.name,
    stats: {
      facts: saved.length,
      pending: insights.pending.length,
      sections: sections.length,
      achievements: document.bank.filter((item) => approvedExperience(item) && item.entryId).length,
      cvs: document.cvs.length,
    },
    pending: timeline.filter((entry) => entry.status === 'pending').slice(0, 8).map(factView),
    months,
    sections,
    suggestions: memoSuggestions(insights, 5).map(({ label, prompt }) => ({ label, prompt })),
    open_url: readerLink({ view: 'memo' }, APP_URL),
  }
}

export function memoText(view: MemoView): string {
  const lines = [
    `Memo${view.name ? ` de ${view.name}` : ''}: ${view.stats.facts} recuerdos, ${view.stats.sections} secciones, ${view.stats.achievements} logros, ${view.stats.cvs} CVs.`,
  ]
  if (view.pending.length) lines.push('', 'Esperan OK:', ...view.pending.map((fact) => `- [${fact.memo_id}] ${fact.kind_label}: ${fact.text}`))
  for (const month of view.months) {
    lines.push('', month.label)
    for (const fact of month.facts) lines.push(`- ${fact.kind_label}: ${fact.text}${fact.filed.length ? ` → ${fact.filed.join(' · ')}` : ''}`)
  }
  if (view.suggestions.length) lines.push('', 'Qué sigue:', ...view.suggestions.map((item) => `- ${item.label}`))
  lines.push('', `Ver: ${view.open_url}`)
  return lines.join('\n')
}
