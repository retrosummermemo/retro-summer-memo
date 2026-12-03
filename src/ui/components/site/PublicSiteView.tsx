import { useEffect, useState } from 'react'
import type { PublicSitePayload } from '../../../domain/personalSite'
import type { PublicSiteStore } from '../../../ports/publicSite'
import { LogoMark } from '../brand/Brand'
import { PersonalSiteRenderer } from './PersonalSiteRenderer'

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; payload: PublicSitePayload }
  | { status: 'not-found' }
  | { status: 'error'; message: string }

export function PublicSiteView({ host, store }: { host: string; store: PublicSiteStore }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    store.loadByDomain(host).then(
      (payload) => {
        if (!active) return
        if (!payload) {
          setState({ status: 'not-found' })
          return
        }
        setState({ status: 'ready', payload })
      },
      (error: unknown) => {
        if (!active) return
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'No se pudo cargar este sitio.',
        })
      },
    )
    return () => {
      active = false
    }
  }, [host, store])

  useEffect(() => {
    if (state.status !== 'ready') return
    const { displayName, tagline, bio } = state.payload
    const nextTitle = tagline ? `${displayName} — ${tagline}` : displayName
    document.title = nextTitle
    const desc = document.querySelector('meta[name="description"]')
    if (desc && (bio || tagline)) {
      desc.setAttribute('content', bio || tagline)
    }
  }, [state])

  if (state.status === 'loading') {
    return (
      <div className="signin workspace-theme">
        <div className="signin-card">
          <LogoMark size={28} />
          <p>Cargando {host}…</p>
        </div>
      </div>
    )
  }

  if (state.status === 'ready') {
    return <PersonalSiteRenderer payload={state.payload} />
  }

  return (
    <div className="signin workspace-theme">
      <div className="signin-card">
        <LogoMark size={28} />
        <h1>{state.status === 'error' ? 'No pudimos abrir este sitio' : 'Sitio todavía no publicado'}</h1>
        <p className="signin-hint">
          {state.status === 'error'
            ? state.message
            : `No encontramos una página personal publicada para ${host}. Si sos su dueño, configuralo y publicalo desde la sección «Mi sitio».`}
        </p>
        <div className="signin-actions">
          <a href="https://retro-summer-memo.com" className="button primary">
            Ir a Retro Summer Memo
          </a>
        </div>
      </div>
    </div>
  )
}
