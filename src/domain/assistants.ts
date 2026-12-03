/**
 * The assistants a user can connect to Retro Summer Memo through its MCP server: which plans can
 * add a custom connector and whether it can save (write) or only read, where to add it, and how
 * to open a chat with a request already written. Facts checked against each vendor's docs on
 * 2026-12-03; plans change, so the copy says "hoy".
 */
import type { InboxItem } from './inbox'
import { isAudio, isImage } from './inbox'

export type AssistantId = 'claude' | 'chatgpt' | 'gemini' | 'lechat' | 'other'

/** write: reads and saves · read: only reads · none: this plan cannot add custom connectors. */
export type Capability = 'write' | 'read' | 'none'

export type AssistantPlan = { id: string; label: string; capability: Capability; note?: string }

export type AssistantInfo = {
  id: AssistantId
  name: string
  /** One line under the name. */
  tagline: string
  recommended?: boolean
  plans: AssistantPlan[]
  /** Where to add the connector, step by step (the URL goes where a step says so). */
  steps: string[]
  /** How to use it once added. */
  inChat: string
  /** Things worth knowing before starting. */
  caveats: string[]
  /** Where a new chat starts. Empty: there is no web chat to open. */
  chatUrl: string
}

export const assistants: AssistantInfo[] = [
  {
    id: 'claude',
    name: 'Claude',
    tagline: 'Lee y guarda en tu Memo con cualquier plan, incluso el gratis.',
    recommended: true,
    plans: [
      { id: 'free', label: 'Free', capability: 'write', note: 'Permite un conector personalizado: alcanza para Retro Summer Memo.' },
      { id: 'pro', label: 'Pro', capability: 'write' },
      { id: 'max', label: 'Max', capability: 'write' },
      { id: 'team', label: 'Team o Enterprise', capability: 'write', note: 'Lo agrega un Owner de la organización; después vos tocás "Conectar".' },
    ],
    steps: [
      'Entrá a claude.ai desde la web o la app de escritorio.',
      'Abrí Customize → Connectors (Personalizar → Conectores).',
      'Tocá "Add" → "Add custom connector" (Agregar conector personalizado).',
      'Pegá la URL del conector y confirmá.',
      'Tocá "Connect" e iniciá sesión en Retro Summer Memo para darle acceso.',
    ],
    inChat: 'En cada chat: botón "+" → Connectors → activá Retro Summer Memo. Podés elegir si te pide permiso antes de guardar.',
    caveats: ['Una vez agregado en la web, también funciona en la app del celular.'],
    chatUrl: 'https://claude.ai/new',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    tagline: 'Para guardar necesitás un plan Business, Enterprise o Edu.',
    plans: [
      { id: 'free', label: 'Free o Go', capability: 'none', note: 'Hoy estos planes no permiten agregar conectores MCP propios.' },
      { id: 'plus', label: 'Plus', capability: 'none', note: 'Hoy Plus no permite agregar conectores MCP propios con escritura. Para la magia completa gratis, usá Claude.' },
      { id: 'pro', label: 'Pro', capability: 'read', note: 'Pro puede leer tu Memo, pero no guardar cambios.' },
      { id: 'business', label: 'Business', capability: 'write', note: 'Solo un admin u owner del espacio puede crearlo; después lo instalás.' },
      { id: 'enterprise', label: 'Enterprise o Edu', capability: 'write', note: 'Necesitás el permiso "Create plugins with MCPs" (un admin lo habilita).' },
    ],
    steps: [
      'Entrá a chatgpt.com desde la computadora (no se puede agregar desde la app del celular).',
      'Abrí chatgpt.com/plugins y tocá "+" → "Add custom MCP server".',
      'Nombre: Retro Summer Memo. Pegá la URL del conector y elegí autenticación OAuth.',
      'Aceptá "I understand…" y tocá "Create as a plugin". Después instalalo.',
      'Iniciá sesión en Retro Summer Memo cuando te lo pida.',
    ],
    inChat: 'En el chat, mencioná @Retro Summer Memo en tu mensaje. ChatGPT te pide confirmar cada vez que guarda.',
    caveats: ['La selección vale por mensaje: si no lo usa, volvé a mencionarlo.'],
    chatUrl: 'https://chatgpt.com/',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    tagline: 'Con cuentas personales, en Estados Unidos y en inglés.',
    plans: [
      { id: 'personal', label: 'Cuenta personal', capability: 'write', note: 'Hoy solo en EE.UU., en inglés y con el historial activado. Te pide confirmar cada guardado.' },
      { id: 'workspace', label: 'Cuenta de trabajo o estudio', capability: 'none', note: 'No disponible en cuentas de Google Workspace.' },
    ],
    steps: [
      'Entrá a gemini.google.com desde la web.',
      'Abrí Settings → Connected Apps.',
      'Tocá "Add a custom app" y pegá la URL del conector.',
      'Iniciá sesión en Retro Summer Memo cuando te lo pida.',
    ],
    inChat: 'En el chat, escribí @ y elegí Retro Summer Memo.',
    caveats: ['Se agrega desde la web; después también se usa en el celular.'],
    chatUrl: 'https://gemini.google.com/app',
  },
  {
    id: 'lechat',
    name: 'Le Chat',
    tagline: 'De Mistral: lee y guarda con cualquier plan.',
    plans: [
      { id: 'free', label: 'Free, Pro o Student', capability: 'write' },
      { id: 'team', label: 'Team o Enterprise', capability: 'write', note: 'Lo habilita un admin de la organización.' },
    ],
    steps: [
      'Entrá a chat.mistral.ai.',
      'Abrí Connectors → "+ Add Connector" → "Custom MCP Connector".',
      'Pegá la URL del conector y elegí OAuth.',
      'Iniciá sesión en Retro Summer Memo cuando te lo pida.',
    ],
    inChat: 'En el chat: botón de herramientas → tildá Retro Summer Memo, o escribí /RetroSummerMemo.',
    caveats: [],
    chatUrl: 'https://chat.mistral.ai/chat',
  },
  {
    id: 'other',
    name: 'Otro',
    tagline: 'Cursor, VS Code, Goose o cualquier cliente MCP con OAuth.',
    plans: [{ id: 'any', label: 'Cualquier cliente MCP', capability: 'write', note: 'Necesita soportar servidores MCP remotos (HTTP) con inicio de sesión OAuth.' }],
    steps: [
      'Agregá un servidor MCP remoto (Streamable HTTP) en tu cliente.',
      'Pegá la URL del conector.',
      'Iniciá sesión en Retro Summer Memo cuando te lo pida.',
    ],
    inChat: 'Pedile a tu asistente que use Retro Summer Memo.',
    caveats: [],
    chatUrl: '',
  },
]

