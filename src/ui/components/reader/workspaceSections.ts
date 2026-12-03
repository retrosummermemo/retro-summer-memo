import type { ReaderRoute } from '../../../domain/readerRoute'

export const workspaceSections = [
  { view: 'home', label: 'Home', description: 'Pantallazo rápido con insights clave de todas tus secciones.' },
  { view: 'memo', label: 'Memo', description: 'Todo lo que le contaste a tu IA sobre tu vida profesional, y dónde quedó guardado.' },
  { view: 'applications', label: 'Postulaciones', description: 'Seguimiento vivo de cada búsqueda, etapa actual, envíos y próximas instancias.' },
  { view: 'career', label: 'Mi Perfil', description: 'Tu perfil profesional, tu Master CV y tus work experiences.' },
  { view: 'updates', label: 'Novedades', description: 'Logros y habilidades detectados en tus chats para aprobar e incluir en tu Master.' },
  { view: 'cvs', label: 'Instancias', description: 'CVs a medida para cada búsqueda, nivel de matcheo y versiones.' },
  { view: 'site', label: 'Mi sitio', description: 'Tu página personal y lado marketing publicada en tu propio dominio.' },
  { view: 'integrations', label: 'Integraciones', description: 'Conectá ChatGPT, Claude, Grok y Google (Gmail y Calendar) para trackear tus postulaciones y mantener tu carrera al día.' },
  { view: 'settings', label: 'Configuración', description: 'Etapas de tus postulaciones, auto-update de habilidades y preferencias.' },
] as const satisfies ReadonlyArray<{ view: ReaderRoute['view']; label: string; description: string }>
