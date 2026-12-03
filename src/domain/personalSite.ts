import { approvedExperience, type Experience } from './experiences'
import type { Profile } from './model'

export const personalSiteTemplateIds = ['editorial-atelier', 'directors-cut', 'night-shift'] as const

export type PersonalSiteTemplateId = (typeof personalSiteTemplateIds)[number]

export type PersonalSiteTemplateInfo = {
  id: PersonalSiteTemplateId
  name: string
  vibe: string
  detail: string
  accent: string
  surface: string
}

export const personalSiteTemplates: PersonalSiteTemplateInfo[] = [
  {
    id: 'editorial-atelier',
    name: 'Spotlight Claro',
    vibe: 'Minimalista · Claro',
    detail: 'Columna editorial clara, tira de fotos, notas, proyectos y trayectoria.',
    accent: '#0d9488',
    surface: '#ffffff',
  },
  {
    id: 'directors-cut',
    name: 'Spotlight Oscuro',
    vibe: 'Minimalista · Oscuro',
    detail: 'Estética nocturna zinc con acento turquesa, foto protagonista y links limpios.',
    accent: '#2dd4bf',
    surface: '#18181b',
  },
  {
    id: 'night-shift',
    name: 'Papel Editorial',
    vibe: 'Cálido · Una columna',
    detail: 'Papel crema sereno y tipografía editorial para lectura tranquila.',
    accent: '#9e4733',
    surface: '#faf7f2',
  },
]

export type PersonalSiteLink = {
  id: string
  label: string
  url: string
  note?: string
}

export type PersonalSiteWork = {
  id: string
  title: string
  role: string
  year: string
  category: string
  summary: string
  url: string
  imageUrl?: string
}

export type PersonalSiteChapter = {
  id: string
  title: string
  body: string
}

export type AnnualMemo = {
  id: string
  year: string
  title: string
  subtitle: string
  templateId: PersonalSiteTemplateId
  intro: string
  highlights: string[]
  chapters: PersonalSiteChapter[]
  closing: string
  published: boolean
  updatedAt: string
}

export type PersonalSite = {
  published: boolean
  /** Custom hostname without protocol or path, e.g. "mateovidal.com". */
  customDomain: string
  templateId: PersonalSiteTemplateId
  displayName: string
  /** Optional portrait image URL or data URI. */
  avatarUrl?: string
  /** Optional photo strip URLs (used in Spotlight-style gallery). */
  photos?: string[]
  /** Short personal introduction line, e.g. "Diseño productos digitales y saco fotos en 35mm." */
  tagline: string
  location: string
  bio: string
  now: string
  facets: string[]
  chapters: PersonalSiteChapter[]
  works: PersonalSiteWork[]
  links: PersonalSiteLink[]
  ctaLabel: string
  ctaUrl: string
  colophon: string
  showCareerHighlights: boolean
  memos?: AnnualMemo[]
}

export type PublicCareerHighlight = {
  company: string
  title: string
  start: string
  end: string
}

/** Curated public payload exposed on a user's custom domain (never private CVs or applications). */
export type PublicSitePayload = {
  templateId: PersonalSiteTemplateId
  displayName: string
  avatarUrl?: string
  photos?: string[]
  tagline: string
  location: string
  bio: string
  now: string
  facets: string[]
  chapters: PersonalSiteChapter[]
  works: PersonalSiteWork[]
  links: PersonalSiteLink[]
  ctaLabel: string
  ctaUrl: string
  colophon: string
  careerHighlights: PublicCareerHighlight[]
  customDomain: string
}

export function isPersonalSiteTemplateId(value: unknown): value is PersonalSiteTemplateId {
  return typeof value === 'string' && (personalSiteTemplateIds as readonly string[]).includes(value)
}

export function personalSiteTemplateInfo(id: PersonalSiteTemplateId): PersonalSiteTemplateInfo {
  return personalSiteTemplates.find((item) => item.id === id) ?? personalSiteTemplates[0]
}

