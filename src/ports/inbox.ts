import type { InboxItem, NewInboxItem } from '../domain/inbox'

/** Where the onboarding inbox lives. The web adds to it; the MCP reads it and marks what it used. */
export interface InboxStore {
  /** Newest first. */
  list(options?: { status?: 'new' | 'processed' | 'all' }): Promise<InboxItem[]>
  /** Saves a note, link or dictation; with `file`, uploads it too. */
  add(item: NewInboxItem, file?: Blob): Promise<InboxItem>
  remove(id: string): Promise<void>
  markProcessed(ids: string[], at: string): Promise<void>
  /** The file's bytes, or null when the item has none. */
  read(item: InboxItem): Promise<Uint8Array | null>
  /** A temporary link to the file, or null. */
  fileUrl(item: InboxItem, seconds?: number): Promise<string | null>
  /** Notifies changes made elsewhere (the assistant marking items read). Returns an unsubscribe function. */
  subscribe?(onChange: () => void): () => void
}
