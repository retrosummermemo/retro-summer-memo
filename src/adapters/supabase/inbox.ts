import type { SupabaseClient } from '@supabase/supabase-js'
import { inboxPath, readInboxItem, type InboxItem, type NewInboxItem } from '../../domain/inbox'
import type { InboxStore } from '../../ports/inbox'

export const INBOX_BUCKET = 'memo-inbox'
const COLUMNS = 'id,created_at,kind,name,text,mime_type,size,storage_path,status,processed_at'

/** The inbox in Supabase: rows in memo_inbox, files in the private memo-inbox bucket (RLS and storage policies scope both to the user). */
export function createSupabaseInbox(client: SupabaseClient, userId: string): InboxStore {
  return {
    async list(options = {}) {
      let query = client.from('memo_inbox').select(COLUMNS).eq('user_id', userId).order('created_at', { ascending: false }).limit(200)
      if (options.status && options.status !== 'all') query = query.eq('status', options.status)
      const { data, error } = await query
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return []
        throw new Error(`No se pudo leer lo que subiste: ${error.message}`)
      }
      return (data ?? []).map((row) => readInboxItem(row as Record<string, unknown>))
    },

    async add(item: NewInboxItem, file?: Blob) {
      const id = crypto.randomUUID()
      let storagePath = ''
      if (file) {
        storagePath = inboxPath(userId, id, item.name)
        const { error } = await client.storage.from(INBOX_BUCKET).upload(storagePath, file, {
          contentType: item.mimeType || file.type || 'application/octet-stream',
          upsert: false,
        })
        if (error) throw new Error(`No se pudo subir ${item.name}: ${error.message}`)
      }
      const row = {
        user_id: userId,
        id,
        kind: item.kind,
        name: item.name,
        text: item.text,
        mime_type: item.mimeType ?? file?.type ?? '',
        size: item.size ?? file?.size ?? item.text.length,
        storage_path: storagePath,
        status: 'new',
      }
      const { data, error } = await client.from('memo_inbox').insert(row).select(COLUMNS).single()
      if (error) {
        if (storagePath) await client.storage.from(INBOX_BUCKET).remove([storagePath])
        throw new Error(`No se pudo guardar ${item.name || 'la nota'}: ${error.message}`)
      }
      return readInboxItem(data as Record<string, unknown>)
    },

    async remove(id: string) {
      const { data } = await client.from('memo_inbox').select('storage_path').eq('user_id', userId).eq('id', id).maybeSingle()
      const path = (data as { storage_path?: string } | null)?.storage_path
      if (path) await client.storage.from(INBOX_BUCKET).remove([path])
      const { error } = await client.from('memo_inbox').delete().eq('user_id', userId).eq('id', id)
      if (error) throw new Error(`No se pudo quitar: ${error.message}`)
    },

    async markProcessed(ids: string[], at: string) {
      if (ids.length === 0) return
      const { error } = await client.from('memo_inbox').update({ status: 'processed', processed_at: at }).eq('user_id', userId).in('id', ids)
      if (error) throw new Error(`No se pudo marcar como leído: ${error.message}`)
    },

    async read(item: InboxItem) {
      if (!item.storagePath) return null
      const { data, error } = await client.storage.from(INBOX_BUCKET).download(item.storagePath)
      if (error || !data) return null
      return new Uint8Array(await data.arrayBuffer())
    },

    async fileUrl(item: InboxItem, seconds = 3600) {
      if (!item.storagePath) return null
      const { data, error } = await client.storage.from(INBOX_BUCKET).createSignedUrl(item.storagePath, seconds)
      return error || !data ? null : data.signedUrl
    },

    subscribe(onChange) {
      const channel = client
        .channel(`inbox:${userId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'memo_inbox', filter: `user_id=eq.${userId}` }, () => onChange())
        .subscribe()
      return () => {
        void client.removeChannel(channel)
      }
    },
  }
}
