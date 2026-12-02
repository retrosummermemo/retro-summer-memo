import { buildCv } from '../../../domain/cvBuilder'
import { createEmptyDocument } from '../../../domain/model'

type RoleExample = {
  company: string
  title: string
  location: string
  start: string
  end: string
  achievements: { text: string; skills: string[] }[]
}

export type CvExample = {
  id?: string
  label?: string
  name: string
  vacancy: string
  firstMessage: string
  reply: string
  contact: string
  location?: string
  link?: string
  summary: string
  roles: RoleExample[]
  education: { school: string; degree: string; start: string; end: string }
}

export const cvExamples: CvExample[] = [
  {
    id: 'frontend',
    label: 'Ingeniería Frontend',
    name: 'Arturo Doe Jr',
    vacancy: 'Programador frontend',
    firstMessage: 'Soy programador. En mi último proyecto reduje el tiempo de carga de tres segundos a uno. ¿Lo sumamos al CV?',
    reply: 'Listo, Arturo. Destaqué cómo mejoraste el tiempo de carga.',
    contact: 'arturo.doe@example.com',
    summary: 'Programador especializado en interfaces web accesibles y rendimiento. Trabajo con React y TypeScript desde el diseño de componentes hasta su puesta en producción.',
    roles: [
      {
        company: 'Estudio Lumen', title: 'Programador frontend', location: 'Remoto', start: '2022', end: 'Hoy',
        achievements: [
          { text: 'Reduje el tiempo de carga de tres segundos a uno al dividir los módulos de la aplicación.', skills: ['React', 'Rendimiento web'] },
          { text: 'Construí una biblioteca de componentes accesibles que usan tres equipos de producto.', skills: ['TypeScript', 'Accesibilidad'] },
        ],
      },
      {
        company: 'Taller Norte', title: 'Desarrollador web', location: 'Córdoba', start: '2020', end: '2022',
        achievements: [
          { text: 'Automaticé las pruebas de los flujos de registro y pago antes de cada publicación.', skills: ['Pruebas automatizadas'] },
        ],
      },
    ],
    education: { school: 'Instituto Técnico Regional', degree: 'Tecnicatura en Programación', start: '2017', end: '2020' },
  },
]