export function assistantById(id: string): AssistantInfo {
  return assistants.find((item) => item.id === id) ?? assistants[0]
}

export function planOf(assistant: AssistantInfo, planId: string): AssistantPlan {
  return assistant.plans.find((plan) => plan.id === planId) ?? assistant.plans[0]
}

export function capabilityOf(assistantId: string, planId: string): Capability {
  return planOf(assistantById(assistantId), planId).capability
}

export const capabilityLabels: Record<Capability, string> = {
  write: 'Puede leer y guardar',
  read: 'Solo puede leer',
  none: 'No disponible con este plan',
}

/** Which assistant an authorized OAuth client is, from the name it registered with. */
export function matchConnectedApp(name: string): AssistantId {
  const key = name.toLocaleLowerCase()
  if (key.includes('claude') || key.includes('anthropic')) return 'claude'
  if (key.includes('chatgpt') || key.includes('openai')) return 'chatgpt'
  if (key.includes('gemini') || key.includes('google')) return 'gemini'
  if (key.includes('mistral') || key.includes('le chat')) return 'lechat'
  return 'other'
}

/** Longest encoded prompt each chat takes in its link; longer ones open an empty chat (the prompt is on the clipboard). */
const PREFILL_LIMIT: Partial<Record<AssistantId, number>> = { chatgpt: 3500, claude: 12000 }