export function emptyPersonalSite(): PersonalSite {
  return {
    published: false,
    customDomain: '',
    templateId: 'editorial-atelier',
    displayName: '',
    avatarUrl: '',
    photos: [],
    tagline: '',
    location: '',
    bio: '',
    now: '',
    facets: [],
    chapters: [],
    works: [],
    links: [],
    ctaLabel: '',
    ctaUrl: '',
    colophon: '',
    showCareerHighlights: false,
  }
}

export function createDirectorsCutStarter(name = '', customDomain = '', avatarUrl = '', photos: string[] = []): PersonalSite {
  const displayName = name.trim() || 'Mateo Vidal'
  const firstName = displayName.split(/\s+/)[0] || displayName
  return {
    published: false,
    customDomain,
    templateId: 'editorial-atelier',
    displayName,
    avatarUrl,
    photos,
    tagline: 'Diseñador de producto, desarrollador y fotógrafo analógico.',
    location: 'Buenos Aires',
    bio: `Soy ${firstName}, diseñador y programador en Buenos Aires. Construyo herramientas digitales simples y rápidas, escribo sobre oficio de producto y los fines de semana salgo a sacar fotos en 35mm.`,
    now: 'Ayudando a equipos chicos a diseñar productos más claros y ordenando una serie de fotos urbanas en película.',
    facets: ['Producto', 'Ingeniería', 'Fotografía 35mm'],
    chapters: [
      {
        id: 'chapter-origin',
        title: `Soy ${displayName}. Vivo en Buenos Aires, donde diseño interfaces que se sienten livianas.`,
        body: 'Empecé programando sitios chicos por curiosidad y terminé enamorándome de todo lo que pasa entre una buena idea y una interfaz que la gente disfruta usar todos los días.\n\nA lo largo de los años trabajé con startups y estudios independientes ayudando a bajar la complejidad a productos claros. Todo este texto se puede generar y actualizar directo desde tus conversaciones con ChatGPT o Claude.',
      },
      {
        id: 'chapter-craft',
        title: 'Oficio, curiosidad y fotografía',
        body: 'Fuera de la pantalla me gusta la fotografía analógica en 35mm, el café filtrado y caminar la ciudad sin apuro. Sacar con rollo me enseñó a mirar mejor antes de apretar el obturador — exactamente igual que al diseñar software.',
      },
    ],
    works: [
      {
        id: 'work-1',
        title: 'Cómo diseñamos un sistema de componentes sin frenar al equipo',
        role: 'Artículo · Producto',
        year: '14 oct 2025',
        category: 'Nota',
        summary: 'Lecciones prácticas después de migrar cuatro aplicaciones a una biblioteca compartida sin perder velocidad de entrega.',
        url: 'https://example.com/design-systems',
      },
      {
        id: 'work-2',
        title: 'Cuaderno de Campo',
        role: 'Producto propio',
        year: '2026',
        category: 'Proyecto',
        summary: 'Aplicación minimalista de notas y diarios fotográficos pensada para escribir sin ruido ni carpetas infinitas.',
        url: 'https://example.com/cuaderno',
      },
      {
        id: 'work-3',
        title: 'Por qué el software más rápido se siente más honesto',
        role: 'Ensayo · Ingeniería',
        year: '2 sep 2025',
        category: 'Nota',
        summary: 'Notas sobre latencia percibida, microinteracciones discretas y respeto por la atención de quien usa tu producto.',
        url: 'https://example.com/fast-software',
      },
    ],
    links: [
      { id: 'link-x', label: 'X / Twitter', url: 'https://x.com', note: 'Ideas breves' },
      { id: 'link-instagram', label: 'Instagram', url: 'https://instagram.com', note: 'Fotos en 35mm' },
      { id: 'link-github', label: 'GitHub', url: 'https://github.com', note: 'Código abierto' },
      { id: 'link-linkedin', label: 'LinkedIn', url: 'https://linkedin.com', note: 'Trayectoria' },
      { id: 'link-mail', label: 'Email', url: 'mailto:hola@mateovidal.com', note: 'hola@mateovidal.com' },
    ],
    ctaLabel: 'Escribime',
    ctaUrl: 'mailto:hola@mateovidal.com',
    colophon: `© ${new Date().getFullYear()} ${displayName}. Generado desde tus conversaciones con IA.`,
    showCareerHighlights: true,
  }
}

