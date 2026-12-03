import { useCallback, useEffect, useState } from 'react'
import { readReaderRoute, readerLink, type ReaderRoute } from '../domain/readerRoute'

export function useReaderRoute() {
  const [route, setRoute] = useState(() => readReaderRoute(window.location.search))
  useEffect(() => {
    const read = () => setRoute(readReaderRoute(window.location.search))
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])
  const navigate = useCallback((next: ReaderRoute, replace = false) => {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', readerLink(next))
    setRoute(next)
  }, [])
  return { route, navigate }
}
