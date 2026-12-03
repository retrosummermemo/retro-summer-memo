export const templateIds = [
  'classic',
  'modern',
  'timeline',
  'sidebar',
  'harvard',
  'swiss',
  'editorial',
  'executive',
  'minimal',
  'nordic',
  'technical',
  'split',
  'ribbon',
  'mono',
  'obsidian',
  'atelier',
  'impact',
  'cards',
] as const

export type TemplateId = (typeof templateIds)[number]

export type TemplateCategory = 'ats' | 'editorial' | 'moderno' | 'tecnico'

export type TemplateLayout = 'single' | 'timeline' | 'rail-right' | 'rail-left'

export type TemplateMeta = {
  id: TemplateId
  name: string
  detail: string
  category: TemplateCategory
  layout: TemplateLayout
  atsSafe: boolean
  accent: string
  tags: string[]
}

export const templates: TemplateMeta[] = [
  {
    id: 'classic',
    name: 'Clásica',
    detail: 'Una columna, nombre centrado',
    category: 'ats',
    layout: 'single',
    atsSafe: true,
    accent: '#18181b',
    tags: ['ATS', 'Clásico', 'Universal'],
  },
  {
    id: 'modern',
    name: 'Moderna',
    detail: 'Una columna, nombre a la izquierda y color',
    category: 'moderno',
    layout: 'single',
    atsSafe: true,
    accent: '#1d4ed8',
    tags: ['ATS', 'Color', 'Moderno'],
  },
  {
    id: 'timeline',
    name: 'Línea de tiempo',
    detail: 'Fechas en una columna a la izquierda',
    category: 'editorial',
    layout: 'timeline',
    atsSafe: false,
    accent: '#111111',
    tags: ['Cronológico', 'Editorial', 'Carrera'],
  },
  {
    id: 'sidebar',
    name: 'Lateral',
    detail: 'Skills en una columna a la derecha',
    category: 'moderno',
    layout: 'rail-right',
    atsSafe: false,
    accent: '#334155',
    tags: ['2 columnas', 'Moderno', 'Escaneable'],
  },
  {
    id: 'harvard',
    name: 'Harvard',
    detail: 'Estándar académico y corporativo de máxima legibilidad',
    category: 'ats',
    layout: 'single',
    atsSafe: true,
    accent: '#1f2937',
    tags: ['ATS', 'Finanzas', 'Académico'],
  },
  {
    id: 'swiss',
    name: 'Suiza',
    detail: 'Grilla tipográfica precisa con barra superior y tags limpios',
    category: 'moderno',
    layout: 'single',
    atsSafe: true,
    accent: '#111827',
    tags: ['ATS', 'Diseño', 'Producto'],
  },
  {
    id: 'editorial',
    name: 'Editorial',
    detail: 'Cabecera de revista en serif con acento terracota',
    category: 'editorial',
    layout: 'single',
    atsSafe: true,
    accent: '#9a4a3a',
    tags: ['ATS', 'Comunicación', 'Liderazgo'],
  },
  {
    id: 'executive',
    name: 'Ejecutiva',
    detail: 'Encabezado en banda azul noche y filetes dorados',
    category: 'editorial',
    layout: 'single',
    atsSafe: true,
    accent: '#182436',
    tags: ['ATS', 'Dirección', 'Management'],
  },
  {
    id: 'minimal',
    name: 'Minimal',
    detail: 'Sin bordes ni adornos, pura jerarquía y aire',
    category: 'ats',
    layout: 'single',
    atsSafe: true,
    accent: '#4b5563',
    tags: ['ATS', 'Limpio', 'Startups'],
  },
  {
    id: 'nordic',
    name: 'Nórdica',
    detail: 'Columna izquierda en piedra suave para habilidades',
    category: 'moderno',
    layout: 'rail-left',
    atsSafe: false,
    accent: '#2f4858',
    tags: ['2 columnas', 'UX / UI', 'Moderno'],
  },
  {
    id: 'technical',
    name: 'Técnica',
    detail: 'Compacta para ingeniería, stack destacado y métricas',
    category: 'tecnico',
    layout: 'single',
    atsSafe: true,
    accent: '#0f4c5c',
    tags: ['ATS', 'Ingeniería', 'Tech'],
  },
  {
    id: 'split',
    name: 'Bicolumna',
    detail: 'Cabecera partida y panel lateral enmarcado en verde bosque',
    category: 'moderno',
    layout: 'rail-right',
    atsSafe: false,
    accent: '#1e463a',
    tags: ['2 columnas', 'Consultoría', 'Producto'],
  },
  {
    id: 'ribbon',
    name: 'Acento',
    detail: 'Franja lateral burdeos y resumen destacado en caja',
    category: 'editorial',
    layout: 'single',
    atsSafe: true,
    accent: '#7c3f58',
    tags: ['ATS', 'Creativo', 'Marca personal'],
  },
  {
    id: 'mono',
    name: 'Monospace',
    detail: 'Secciones tipo cuaderno técnico con encabezados monoespaciados',
    category: 'tecnico',
    layout: 'single',
    atsSafe: true,
    accent: '#1e293b',
    tags: ['ATS', 'Dev', 'Indie'],
  },
  {
    id: 'obsidian',
    name: 'Obsidiana',
    detail: 'Cabecera y barra lateral oscura en alto contraste con papel blanco',
    category: 'moderno',
    layout: 'rail-left',
    atsSafe: false,
    accent: '#1b1c20',
    tags: ['2 columnas', 'Alto contraste', 'Ejecutivo'],
  },
  {
    id: 'atelier',
    name: 'Atelier',
    detail: 'Papel crema enmarcado, tipografía serif clásica y aire de estudio',
    category: 'editorial',
    layout: 'single',
    atsSafe: true,
    accent: '#7a684b',
    tags: ['ATS', 'Papel crema', 'Diseño'],
  },
  {
    id: 'impact',
    name: 'Titular',
    detail: 'Cabecera cálida arena y secciones en bloques oscuros de alto impacto',
    category: 'moderno',
    layout: 'single',
    atsSafe: true,
    accent: '#c2593f',
    tags: ['ATS', 'Producto', 'Marketing'],
  },
  {
    id: 'cards',
    name: 'Modular',
    detail: 'Bloques suaves en tarjetas por empresa con acento índigo',
    category: 'tecnico',
    layout: 'single',
    atsSafe: true,
    accent: '#3b4cca',
    tags: ['ATS', 'Tarjetas', 'Tech'],
  },
]

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === 'string' && (templateIds as readonly string[]).includes(value)
}

export function templateMeta(id: TemplateId): TemplateMeta {
  return templates.find((template) => template.id === id) ?? templates[0]
}

/** Single-column layouts: screening software (ATS) reads them in order. */
export function isSingleColumn(id: TemplateId) {
  return templateMeta(id).layout === 'single'
}

export function templateName(id: TemplateId) {
  return templateMeta(id).name
}

export function templateHasRail(id: TemplateId): boolean {
  const layout = templateMeta(id).layout
  return layout === 'rail-right' || layout === 'rail-left'
}

export function templateHasLeftDates(id: TemplateId): boolean {
  return templateMeta(id).layout === 'timeline'
}

export function defaultSkillsFormat(id: TemplateId): 'list' | 'comma' {
  if (templateHasRail(id)) return 'list'
  if (id === 'swiss' || id === 'minimal' || id === 'technical' || id === 'mono' || id === 'impact' || id === 'cards') return 'list'
  return 'comma'
}
