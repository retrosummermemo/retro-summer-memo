import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizeCustomDomain, parsePublicSitePayload } from '../../domain/personalSite'
import type { PublicSiteStore } from '../../ports/publicSite'

export function createSupabasePublicSiteStore(client: SupabaseClient): PublicSiteStore {
  return {
    async loadByDomain(domain: string) {
      const normalized = normalizeCustomDomain(domain)
      if (!normalized) return null
      const { data, error } = await client.rpc('get_published_site', { p_domain: normalized })
      if (error) throw new Error(`No se pudo cargar el sitio público: ${error.message}`)
      return parsePublicSitePayload(data)
    },
  }
}