export const marketplaceExamples: CvExample[] = [
  {
    id: 'frontend',
    label: 'Frontend Senior',
    name: 'Arturo Doe Jr',
    vacancy: 'Senior Frontend Engineer',
    firstMessage: '',
    reply: '',
    contact: 'arturo.doe@ejemplo.com',
    location: 'Buenos Aires · Remoto',
    link: 'github.com/arturodoejr',
    summary: 'Ingeniero frontend con 7 años construyendo interfaces web de alto rendimiento, sistemas de diseño accesibles y arquitectura escalable con React y TypeScript. Experiencia liderando migraciones críticas, optimización de Core Web Vitals y mentoría técnica en equipos distribuidos.',
    roles: [
      {
        company: 'Estudio Lumen', title: 'Senior Frontend Engineer', location: 'Remoto', start: '2022', end: 'Actualidad',
        achievements: [
          { text: 'Reduje el tiempo de carga inicial de 3,1 s a 0,9 s mediante code-splitting, lazy loading y precarga selectiva en 14 rutas críticas.', skills: ['React', 'Rendimiento web', 'Vite'] },
          { text: 'Diseñé e implementé un sistema de componentes accesibles (WCAG AA) adoptado por 4 equipos de producto y 18 desarrolladores.', skills: ['TypeScript', 'Accesibilidad', 'Design Systems'] },
          { text: 'Bajé en un 42% los incidentes en producción incorporando pruebas end-to-end y visual regression sobre los flujos de checkout y suscripción.', skills: ['Testing', 'CI/CD'] },
          { text: 'Lideré la migración progresiva del manejo de estado y caché de datos, eliminando duplicación de requests en la aplicación principal.', skills: ['Arquitectura UI'] },
        ],
      },
      {
        company: 'Taller Norte', title: 'Frontend Engineer', location: 'Córdoba', start: '2020', end: '2022',
        achievements: [
          { text: 'Migré el panel de gestión de clientes de jQuery a React y TypeScript sin interrumpir el servicio a 12.000 cuentas activas.', skills: ['React', 'TypeScript'] },
          { text: 'Estandaricé la integración con APIs REST y manejo de errores, recortando en un 35% las llamadas duplicadas y mejorando la retención.', skills: ['APIs REST', 'Arquitectura UI'] },
          { text: 'Mentoreé a 3 desarrolladores junior en revisiones de código, pruebas unitarias y buenas prácticas de accesibilidad.', skills: ['Mentoría', 'Code Review'] },
        ],
      },
      {
        company: 'Agencia Sur', title: 'Desarrollador Web', location: 'Córdoba', start: '2018', end: '2020',
        achievements: [
          { text: 'Maqueté y optimicé 11 sitios comerciales con puntaje superior a 95 en Lighthouse y foco en conversión móvil.', skills: ['CSS', 'HTML semántico'] },
          { text: 'Implementé flujos de formularios dinámicos y analítica de eventos para campañas de adquisición B2B.', skills: ['JavaScript', 'Analítica'] },
        ],
      },
      {
        company: 'Freelance', title: 'Desarrollador UI', location: 'Córdoba', start: '2017', end: '2018',
        achievements: [
          { text: 'Desarrollé landing pages y tableros internos a medida para estudios de diseño y pymes locales.', skills: ['HTML', 'CSS', 'JavaScript'] },
        ],
      },
    ],
    education: { school: 'Universidad Nacional de Córdoba', degree: 'Tecnicatura Superior en Programación', start: '2016', end: '2019' },
  },
  {
    id: 'product',
    label: 'Product Manager',
    name: 'Martín Sosa',
    vacancy: 'Senior Product Manager',
    firstMessage: '',
    reply: '',
    contact: 'martin.sosa@ejemplo.com',
    location: 'Montevideo · Híbrido',
    link: 'linkedin.com/in/martinsosa',
    summary: 'Product Manager con 8 años liderando productos B2B SaaS y plataformas de pagos en Latinoamérica. Especializado en descubrimiento continuo, métricas de retención y escalado de equipos.',
    roles: [
      {
        company: 'NubePago', title: 'Senior Product Manager', location: 'Montevideo', start: '2022', end: 'Actualidad',
        achievements: [
          { text: 'Aumenté la conversión del onboarding de comercios del 38% al 61% tras rediseñar la verificación de identidad junto a Riesgo y UX.', skills: ['Product Discovery', 'Fintech', 'Experimentación'] },
          { text: 'Lancé la línea de cobros recurrentes que alcanzó USD 4,2 M en volumen mensual en sus primeros nueve meses.', skills: ['Estrategia de producto', 'Go-to-Market'] },
          { text: 'Coordiné un squad multidisciplinario de 11 personas reduciendo el tiempo de entrega por iniciativa en un 28%.', skills: ['Liderazgo', 'Roadmap', 'SQL'] },
        ],
      },
      {
        company: 'Krono Cloud', title: 'Product Manager', location: 'Remoto', start: '2019', end: '2022',
        achievements: [
          { text: 'Reduje el churn anual en 6 puntos porcentuales al implementar alertas tempranas de uso y planes de adopción guiada.', skills: ['Retención', 'Analítica', 'SaaS B2B'] },
          { text: 'Definí la integración pública vía API que impulsó el 24% de los nuevos contratos enterprise.', skills: ['APIs', 'Stakeholders'] },
        ],
      },
    ],
    education: { school: 'Universidad de la República', degree: 'Licenciatura en Administración y Sistemas', start: '2013', end: '2018' },
  },
  {
    id: 'design',
    label: 'Product Designer',
    name: 'Camila Herrera',
    vacancy: 'Lead Product Designer',
    firstMessage: '',
    reply: '',
    contact: 'camila.herrera@ejemplo.com',
    location: 'Ciudad de México · Remoto',
    link: 'camilaherrera.design',
    summary: 'Product Designer enfocada en productos digitales complejos, investigación con usuarios y sistemas de diseño multiplataforma. Conecto estrategia de negocio con ejecución visual precisa.',
    roles: [
      {
        company: 'Brisa Studio', title: 'Lead Product Designer', location: 'Remoto', start: '2023', end: 'Actualidad',
        achievements: [
          { text: 'Unifiqué la experiencia web y móvil bajo un sistema de diseño en Figma con 90 componentes documentados y tokens compartidos.', skills: ['Figma', 'Design Systems', 'Tokens'] },
          { text: 'Dirigí 32 entrevistas y pruebas moderadas que redujeron en un 47% el tiempo para completar flujos de reportes.', skills: ['UX Research', 'Prototipado', 'Usabilidad'] },
        ],
      },
      {
        company: 'Mercado Solar', title: 'Senior UX/UI Designer', location: 'CDMX', start: '2020', end: '2023',
        achievements: [
          { text: 'Rediseñé el cotizador interactivo elevando los pedidos calificados en un 34% durante el primer trimestre.', skills: ['Diseño UI', 'Arquitectura de información'] },
          { text: 'Facilitación de talleres trimestrales con producto e ingeniería para alinear visión y priorización de mejoras.', skills: ['Product Design', 'Accesibilidad'] },
        ],
      },
    ],
    education: { school: 'Universidad Nacional Autónoma de México', degree: 'Licenciatura en Diseño y Comunicación Visual', start: '2015', end: '2019' },
  },
]

export function generateExampleCv(example: CvExample) {
  const base = createEmptyDocument()
  const sectionNames: Record<string, string> = { experience: 'Experiencia laboral', education: 'Formación', skills: 'Habilidades' }
  const jobs = example.roles.map(({ company, title, location, start, end }, index) => ({
    id: `job-${index}`,
    company,
    roles: [{ id: `role-${index}`, title, location, start, end }],
  }))
  const bank = example.roles.flatMap(({ achievements }, roleIndex) => achievements.map(({ text, skills }, index) => ({
    id: `achievement-${roleIndex}-${index}`,
    entryId: jobs[roleIndex].roles[0].id,
    category: 'Experiencia profesional',
    text,
    skills,
    aliases: [],
  })))
  const fields = [
    { id: 'target', label: 'Puesto', value: example.vacancy, kind: 'text' as const },
    ...(example.location ? [{ id: 'location', label: 'Ubicación', value: example.location, kind: 'text' as const }] : []),
    { id: 'email', label: 'Email', value: example.contact, kind: 'email' as const },
    ...(example.link ? [{ id: 'link', label: 'Sitio', value: example.link, kind: 'link' as const }] : []),
  ]
  const { document, cvId } = buildCv({
    ...base,
    bank,
    sections: base.sections.map((section) => ({ ...section, name: sectionNames[section.id] ?? section.name })),
    profile: {
      ...base.profile,
      name: example.name,
      fields,
      jobs,
      education: [{ id: 'degree', ...example.education }],
    },
  }, {
    title: `${example.name} · ${example.vacancy}`,
    position: example.vacancy,
    summary: example.summary,
    experienceIds: bank.map(({ id }) => id),
  })
  const cv = document.cvs.find(({ id }) => id === cvId)!
  return { snapshot: cv.versions[0].snapshot, sections: document.sections, enabledSections: cv.enabledSections }
}
