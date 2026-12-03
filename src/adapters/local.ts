import type { ResumeDocument } from '../domain/model'
import { reviewStatus } from '../domain/experiences'
import { parseDocument } from '../domain/parse'
import { normalizeCustomDomain, toPublicSitePayload } from '../domain/personalSite'
import type { DocumentStore } from '../ports/documentStore'
import type { PublicSiteStore } from '../ports/publicSite'

export const LOCAL_STORAGE_KEY = 'resume.v1'

/** Document kept in this browser's localStorage (the app's original storage). */
export function createLocalStore(storage: Storage = window.localStorage, key = LOCAL_STORAGE_KEY): DocumentStore {
  return {
    label: 'este navegador',
    async load() {
      return readStoredDocument(storage, key)
    },
    async save(document) {
      try {
        storage.setItem(key, JSON.stringify(document))
      } catch (error) {
        throw new Error(
          error instanceof DOMException && error.name === 'QuotaExceededError'
            ? 'Browser storage is full. Delete old CV versions or move to Supabase.'
            : 'Browser storage is unavailable.',
          { cause: error },
        )
      }
    },
    async reviewExperience(expected, decision) {
      const latest = readStoredDocument(storage, key)
      const current = latest?.bank.find(item => item.id === expected.id)
      if (!latest || !current || reviewStatus(current) !== 'pending' || JSON.stringify(current) !== JSON.stringify(expected)) {
        throw new Error('El logro cambió. Revisá la versión actual antes de decidir.')
      }
      current.extra = { ...current.extra, reviewStatus: decision }
      storage.setItem(key, JSON.stringify(latest))
    },
    subscribe(_onRemote, onConnection) {
      onConnection?.('local')
      return () => {}
    },
  }
}

/** The document saved in this browser, if any — used to import it into another backend. */
export function readStoredDocument(storage: Storage = window.localStorage, key = LOCAL_STORAGE_KEY): ResumeDocument | null {
  try {
    const raw = storage.getItem(key)
    return raw ? parseDocument(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

/** Resolves a locally saved personal site by custom domain (for offline / local dev preview). */
export function createLocalPublicSiteStore(storage: Storage = window.localStorage, key = LOCAL_STORAGE_KEY): PublicSiteStore {
  return {
    async loadByDomain(domain: string) {
      const target = normalizeCustomDomain(domain)
      if (!target) return null
      const doc = readStoredDocument(storage, key)
      if (!doc || !doc.personalSite.published) return null
      if (normalizeCustomDomain(doc.personalSite.customDomain) !== target) return null
      return toPublicSitePayload(doc.personalSite, doc.profile)
    },
  }
}