/**
 * Normalizes a custom hostname: strips protocol, path, query, port, trailing dot and whitespace.
 * Returns empty string when the input is empty.
 */
export function normalizeCustomDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) return ''
  const withoutProtocol = trimmed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
  const hostOnly = withoutProtocol.split(/[/?#]/, 1)[0]?.split(':', 1)[0] ?? ''
  return hostOnly.replace(/\.+$/, '')
}

const DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

export function isValidCustomDomain(raw: string): boolean {
  const host = normalizeCustomDomain(raw)
  return Boolean(host) && host.length <= 253 && DOMAIN_PATTERN.test(host)
}

const DEFAULT_APP_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'retro-summer-memo.com',
  'www.retro-summer-memo.com',
])

export function isAppHost(hostname: string, extraAppHosts: string[] = []): boolean {
  const host = normalizeCustomDomain(hostname)
  if (!host) return true
  if (DEFAULT_APP_HOSTS.has(host)) return true
  if (host.endsWith('.vercel.app')) return true
  if (extraAppHosts.some((item) => normalizeCustomDomain(item) === host)) return true
  return false
}

/**
 * Returns the custom domain to render as a public personal site, or null when the request belongs
 * to the main Retro Summer Memo app. Supports `?site_host=<domain>` on app hosts for local testing.
 */
export function detectPublicSiteHost(hostname: string, search: string, extraAppHosts: string[] = []): string | null {
  const params = new URLSearchParams(search)
  const override = normalizeCustomDomain(params.get('site_host') ?? '')
  if (override) return override
  const normalized = normalizeCustomDomain(hostname)
  if (!normalized || isAppHost(normalized, extraAppHosts)) return null
  return normalized
}

export function hasPersonalSiteContent(site: PersonalSite): boolean {
  return Boolean(
    site.displayName.trim() ||
    (site.avatarUrl?.trim() ?? '') ||
    site.tagline.trim() ||
    site.bio.trim() ||
    site.now.trim() ||
    site.facets.length > 0 ||
    site.chapters.length > 0 ||
    site.works.length > 0 ||
    site.links.length > 0,
  )
}

/** True once the site has authored/generated narrative, projects, or links beyond just a photo or name. */
export function hasPersonalSiteStory(site: PersonalSite): boolean {
  return Boolean(
    site.tagline.trim() ||
    site.bio.trim() ||
    site.now.trim() ||
    site.facets.length > 0 ||
    site.chapters.length > 0 ||
    site.works.length > 0 ||
    site.links.length > 0,
  )
}

