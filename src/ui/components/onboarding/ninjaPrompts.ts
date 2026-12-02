import type { AttachedCvFile, DetectedLink } from '../../../domain/onboardingImport'

export type PromptFocusId = 'general' | 'projects' | 'skills' | 'impact' | 'recent'

export type PromptFocusOption = {
  id: PromptFocusId
  label: string
  clause: string
}

export const PROMPT_FOCUS_OPTIONS: PromptFocusOption[] = [
  {
    id: 'general',
    label: 'Todo mi recorrido',
    clause:
      'Revisá lo que recuerdes de nuestras conversaciones sobre mi trabajo —proyectos, problemas que resolví, herramientas y resultados— y comparalo con lo que ya está en mi perfil de Retro Summer Memo para proponer lo que falte.',
  },
  {
    id: 'projects',
    label: 'Proyectos',
    clause:
      'Revisá proyectos, clientes, lanzamientos o decisiones importantes sobre las que conversamos y proponé logros concretos que todavía no estén en mi perfil de Retro Summer Memo.',
  },
  {
    id: 'skills',
    label: 'Habilidades',
    clause:
      'Identificá las herramientas, métodos y habilidades que aplico con frecuencia según nuestras conversaciones, confirmá cuáles reflejan mi práctica real y vinculalas con el puesto o proyecto correspondiente.',
  },
  {
    id: 'impact',
    label: 'Resultados',
    clause:
      'Revisá mis puestos en Retro Summer Memo junto con nuestras conversaciones y ayudame a expresar responsabilidades cotidianas como resultados concretos y verificables, sin inventar datos.',
  },
  {
    id: 'recent',
    label: 'Últimos meses',
    clause:
      'Ayudame a incorporar lo más reciente que todavía no está en mi CV: nuevos roles, proyectos propios, cursos, charlas o responsabilidades nuevas.',
  },
]

export function buildAssistantOnboardingPrompt({
  focus = 'general',
  links = [],
  files = [],
}: {
  focus?: PromptFocusId
  links?: DetectedLink[]
  files?: AttachedCvFile[]
}): string {
  const option = PROMPT_FOCUS_OPTIONS.find((item) => item.id === focus) ?? PROMPT_FOCUS_OPTIONS[0]
  const parts: string[] = [
    'Ayudame a completar mi perfil profesional en Retro Summer Memo usando el contexto de nuestras conversaciones.',
    option.clause,
  ]

  if (links.length > 0) {
    parts.push(
      `Enlaces de referencia: ${links.map((item) => `${item.label} (${item.url})`).join(', ')}.`,
    )
  }

  if (files.length > 0) {
    parts.push(
      `Voy a adjuntar estos archivos de CV anterior en este chat: ${files.map((item) => item.name).join(', ')}.`,
    )
  }

  parts.push(
    'Consultá primero lo que ya tengo guardado para no duplicar información. Haceme preguntas breves, de a una por vez, confirmá cada dato antes de guardarlo y proponé los logros nuevos para que pueda aprobarlos en Retro Summer Memo.',
  )

  return parts.join('\n\n')
}

/** Builds a ChatGPT URL pre-filled with the prompt so the conversation starts immediately. */
export function buildChatGptLaunchUrl(prompt: string): string {
  const encoded = encodeURIComponent(prompt)
  if (encoded.length > 3500) return 'https://chatgpt.com'
  return `https://chatgpt.com/?q=${encoded}`
}
