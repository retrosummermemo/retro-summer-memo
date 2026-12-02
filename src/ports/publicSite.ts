import type { PublicSitePayload } from '../domain/personalSite'

/** Resolves a published personal site from a custom hostname (e.g. mateovidal.com). */
export interface PublicSiteStore {
  loadByDomain(domain: string): Promise<PublicSitePayload | null>
}
