import type { InboxItem, NewInboxItem } from '../domain/inbox'
import type { InboxStore } from '../ports/inbox'

/**
 * An inbox kept in memory: for the browser-only mode (no assistant can reach it there) and tests.
 * Files are kept as their bytes.
 */
export function createMemoryInbox(seed: InboxItem[] = []): InboxStore & { files: Map<string, Uint8Array> } {
  let items = [...seed]
  const files = new Map<string, Uint8Array>()
  const listeners = new Set<() => void>()
  const changed = () => listeners.forEach((listener) => listener())
  return {
    files,
    async list(options = {}) {
      const status = options.status ?? 'all'
      return [...items]
        .filter((item) => status === 'all' || item.status === status)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async add(input: NewInboxItem, file?: Blob) {
      const id = crypto.randomUUID()
      const item: InboxItem = {
        id,
        createdAt: new Date().toISOString(),
        kind: input.kind,
        name: input.name,
        text: input.text,
        mimeType: input.mimeType ?? file?.type ?? '',
        size: input.size ?? file?.size ?? input.text.length,
        storagePath: file ? `memory/${id}/${input.name}` : '',
        status: 'new',
      }
      if (file) files.set(item.storagePath, new Uint8Array(await file.arrayBuffer()))
      items = [...items, item]
      changed()
      return item
    },
    async remove(id: string) {
      const item = items.find((candidate) => candidate.id === id)
      if (item?.storagePath) files.delete(item.storagePath)
      items = items.filter((candidate) => candidate.id !== id)
      changed()
    },
    async markProcessed(ids: string[], at: string) {
      const marked = new Set(ids)
      items = items.map((item) => (marked.has(item.id) ? { ...item, status: 'processed', processedAt: at } : item))
      changed()
    },
    async read(item: InboxItem) {
      return files.get(item.storagePath) ?? null
    },
    async fileUrl() {
      return null
    },
    subscribe(onChange) {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}
