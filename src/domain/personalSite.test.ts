import { describe, expect, it } from 'vitest'
import { createLocalPublicSiteStore, createLocalStore } from '../adapters/local'
import { diffTables, fromTables, toTables } from '../adapters/supabase/rows'
import { createEmptyDocument } from './model'
import { parseDocument } from './parse'
import {
  createDirectorsCutStarter,
  detectPublicSiteHost,
  isAppHost,
  isValidCustomDomain,
  normalizeCustomDomain,
  parsePersonalSite,
  toPublicSitePayload,
} from './personalSite'
import { memoryStorage } from '../test/memoryStorage'
import { sampleDocument, settled } from '../test/sample'

describe('personalSite domain & host routing', () => {
  it('normalizes and validates custom domains', () => {
    expect(normalizeCustomDomain(' https://Bio.MateoVidal.com/about?x=1 ')).toBe('bio.mateovidal.com')
    expect(normalizeCustomDomain('bio.mateovidal.com.')).toBe('bio.mateovidal.com')
    expect(isValidCustomDomain('bio.mateovidal.com')).toBe(true)
    expect(isValidCustomDomain('mateovidal.com')).toBe(true)
    expect(isValidCustomDomain('localhost')).toBe(false)
    expect(isValidCustomDomain('not a domain')).toBe(false)
  })

  it('distinguishes app hosts from custom user domains', () => {
    expect(isAppHost('localhost')).toBe(true)
    expect(isAppHost('retro-summer-memo.com')).toBe(true)
    expect(isAppHost('www.retro-summer-memo.com')).toBe(true)
    expect(isAppHost('retro-summer-memo-git-main.vercel.app')).toBe(true)
    expect(isAppHost('bio.mateovidal.com')).toBe(false)

    expect(detectPublicSiteHost('retro-summer-memo.com', '')).toBeNull()
    expect(detectPublicSiteHost('bio.mateovidal.com', '')).toBe('bio.mateovidal.com')
    expect(detectPublicSiteHost('localhost', '?site_host=bio.mateovidal.com')).toBe('bio.mateovidal.com')
  })

  it('builds a sanitized public payload without leaking private profile fields', () => {
    const doc = sampleDocument()
    const starter = createDirectorsCutStarter(doc.profile.name, 'bio.mateovidal.com', 'https://example.com/photo.jpg')
    const payload = toPublicSitePayload({ ...starter, showCareerHighlights: true }, doc.profile)

    expect(payload.displayName).toBe('Ada Lovelace')
    expect(payload.avatarUrl).toBe('https://example.com/photo.jpg')
    expect(payload.bio).toContain('Ada')
    expect(payload.careerHighlights).toEqual([
      { company: 'Analytical Engines', title: 'Engineer', start: '1842', end: '1843' },
    ])
    expect(JSON.stringify(payload)).not.toContain('ada@example.com')

    const withoutCareer = toPublicSitePayload({ ...starter, showCareerHighlights: false }, doc.profile)
    expect(withoutCareer.careerHighlights).toEqual([])
  })

  it('round-trips personalSite through parseDocument and Supabase row mapping', () => {
    const base = sampleDocument()
    const site = {
      ...createDirectorsCutStarter('Mateo Vidal', 'bio.mateovidal.com', 'https://example.com/avatar.jpg'),
      published: true,
    }
    const doc = { ...base, personalSite: site }

    const parsed = parseDocument(JSON.parse(JSON.stringify(doc)))
    expect(parsed.personalSite).toEqual(site)

    const tables = toTables(doc)
    expect(tables.personal_sites).toHaveLength(1)
    expect(tables.personal_sites[0].custom_domain).toBe('bio.mateovidal.com')
    expect(tables.personal_sites[0].published).toBe(true)
    expect(settled(fromTables(tables))).toEqual(settled(doc))

    // Diffing only touches personal_sites when only personalSite changes.
    const edited = { ...doc, personalSite: { ...site, templateId: 'directors-cut' as const } }
    const ops = diffTables(tables, toTables(edited))
    expect(ops.map((op) => op.table)).toEqual(['personal_sites'])
  })

  it('resolves published sites locally only when published and matching domain', async () => {
    const storage = memoryStorage()
    const store = createLocalStore(storage)
    const publicSites = createLocalPublicSiteStore(storage)

    const doc = createEmptyDocument()
    doc.profile.name = 'Mateo Vidal'
    doc.personalSite = {
      ...createDirectorsCutStarter('Mateo Vidal', 'bio.mateovidal.com'),
      published: false,
    }
    await store.save(doc)

    // Draft is never served publicly.
    expect(await publicSites.loadByDomain('bio.mateovidal.com')).toBeNull()

    // Published site resolves on exact domain match.
    await store.save({ ...doc, personalSite: { ...doc.personalSite, published: true } })
    const resolved = await publicSites.loadByDomain('Bio.MateoVidal.com')
    expect(resolved?.bio).toContain('Mateo')
    expect(await publicSites.loadByDomain('other.example.com')).toBeNull()
  })

  it('safely parses malformed personalSite input', () => {
    const parsed = parsePersonalSite({ templateId: 'unknown', customDomain: 'https://Example.COM/foo', facets: ['Coder', 42, ''] })
    expect(parsed.templateId).toBe('editorial-atelier')
    expect(parsed.customDomain).toBe('example.com')
    expect(parsed.facets).toEqual(['Coder'])
  })

  it('distinguishes photo-only setup from generated story content', async () => {
    const { hasPersonalSiteStory } = await import('./personalSite')
    const empty = createEmptyDocument().personalSite
    expect(hasPersonalSiteStory(empty)).toBe(false)
    expect(hasPersonalSiteStory({ ...empty, avatarUrl: 'data:image/jpeg;base64,abc', displayName: 'Ana' })).toBe(false)
    expect(hasPersonalSiteStory({ ...empty, tagline: 'Diseño productos digitales.' })).toBe(true)
  })
})
