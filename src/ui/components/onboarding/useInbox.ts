import { useCallback, useEffect, useState } from 'react'
import type { InboxItem, NewInboxItem } from '../../../domain/inbox'
import type { InboxStore } from '../../../ports/inbox'

/** Something on its way to the inbox, shown while it uploads (or when it failed). */
export type Uploading = { key: string; name: string; error?: string }

/**
 * The user's inbox, kept fresh: changes made elsewhere (the assistant marking items read) arrive
 * through the store's subscription, with a slow poll as a fallback.
 */
export function useInbox(inbox: InboxStore | undefined) {
  const [items, setItems] = useState<InboxItem[] | null>(inbox ? null : [])
  const [uploading, setUploading] = useState<Uploading[]>([])

  const refresh = useCallback(async () => {
    if (!inbox) return
    try {
      setItems(await inbox.list({ status: 'all' }))
    } catch {
      setItems((current) => current ?? [])
    }
  }, [inbox])

  useEffect(() => {
    if (!inbox) return
    // Load once, then keep in sync; the first state update happens after the async call returns.
    const first = window.setTimeout(() => void refresh(), 0)
    const unsubscribe = inbox.subscribe?.(() => void refresh())
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 8000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      unsubscribe?.()
    }
  }, [inbox, refresh])

  async function add(input: NewInboxItem, file?: Blob): Promise<InboxItem | null> {
    if (!inbox) return null
    const key = crypto.randomUUID()
    setUploading((current) => [...current, { key, name: input.name || 'Nota' }])
    try {
      const item = await inbox.add(input, file)
      setItems((current) => [item, ...(current ?? []).filter((existing) => existing.id !== item.id)])
      setUploading((current) => current.filter((entry) => entry.key !== key))
      return item
    } catch (reason) {
      const error = reason instanceof Error ? reason.message : 'No se pudo subir.'
      setUploading((current) => current.map((entry) => (entry.key === key ? { ...entry, error } : entry)))
      return null
    }
  }

  async function remove(id: string) {
    if (!inbox) return
    setItems((current) => (current ?? []).filter((item) => item.id !== id))
    try {
      await inbox.remove(id)
    } finally {
      void refresh()
    }
  }

  function dismissFailed(key: string) {
    setUploading((current) => current.filter((entry) => entry.key !== key))
  }

  return { items, uploading, add, remove, refresh, dismissFailed }
}
