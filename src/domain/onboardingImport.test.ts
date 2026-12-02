import { describe, expect, it } from 'vitest'
import { createLocalAuth } from '../adapters/localAuth'
import { sampleDocument } from '../test/sample'
import { memoryStorage } from '../test/memoryStorage'
import { saveEntry, saveExperience, updateProfileInfo } from './content'
import { buildCvVersion } from './documentOps'
import { computeCvMatch } from './instanceMatch'
import { createEmptyDocument } from './model'
import {
  applyOnboardingMaterial,
  applyProfileLinks,
  diffDocumentProgress,
  extractProfileLinks,
  markOnboardingCompleted,
  onboardingCompletion,
  parseOnboardingMaterial,
  workspaceSectionAccess,
} from './onboardingImport'
import { isLoginRoute, loginLink, readReaderRoute, readerLink } from './readerRoute'

describe('onboarding link and material parsing', () => {
  it('classifies and deduplicates pasted profile links including bare domains', () => {
    const links = extractProfileLinks(
      'Mis links: linkedin.com/in/ana-perez https://github.com/anaperez https://anaperez.dev/ https://linkedin.com/in/ana-perez/',
    )
    expect(links).toEqual([
      { id: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/in/ana-perez' },
      { id: 'github', label: 'GitHub', url: 'https://github.com/anaperez' },
      { id: 'website', label: 'Portfolio / Web', url: 'https://anaperez.dev/' },
    ])
  })

  it('extracts identity, links, jobs and education from pasted text and applies without duplicates', () => {
    const raw = `
Ana Pérez
Buenos Aires, Argentina
ana@ejemplo.com · +54 11 5555-1234
https://linkedin.com/in/ana-perez
https://github.com/anaperez

Experience
Senior Software Engineer · Acme Labs
Mar 2022 - Present

Education
Universidad de Buenos Aires
Licenciatura en Ciencias de la Computación
2016 - 2021
`
    const parsed = parseOnboardingMaterial(raw)
    expect(parsed.name).toBe('Ana Pérez')
    expect(parsed.email).toBe('ana@ejemplo.com')
    expect(parsed.phone).toContain('5555-1234')
    expect(parsed.links.map((l) => l.id)).toEqual(['linkedin', 'github'])
    expect(parsed.jobs).toHaveLength(1)
    expect(parsed.education).toHaveLength(1)

    const empty = createEmptyDocument()
    const once = applyOnboardingMaterial(empty, parsed)
    expect(once.profile.name).toBe('Ana Pérez')
    expect(once.profile.jobs).toHaveLength(1)
    expect(once.profile.education).toHaveLength(1)
    expect(once.profile.fields.find((f) => f.id === 'linkedin')?.value).toBe('https://linkedin.com/in/ana-perez')

    // Re-importing the same text does not duplicate jobs or education
    const twice = applyOnboardingMaterial(once, parsed)
    expect(twice.profile.jobs).toHaveLength(1)
    expect(twice.profile.education).toHaveLength(1)
  })

  it('tracks live document diffs and onboarding completion across steps', () => {
    const initial = createEmptyDocument()
    expect(onboardingCompletion(initial).completedCount).toBe(0)

    const step1 = applyProfileLinks(
      updateProfileInfo(initial, { name: 'Lucía Gómez', fields: [{ label: 'Email', value: 'lucia@test.com', kind: 'email' }] }),
      extractProfileLinks('https://github.com/luciag'),
    )
    const diff1 = diffDocumentProgress(initial, step1)
    expect(diff1.nameChanged).toBe(true)
    expect(diff1.addedFieldIds.length).toBeGreaterThanOrEqual(2)
    expect(onboardingCompletion(step1).personalDone).toBe(true)

    const step2 = saveEntry(step1, 'experience', { title: 'Tech Lead', subtitle: 'Orbita', start: '2023', end: 'Actualidad' }).document
    const diff2 = diffDocumentProgress(step1, step2)
    expect(diff2.addedEntryIds).toHaveLength(1)
    expect(onboardingCompletion(step2).historyDone).toBe(true)

    const roleId = step2.profile.jobs[0].roles[0].id
    const step3 = saveExperience(step2, {
      text: 'Reduje un 40% los tiempos de build en CI.',
      skills: ['CI/CD', 'TypeScript'],
      entryId: roleId,
      extra: { reviewStatus: 'pending' },
    }).document
    const diff3 = diffDocumentProgress(step2, step3)
    expect(diff3.addedExperienceIds).toHaveLength(1)
    expect(onboardingCompletion(step3).allDone).toBe(true)

    const stamped = markOnboardingCompleted(initial, '2026-11-30T23:55:00.000Z')
    expect(onboardingCompletion(stamped).finished).toBe(true)
    expect(onboardingCompletion(stamped).completedAt).toBe('2026-11-30T23:55:00.000Z')
  })
})

describe('login and onboarding routes + local auth', () => {
  it('recognizes login and onboarding routes', () => {
    expect(isLoginRoute('/login', '')).toBe(true)
    expect(isLoginRoute('/', '?view=login')).toBe(true)
    expect(isLoginRoute('/', '')).toBe(false)
    expect(loginLink()).toBe('/?view=login')
    expect(readReaderRoute(new URL(readerLink({ view: 'onboarding' }, 'https://resume.example')).search)).toEqual({
      view: 'onboarding',
    })
  })

  it('persists local session across sign-in and sign-out', async () => {
    const storage = memoryStorage()
    const auth = createLocalAuth(storage)
    const events: Array<string | null> = []
    const unsub = auth.onChange((session) => events.push(session?.email ?? null))

    expect(await auth.current()).toBeNull()
    await auth.signInWithEmail('User@Example.com')
    expect(await auth.current()).toEqual({ userId: 'local:user@example.com', email: 'user@example.com' })
    await auth.signOut()
    expect(await auth.current()).toBeNull()
    expect(events).toEqual(['user@example.com', null])
    unsub()
  })

  it('computes an honest match percentage for CV instances with a job posting', () => {
    const base = sampleDocument()
    const targetCv = base.cvs[0]
    const withPosting = {
      ...base,
      cvs: base.cvs.map((cv) =>
        cv.id === targetCv.id ? { ...cv, posting: 'Buscamos experiencia en TypeScript, React y Kubernetes.' } : cv,
      ),
    }
    const built = buildCvVersion(withPosting, targetCv.id).document
    const match = computeCvMatch(built.cvs[0], built)
    expect(match).not.toBeNull()
    expect(match!.percent).toBeGreaterThanOrEqual(0)
    expect(match!.percent).toBeLessThanOrEqual(100)
    expect(match!.total).toBeGreaterThan(0)
  })

  it('locks dependent workspace sections until onboarding provides info', () => {
    const empty = createEmptyDocument()
    const locked = workspaceSectionAccess(empty)
    expect(locked.home.enabled).toBe(true)
    expect(locked.site.enabled).toBe(true)
    expect(locked.integrations.enabled).toBe(true)
    expect(locked.settings.enabled).toBe(true)
    expect(locked.career.enabled).toBe(false)
    expect(locked.updates.enabled).toBe(false)
    expect(locked.cvs.enabled).toBe(false)
    expect(locked.applications.enabled).toBe(false)

    // Adding career history unlocks career and updates, while cvs still awaits personal info
    const withJob = saveEntry(empty, 'experience', { title: 'Designer', subtitle: 'Studio', start: '2022', end: '2024' }).document
    const partial = workspaceSectionAccess(withJob)
    expect(partial.career.enabled).toBe(true)
    expect(partial.updates.enabled).toBe(true)
    expect(partial.cvs.enabled).toBe(false)
    expect(partial.applications.enabled).toBe(false)

    // Finishing onboarding unlocks all sections
    const finished = markOnboardingCompleted(withJob)
    const unlocked = workspaceSectionAccess(finished)
    expect(unlocked.career.enabled).toBe(true)
    expect(unlocked.updates.enabled).toBe(true)
    expect(unlocked.cvs.enabled).toBe(true)
    expect(unlocked.applications.enabled).toBe(true)
  })
})