/** Builds the sanitized public payload served on a custom domain. */
export function toPublicSitePayload(site: PersonalSite, profile: Profile): PublicSitePayload {
  const careerHighlights: PublicCareerHighlight[] = site.showCareerHighlights
    ? profile.jobs.flatMap((job) => {
        const company = job.company.trim()
        if (!company) return []
        return job.roles
          .filter((role) => role.title.trim())
          .map((role) => ({
            company,
            title: role.title.trim(),
            start: role.start.trim(),
            end: role.end.trim(),
          }))
      })
    : []

  const avatarUrl = site.avatarUrl?.trim() ?? ''
  const photos = (site.photos ?? []).map((item) => item.trim()).filter(Boolean)

  return {
    templateId: site.templateId,
    displayName: site.displayName.trim() || profile.name.trim() || 'Sin nombre',
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(photos.length > 0 ? { photos } : {}),
    tagline: site.tagline.trim(),
    location: site.location.trim(),
    bio: site.bio.trim(),
    now: site.now.trim(),
    facets: site.facets.map((item) => item.trim()).filter(Boolean),
    chapters: site.chapters
      .map((item) => ({ id: item.id, title: item.title.trim(), body: item.body.trim() }))
      .filter((item) => item.title || item.body),
    works: site.works
      .map((item) => ({
        id: item.id,
        title: item.title.trim(),
        role: item.role.trim(),
        year: item.year.trim(),
        category: item.category.trim(),
        summary: item.summary.trim(),
        url: item.url.trim(),
        ...(item.imageUrl?.trim() ? { imageUrl: item.imageUrl.trim() } : {}),
      }))
      .filter((item) => item.title || item.summary),
    links: site.links
      .map((item) => ({
        id: item.id,
        label: item.label.trim(),
        url: item.url.trim(),
        ...(item.note?.trim() ? { note: item.note.trim() } : {}),
      }))
      .filter((item) => item.label && item.url),
    ctaLabel: site.ctaLabel.trim(),
    ctaUrl: site.ctaUrl.trim(),
    colophon: site.colophon.trim(),
    careerHighlights,
    customDomain: normalizeCustomDomain(site.customDomain),
  }
}

export function parsePersonalSite(value: unknown): PersonalSite {
  if (!isRecord(value)) return emptyPersonalSite()
  const base = emptyPersonalSite()
  const memos = Array.isArray(value.memos) ? value.memos.flatMap(parseAnnualMemo) : []
  return {
    published: value.published === true,
    customDomain: typeof value.customDomain === 'string' ? normalizeCustomDomain(value.customDomain) : '',
    templateId: isPersonalSiteTemplateId(value.templateId) ? value.templateId : base.templateId,
    displayName: readString(value.displayName),
    avatarUrl: readString(value.avatarUrl),
    photos: Array.isArray(value.photos)
      ? value.photos.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
      : [],
    tagline: readString(value.tagline),
    location: readString(value.location),
    bio: readString(value.bio),
    now: readString(value.now),
    facets: Array.isArray(value.facets)
      ? value.facets.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
      : [],
    chapters: Array.isArray(value.chapters) ? value.chapters.flatMap(parseChapter) : [],
    works: Array.isArray(value.works) ? value.works.flatMap(parseWork) : [],
    links: Array.isArray(value.links) ? value.links.flatMap(parseLink) : [],
    ctaLabel: readString(value.ctaLabel),
    ctaUrl: readString(value.ctaUrl),
    colophon: readString(value.colophon),
    showCareerHighlights: value.showCareerHighlights === true,
    ...(memos.length > 0 ? { memos } : {}),
  }
}

export function createAnnualMemo(year: string, site: PersonalSite, profileName = ''): AnnualMemo {
  const cleanYear = year.trim() || String(new Date().getFullYear())
  const owner = site.displayName.trim() || profileName.trim() || 'Mi nombre'
  return {
    id: `memo-${cleanYear}-${crypto.randomUUID().slice(0, 8)}`,
    year: cleanYear,
    title: `Memo ${cleanYear}`,
    subtitle: `${owner} · Foto anual ${cleanYear}`,
    templateId: site.templateId,
    intro: `Resumen de mi sitio y trabajo durante ${cleanYear}: en qué estuve enfocado, qué estuve aprendiendo y qué construí.`,
    highlights: [],
    chapters: [
      {
        id: crypto.randomUUID(),
        title: `Trabajo y aprendizajes de ${cleanYear}`,
        body: 'Contá brevemente qué estuviste construyendo, qué aprendiste y qué decisiones técnicas o de producto marcaron el año.',
      },
    ],
    closing: '',
    published: false,
    updatedAt: new Date().toISOString(),
  }
}

