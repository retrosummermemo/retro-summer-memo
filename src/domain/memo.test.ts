import { describe, expect, it } from 'vitest'
import { buildCv } from './cvBuilder'
import { saveEntry, sectionsView } from './content'
import { memoId, privacyCheck, readMemo, remember, resolveMemo, resolveSection } from './memo'
import { memoInsights } from './memoInsights'
import { createEmptyDocument, type ResumeDocument } from './model'

const now = new Date('2026-12-03T15:00:00.000Z')

function withRole(): { document: ResumeDocument; roleId: string } {
  const saved = saveEntry(createEmptyDocument(), 'experience', { title: 'Backend Engineer', subtitle: 'Acme', start: '2022' })
  return { document: saved.document, roleId: saved.entryId }
}

describe('remember', () => {
  it('files a book the user is writing under a new "Publicaciones" section', () => {
    const { document, remembered } = remember(
      createEmptyDocument(),
      [{ text: 'Estoy escribiendo un libro sobre arquitectura de software', kind: 'project', section: 'Libros', entry: { title: 'Arquitectura sin humo', description: 'Libro en curso' } }],
      { confirmed: true, source: 'chatgpt', now },
    )
    const section = document.sections.find((item) => item.name === 'Publicaciones')
    expect(section?.entries?.map((entry) => entry.title)).toEqual(['Arquitectura sin humo'])
    expect(remembered[0]).toMatchObject({ status: 'saved' })
    expect(remembered[0].created).toContain('section:Publicaciones')
    expect(document.memo).toHaveLength(1)
    expect(document.memo[0]).toMatchObject({ kind: 'project', status: 'saved', source: 'chatgpt', at: now.toISOString() })
    expect(document.memo[0].filed.map((link) => link.type)).toEqual(['section', 'entry'])
  })

  it('puts projects in the built-in projects section and interests in "Intereses"', () => {
    const { document } = remember(
      createEmptyDocument(),
      [
        { text: 'Armé una app para mi club de ajedrez', kind: 'project', entry: { title: 'Club App' } },
        { text: 'Corro maratones', kind: 'interest', entry: { title: 'Maratones' } },
      ],
      { confirmed: true, now },
    )
    const views = sectionsView(document)
    expect(views.find((section) => section.id === 'projects')?.entries.map((entry) => entry.title)).toEqual(['Club App'])
    expect(views.find((section) => section.name === 'Intereses')?.entries.map((entry) => entry.title)).toEqual(['Maratones'])
  })

  it('reuses a section of the same family instead of creating another', () => {
    const first = remember(createEmptyDocument(), [{ text: 'Me encanta la fotografía', kind: 'interest', section: 'Hobbies', entry: { title: 'Fotografía' } }], { confirmed: true, now })
    expect(first.document.sections.filter((section) => section.name === 'Intereses')).toHaveLength(1)
    const second = remember(first.document, [{ text: 'Hago escalada', kind: 'interest', section: 'Interests', entry: { title: 'Escalada' } }], { confirmed: true, now })
    expect(second.document.sections.filter((section) => !section.builtIn)).toHaveLength(1)
    expect(resolveSection(second.document, 'pasatiempos')?.name).toBe('Intereses')
  })

  it('turns an achievement into an experience under its role, once', () => {
    const { document: base, roleId } = withRole()
    const input = { text: 'Bajé la latencia del checkout un 40% con Redis', kind: 'achievement', entry: { id: roleId }, skills: ['Redis'] }
    const first = remember(base, [input], { confirmed: true, now })
    const experience = first.document.bank.find((item) => item.text === input.text)
    expect(experience).toMatchObject({ entryId: roleId, skills: ['Redis'] })
    const again = remember(first.document, [input], { confirmed: true, now })
    expect(again.remembered[0].status).toBe('already_in_memo')
    expect(again.document.bank.filter((item) => item.text === input.text)).toHaveLength(1)
  })

  it('recognizes a fact told again even when it was stored under another id', () => {
    const first = remember(createEmptyDocument(), [{ text: 'Corro maratones', kind: 'interest', entry: { title: 'Maratones' } }], { confirmed: true, now })
    const imported = { ...first.document, memo: first.document.memo.map((entry) => ({ ...entry, id: 'imported-1' })) }
    const again = remember(imported, [{ text: 'corro  maratones', kind: 'interest', entry: { title: 'Correr' } }], { confirmed: true, now })
    expect(again.remembered[0]).toMatchObject({ memo_id: 'imported-1', status: 'already_in_memo' })
    expect(again.document.memo).toHaveLength(1)
  })

  it('keeps unconfirmed facts pending, and files them when resolved', () => {
    const pending = remember(createEmptyDocument(), [{ text: 'Doy clases de Python los sábados', kind: 'project', section: 'Docencia', entry: { title: 'Clases de Python' } }], { confirmed: false, now })
    expect(pending.document.memo[0].status).toBe('pending')
    expect(pending.document.sections.some((section) => section.name === 'Docencia')).toBe(false)
    const resolved = resolveMemo(pending.document, [pending.document.memo[0].id], 'saved', now)
    expect(resolved.document.memo[0].status).toBe('saved')
    expect(resolved.document.memo[0].extra?.plan).toBeUndefined()
    expect(resolved.document.sections.find((section) => section.name === 'Docencia')?.entries?.[0].title).toBe('Clases de Python')
  })

  it('confirming a pending fact again files it', () => {
    const item = { text: 'Terminé el curso de Kubernetes', kind: 'learning', entry: { title: 'CKA' } }
    const pending = remember(createEmptyDocument(), [item], { confirmed: false, now })
    const confirmed = remember(pending.document, [item], { confirmed: true, now })
    expect(confirmed.remembered[0].status).toBe('saved')
    expect(sectionsView(confirmed.document).find((section) => section.name === 'Cursos')?.entries[0].title).toBe('CKA')
  })

  it('refuses private life', () => {
    const { document, skipped } = remember(
      createEmptyDocument(),
      [
        { text: 'Me diagnosticaron ansiedad el año pasado', kind: 'note' },
        { text: 'Lideré la app de turnos de un hospital', kind: 'achievement' },
      ],
      { confirmed: true, now },
    )
    expect(skipped).toEqual([{ text: 'Me diagnosticaron ansiedad el año pasado', reason: 'health' }])
    expect(document.memo.map((entry) => entry.text)).toEqual(['Lideré la app de turnos de un hospital'])
  })

  it('keeps goals in the profile', () => {
    const { document } = remember(createEmptyDocument(), [{ text: 'Busco roles de Staff Engineer remotos', kind: 'goal', profile: { target_roles: 'Staff Engineer', modality: 'Remoto' } }], { confirmed: true, now })
    expect(document.profile.extra).toMatchObject({ target_roles: 'Staff Engineer', modality: 'Remoto' })
  })

  it('asks for a section when an entry has nowhere to go', () => {
    expect(() => remember(createEmptyDocument(), [{ text: 'Algo', kind: 'note', entry: { title: 'Algo' } }], { confirmed: true, now })).toThrow(/sección/)
  })
})