/**
 * Where to open a chat with the prompt: ChatGPT and Claude take it in the link (it is written, not
 * sent); the rest open a new chat and the prompt goes on the clipboard. Empty url: nothing to open.
 */
export function launchUrl(assistantId: AssistantId, prompt: string): { url: string; prefilled: boolean } {
  const assistant = assistantById(assistantId)
  const encoded = encodeURIComponent(prompt)
  const limit = PREFILL_LIMIT[assistantId]
  if (assistantId === 'chatgpt' && limit && encoded.length <= limit) return { url: `https://chatgpt.com/?q=${encoded}`, prefilled: true }
  if (assistantId === 'claude' && limit && encoded.length <= limit) return { url: `https://claude.ai/new?q=${encoded}`, prefilled: true }
  return { url: assistant.chatUrl, prefilled: false }
}

export type InboxSummary = {
  files: string[]
  notes: number
  links: string[]
  dictations: number
  audios: number
  images: number
}

export function summarizeInbox(items: Pick<InboxItem, 'kind' | 'name' | 'text' | 'mimeType'>[]): InboxSummary {
  const summary: InboxSummary = { files: [], notes: 0, links: [], dictations: 0, audios: 0, images: 0 }
  for (const item of items) {
    if (item.kind === 'text') summary.notes++
    else if (item.kind === 'link') summary.links.push(item.text)
    else if (item.kind === 'dictation') summary.dictations++
    else if (isAudio(item)) summary.audios++
    else if (isImage(item)) summary.images++
    else summary.files.push(item.name)
  }
  return summary
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

/** "2 archivos (CV.pdf, LinkedIn.pdf), 1 nota y 3 links", or "" when nothing was uploaded. */
export function describeUploads(summary: InboxSummary): string {
  const parts: string[] = []
  if (summary.files.length) parts.push(`${plural(summary.files.length, 'archivo', 'archivos')} (${summary.files.slice(0, 4).join(', ')}${summary.files.length > 4 ? '…' : ''})`)
  if (summary.notes) parts.push(plural(summary.notes, 'nota', 'notas'))
  if (summary.links.length) parts.push(plural(summary.links.length, 'link', 'links'))
  if (summary.dictations) parts.push(plural(summary.dictations, 'audio dictado', 'audios dictados'))
  if (summary.audios) parts.push(plural(summary.audios, 'audio grabado', 'audios grabados'))
  if (summary.images) parts.push(plural(summary.images, 'imagen', 'imágenes'))
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`
}

/**
 * The request that starts the Memo in the user's assistant: it names the app (so the assistant
 * picks the connector), says what was uploaded and how to read it, and how to proceed.
 */
export function buildMemoPrompt({ assistantId, summary }: { assistantId: AssistantId; summary: InboxSummary }): string {
  const app = assistantId === 'chatgpt' ? 'la app Retro Summer Memo' : assistantId === 'claude' ? 'el conector Retro Summer Memo' : 'Retro Summer Memo'
  const uploads = describeUploads(summary)
  const lines = [`Usá ${app}.`]
  if (uploads) {
    lines.push(
      `Te dejé material para mi Memo: ${uploads}. Leelo con read_inbox y actualizá mi Memo con todo: trabajos, logros con números, proyectos, estudios e intereses.`,
    )
  } else {
    lines.push('Quiero armar mi Memo: fijate qué tengo (get_started) y preguntame por mis trabajos, logros, proyectos, estudios e intereses, de a poco.')
  }
  lines.push('Antes de guardar, contame en pocas líneas qué vas a cargar y preguntame lo que falte. No inventes nada.')
  lines.push('Cuando termines, mostrame mi Memo (show_memo). De ahora en más, cuando te cuente algo de mi vida profesional, ofrecé sumarlo a mi Memo.')
  return lines.join('\n\n')
}