export function buildExampleAnnualMemo(
  year: string,
  site: PersonalSite,
  profile: Profile,
  bank: Experience[] = [],
): AnnualMemo {
  const cleanYear = year.trim() || String(new Date().getFullYear())
  const owner = site.displayName.trim() || profile.name.trim() || 'Mateo Vidal'
  const recentJob = profile.jobs[0]
  const recentRole = recentJob?.roles[0]
  const recentApproved = bank.filter((item) => approvedExperience(item)).slice(-4)
  const recentSkills = [
    ...new Set(recentApproved.flatMap((item) => item.skills).map((s) => s.trim()).filter(Boolean)),
  ].slice(0, 5)

  const roleSummary =
    recentRole && recentJob?.company
      ? `${recentRole.title} en ${recentJob.company}`
      : site.tagline.trim() || 'Producto & Ingeniería de Software'

  const highlights =
    recentApproved.length > 0
      ? recentApproved.map((item) => item.text)
      : [
          'Diseñé e integré APIs REST y conectores MCP para automatizar flujos de trabajo.',
          'Consolidé el sistema de diseño y reduje tiempos de carga en la app principal.',
          'Incorporé prácticas de evaluación continua y observabilidad en producción.',
        ]

  return {
    id: `memo-${cleanYear}-${crypto.randomUUID().slice(0, 8)}`,
    year: cleanYear,
    title: `Memo ${cleanYear}`,
    subtitle: `${owner} · ${roleSummary}`,
    templateId: site.templateId,
    intro:
      site.bio.trim() ||
      `Resumen de mi sitio personal en ${cleanYear}: base sólida en ${roleSummary}, con foco en lo último que estuve construyendo y aprendiendo.`,
    highlights,
    chapters: [
      {
        id: crypto.randomUUID(),
        title: 'Base y recorrido',
        body:
          site.chapters[0]?.body?.trim() ||
          `Durante ${cleanYear} seguí profundizando en ${roleSummary}, manteniendo la continuidad de los proyectos centrales y priorizando entregas claras y medibles.`,
      },
      {
        id: crypto.randomUUID(),
        title: `Lo nuevo en ${cleanYear}: qué estuve haciendo y aprendiendo`,
        body:
          recentSkills.length > 0
            ? `El foco más reciente estuvo puesto en ${recentSkills.join(', ')}, aplicando estos aprendizajes en iteraciones cortas y herramientas reales del día a día.`
            : `Este año puse el foco en herramientas de IA aplicadas a producto (MCP, flujos asistidos), arquitectura frontend liviana y automatización de procesos cotidianos.`,
      },
    ],
    closing:
      site.now.trim() ||
      `Para lo que sigue: seguir iterando sobre proyectos concretos, documentar aprendizajes y mantener el sitio vivo año tras año.`,
    published: false,
    updatedAt: new Date().toISOString(),
  }
}

export function annualMemoToPublicPayload(memo: AnnualMemo, site: PersonalSite, profile: Profile): PublicSitePayload {
  const displayName = site.displayName.trim() || profile.name.trim() || 'Sin nombre'
  const chapters: PersonalSiteChapter[] = [
    ...memo.chapters.filter((ch) => ch.title.trim() || ch.body.trim()),
    ...(memo.closing.trim()
      ? [{ id: `${memo.id}-closing`, title: 'Lo que sigue', body: memo.closing.trim() }]
      : []),
  ]
  const works: PersonalSiteWork[] = memo.highlights
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text, idx) => ({
      id: `${memo.id}-hl-${idx}`,
      title: text,
      role: `Hito ${memo.year}`,
      year: memo.year,
      category: 'Memo',
      summary: '',
      url: '',
    }))
  return {
    templateId: memo.templateId,
    displayName: `${memo.title.trim() || `Memo ${memo.year}`}`,
    ...(site.avatarUrl?.trim() ? { avatarUrl: site.avatarUrl.trim() } : {}),
    tagline: memo.subtitle.trim() || `${displayName} · Edición ${memo.year}`,
    location: memo.year,
    bio: memo.intro.trim(),
    now: memo.closing.trim(),
    facets: [memo.year, 'Memo anual', ...(site.facets.slice(0, 3))],
    chapters,
    works,
    links: site.links.filter((l) => l.label.trim() && l.url.trim()),
    ctaLabel: site.ctaLabel.trim(),
    ctaUrl: site.ctaUrl.trim(),
    colophon: `${displayName} · Memo ${memo.year}`,
    careerHighlights: [],
    customDomain: site.customDomain ? `${normalizeCustomDomain(site.customDomain)}/${memo.year}` : '',
  }
}

