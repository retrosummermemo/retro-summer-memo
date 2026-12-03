import type { AuthGateway, Session, SocialProvider } from '../ports/auth'

export const LOCAL_SESSION_KEY = 'resume.localSession.v1'

/**
 * In-browser session used when Supabase isn't configured (local dev / demo).
 * Keeps the full sign-in -> onboarding -> workspace -> sign-out flow exercisable locally.
 */
export function createLocalAuth(storage: Storage = window.localStorage, key = LOCAL_SESSION_KEY): AuthGateway {
  const listeners = new Set<(session: Session | null) => void>()

  function read(): Session | null {
    try {
      const raw = storage.getItem(key)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<Session>
      if (typeof parsed.userId === 'string' && typeof parsed.email === 'string') {
        return { userId: parsed.userId, email: parsed.email }
      }
      return null
    } catch {
      return null
    }
  }

  function write(session: Session | null) {
    try {
      if (session) storage.setItem(key, JSON.stringify(session))
      else storage.removeItem(key)
    } catch {
      // Ignore storage quota / privacy errors in local demo mode.
    }
    for (const listener of listeners) listener(session)
  }

  return {
    async providers() {
      return { email: true, social: ['google', 'github'] as SocialProvider[] }
    },
    async current() {
      return read()
    },
    onChange(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async signInWithEmail(email) {
      const address = email.trim().toLowerCase()
      write({ userId: `local:${address}`, email: address })
    },
    async signInWithProvider(provider) {
      const email = provider === 'github' ? 'dev@github.local' : 'vos@gmail.local'
      write({ userId: `local:${provider}`, email })
    },
    async signOut() {
      write(null)
    },
  }
}
