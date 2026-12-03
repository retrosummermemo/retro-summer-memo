/**
 * The inbox: what the user drops in the web onboarding (notes, links, dictated stories, old CVs,
 * LinkedIn exports, screenshots…) for their assistant to read through the MCP and turn into the
 * Memo. Text is read in the browser when it can be; files are kept so the assistant can open them.
 */

export type InboxKind = 'text' | 'link' | 'dictation' | 'file'

export type InboxItem = {
  id: string
  createdAt: string
  kind: InboxKind
  /** File name, link label, or a short title of the note. */
  name: string
  /** The note, the link, the dictation, or the text read from the file ("" when it could not be read). */
  text: string
  mimeType: string
  size: number
  /** Where the file is stored ("" for notes and links). */
  storagePath: string
  status: 'new' | 'processed'
  processedAt?: string
}

export type NewInboxItem = Pick<InboxItem, 'kind' | 'name' | 'text'> & Partial<Pick<InboxItem, 'mimeType' | 'size'>>

/** Kinds of files the assistant can see as images when the MCP hands them over. */
export const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

/** Largest image handed to the assistant inline (base64 grows it by a third). */
export const INLINE_IMAGE_LIMIT = 3 * 1024 * 1024

/** Longest text handed over per item; longer ones are cut and say so. */
export const INBOX_TEXT_LIMIT = 60_000

export function isAudio(item: Pick<InboxItem, 'mimeType' | 'name'>): boolean {
  return item.mimeType.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|opus|webm|aac|flac)$/i.test(item.name)
}

export function isImage(item: Pick<InboxItem, 'mimeType'>): boolean {
  return imageTypes.has(item.mimeType)
}

/** A one-line description for lists and prompts. */
export function describeInboxItem(item: InboxItem): string {
  if (item.kind === 'link') return `Link: ${item.text}`
  if (item.kind === 'dictation') return `Audio dictado (${wordCount(item.text)} palabras)`
  if (item.kind === 'text') return `Nota (${wordCount(item.text)} palabras)`
  if (isAudio(item)) return `Audio: ${item.name}`
  if (isImage(item)) return `Imagen: ${item.name}`
  return item.text ? `Archivo: ${item.name} (${wordCount(item.text)} palabras leídas)` : `Archivo: ${item.name}`
}

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

/** Storage path of a file: the user's folder (storage policies check it), the item, a safe name. */
export function inboxPath(userId: string, itemId: string, fileName: string): string {
  const safe = fileName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'archivo'
  return `${userId}/${itemId}/${safe}`
}

export function readInboxItem(row: Record<string, unknown>): InboxItem {
  const kind = row.kind === 'link' || row.kind === 'dictation' || row.kind === 'file' ? row.kind : 'text'
  return {
    id: String(row.id),
    createdAt: toIso(row.created_at),
    kind,
    name: typeof row.name === 'string' ? row.name : '',
    text: typeof row.text === 'string' ? row.text : '',
    mimeType: typeof row.mime_type === 'string' ? row.mime_type : '',
    size: typeof row.size === 'number' ? row.size : Number(row.size ?? 0) || 0,
    storagePath: typeof row.storage_path === 'string' ? row.storage_path : '',
    status: row.status === 'processed' ? 'processed' : 'new',
    ...(row.processed_at ? { processedAt: toIso(row.processed_at) } : {}),
  }
}

function toIso(value: unknown): string {
  if (typeof value !== 'string' || !value) return new Date(0).toISOString()
  const time = Date.parse(value)
  return Number.isNaN(time) ? value : new Date(time).toISOString()
}