function parseAnnualMemo(value: unknown): AnnualMemo[] {
  if (!isRecord(value)) return []
  const year = readString(value.year).trim()
  const title = readString(value.title).trim()
  if (!year && !title) return []
  return [{
    id: readString(value.id) || crypto.randomUUID(),
    year: year || String(new Date().getFullYear()),
    title: title || `Memo ${year || new Date().getFullYear()}`,
    subtitle: readString(value.subtitle),
    templateId: isPersonalSiteTemplateId(value.templateId) ? value.templateId : 'editorial-atelier',
    intro: readString(value.intro),
    highlights: Array.isArray(value.highlights)
      ? value.highlights.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
      : [],
    chapters: Array.isArray(value.chapters) ? value.chapters.flatMap(parseChapter) : [],
    closing: readString(value.closing),
    published: value.published === true,
    updatedAt: readString(value.updatedAt) || new Date().toISOString(),
  }]
}

export function parsePublicSitePayload(value: unknown): PublicSitePayload | null {
  if (!isRecord(value)) return null
  const site = parsePersonalSite(value)
  const careerHighlights = Array.isArray(value.careerHighlights)
    ? value.careerHighlights.flatMap((entry): PublicCareerHighlight[] => {
        if (!isRecord(entry)) return []
        const company = readString(entry.company).trim()
        const title = readString(entry.title).trim()
        if (!company && !title) return []
        return [{
          company,
          title,
          start: readString(entry.start).trim(),
          end: readString(entry.end).trim(),
        }]
      })
    : []

  const avatarUrl = site.avatarUrl?.trim() ?? ''
  const photos = (site.photos ?? []).map((item) => item.trim()).filter(Boolean)

  return {
    templateId: site.templateId,
    displayName: site.displayName || 'Sin nombre',
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(photos.length > 0 ? { photos } : {}),
    tagline: site.tagline,
    location: site.location,
    bio: site.bio,
    now: site.now,
    facets: site.facets,
    chapters: site.chapters,
    works: site.works,
    links: site.links,
    ctaLabel: site.ctaLabel,
    ctaUrl: site.ctaUrl,
    colophon: site.colophon,
    careerHighlights,
    customDomain: site.customDomain,
  }
}

function parseChapter(value: unknown): PersonalSiteChapter[] {
  if (!isRecord(value)) return []
  const title = readString(value.title)
  const body = readString(value.body)
  if (!title.trim() && !body.trim()) return []
  return [{
    id: readString(value.id) || crypto.randomUUID(),
    title,
    body,
  }]
}

function parseWork(value: unknown): PersonalSiteWork[] {
  if (!isRecord(value)) return []
  const title = readString(value.title)
  const summary = readString(value.summary)
  if (!title.trim() && !summary.trim()) return []
  const imageUrl = readString(value.imageUrl).trim()
  return [{
    id: readString(value.id) || crypto.randomUUID(),
    title,
    role: readString(value.role),
    year: readString(value.year),
    category: readString(value.category),
    summary,
    url: readString(value.url),
    ...(imageUrl ? { imageUrl } : {}),
  }]
}

function parseLink(value: unknown): PersonalSiteLink[] {
  if (!isRecord(value)) return []
  const label = readString(value.label)
  const url = readString(value.url)
  if (!label.trim() && !url.trim()) return []
  const note = readString(value.note)
  return [{
    id: readString(value.id) || crypto.randomUUID(),
    label,
    url,
    ...(note ? { note } : {}),
  }]
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
