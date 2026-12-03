import { useEffect, useRef, useState } from 'react'
import type { Experience, ReviewDecision } from '../domain/experiences'
import type { ResumeDocument } from '../domain/model'
import type { DocumentStore, StoreConnection } from '../ports/documentStore'

/** Observes the document. Reading and navigation never call store.save. */
export function useDocumentReader(store: DocumentStore, initial: ResumeDocument) {
  const [doc, setDoc] = useState(initial)
  const docRef = useRef(initial)
  const [connection, setConnection] = useState<StoreConnection>('connecting')
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState(() => new Date())
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    docRef.current = doc
  }, [doc])

  useEffect(() => {
    let active = true
    let loading = false
    const unsubscribe = store.subscribe((rebase) => {
      if (!active) return
      setDoc((current) => {
        const next = rebase(current)
        docRef.current = next
        return next
      })
      setUpdatedAt(new Date())
    }, (status) => { if (active) setConnection(status) })
    async function refresh() {
      if (loading || !active) return
      loading = true
      try {
        const latest = await store.load()
        if (!active) return
        if (!latest) throw new Error('No se encontró el documento de tu cuenta.')
        docRef.current = latest
        setDoc(latest)
        setError('')
        setUpdatedAt(new Date())
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'No se pudieron actualizar tus datos.')
      } finally {
        loading = false
      }
    }
    void refresh()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 30_000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      active = false
      unsubscribe()
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [store, attempt])

  async function reviewExperience(item: Experience, decision: ReviewDecision) {
    try {
      await store.reviewExperience(item, decision)
      setDoc((current) => {
        const next = {
          ...current,
          bank: current.bank.map((existing) =>
            existing.id === item.id ? { ...existing, extra: { ...existing.extra, reviewStatus: decision } } : existing,
          ),
        }
        docRef.current = next
        return next
      })
      setUpdatedAt(new Date())
    } finally {
      setAttempt((value) => value + 1)
    }
  }

  /** Explicit save used by interactive onboarding imports (links, pasted CV/LinkedIn). */
  async function updateDocument(updater: (current: ResumeDocument) => ResumeDocument) {
    const latest = (await store.load()) ?? docRef.current
    const next = updater(latest)
    await store.save(next)
    docRef.current = next
    setDoc(next)
    setError('')
    setUpdatedAt(new Date())
  }

  return { doc, connection, reviewExperience, updateDocument, error, updatedAt, retry: () => setAttempt((value) => value + 1) }
}