describe('privacyCheck', () => {
  it('lets professional facts through', () => {
    expect(privacyCheck('Trabajé 3 años en una fintech de pagos').private).toBe(false)
    expect(privacyCheck('Hice la app de turnos para una clínica').private).toBe(false)
  })
  it('stops ids and secrets', () => {
    expect(privacyCheck('Mi DNI es 30123456')).toEqual({ private: true, reason: 'identifier' })
    expect(privacyCheck('password: hunter2')).toEqual({ private: true, reason: 'secret' })
  })
})

describe('memo storage', () => {
  it('reads what it writes and gives a fact the same id every time', () => {
    const { document } = remember(createEmptyDocument(), [{ text: 'Corro maratones', kind: 'interest', entry: { title: 'Maratones' } }], { confirmed: true, now })
    expect(readMemo(JSON.parse(JSON.stringify(document.memo)))).toEqual(document.memo)
    expect(memoId({ text: 'Corro  MARATONES', kind: 'interest' })).toBe(document.memo[0].id)
  })
})

describe('memoInsights', () => {
  it('flags a CV built before a relevant achievement, and asks about pending facts', () => {
    const { document: base, roleId } = withRole()
    const first = remember(base, [{ text: 'Migré pagos a Kafka con 0 caídas', kind: 'achievement', entry: { id: roleId }, skills: ['Kafka'] }], { confirmed: true, now: new Date('2026-11-01T00:00:00Z') })
    const built = buildCv(first.document, { title: 'CV Backend', experienceIds: first.document.bank.map((item) => item.id) }, new Date('2026-11-02T00:00:00Z'))
    const later = remember(built.document, [{ text: 'Reduje 30% el costo de AWS de pagos', kind: 'achievement', entry: { id: roleId }, skills: ['AWS'] }], { confirmed: true, now })
    const asked = remember(later.document, [{ text: 'Doy charlas en meetups', kind: 'project', section: 'Charlas', entry: { title: 'Meetups' } }], { confirmed: false, now })
    const insights = memoInsights(asked.document, now)
    expect(insights.cv_refresh).toHaveLength(1)
    expect(insights.cv_refresh[0].new_experiences.map((item) => item.text)).toEqual(['Reduje 30% el costo de AWS de pagos'])
    expect(insights.pending).toHaveLength(1)
    expect(insights.next_steps[0]).toMatch(/waiting in the Memo/)
    expect(insights.memo).toMatchObject({ total: 3, saved: 2, pending: 1 })
  })

  it('points at sections no CV shows and roles with no achievements', () => {
    const { document: base } = withRole()
    const { document } = remember(base, [{ text: 'Corro maratones', kind: 'interest', entry: { title: 'Maratones' } }], { confirmed: true, now })
    const insights = memoInsights(document, now)
    expect(insights.unused_sections.map((section) => section.name)).toEqual(['Intereses'])
    expect(insights.gaps.roles_without_achievements).toEqual(['Backend Engineer · Acme'])
  })
})
