/** Stable links shared by the reader and MCP. Query params survive authentication redirects. */
export type ReaderRoute =
  | { view: 'home' }
  | { view: 'applications'; applicationId?: string }
  | { view: 'cvs'; cvId?: string; versionId?: string }
  | { view: 'site' }
  | { view: 'integrations' }
  | { view: 'settings' }
  | { view: 'profile' }
  | { view: 'career' }
  | { view: 'updates' }
  | { view: 'achievements' }
  | { view: 'onboarding' }
  | { view: 'memo' }

export function hasReaderRoute(search: string): boolean {
  const params = new URLSearchParams(search)
  return params.has('view') || params.has('application')
}

export function isLoginRoute(pathname: string, search: string): boolean {
  if (/^\/login\/?$/i.test(pathname)) return true
  return new URLSearchParams(search).get('view') === 'login'
}

export function loginLink(base = ''): string {
  return `${base}/?view=login`
}

export function readReaderRoute(search: string): ReaderRoute {
  const params = new URLSearchParams(search)
  if (params.get('view') === 'home') return { view: 'home' }
  if (params.get('view') === 'onboarding') return { view: 'onboarding' }
  if (params.get('view') === 'memo') return { view: 'memo' }
  if (params.get('view') === 'site') return { view: 'site' }
  if (params.get('view') === 'integrations') return { view: 'integrations' }
  if (params.get('view') === 'settings') return { view: 'settings' }
  if (params.get('view') === 'achievements') return { view: 'achievements' }
  if (params.get('view') === 'profile') return { view: 'profile' }
  if (params.get('view') === 'career') return { view: 'career' }
  if (params.get('view') === 'updates') return { view: 'updates' }
  if (params.get('view') === 'cvs') return {
    view: 'cvs', cvId: params.get('cv') || undefined, versionId: params.get('version') || undefined,
  }
  return { view: 'applications', applicationId: params.get('application') || undefined }
}

export function readerLink(route: ReaderRoute, base = ''): string {
  const params = new URLSearchParams({ view: route.view })
  if (route.view === 'cvs') {
    if (route.cvId) params.set('cv', route.cvId)
    if (route.versionId) params.set('version', route.versionId)
  }
  if (route.view === 'applications' && route.applicationId) params.set('application', route.applicationId)
  return `${base}/?${params}`
}
