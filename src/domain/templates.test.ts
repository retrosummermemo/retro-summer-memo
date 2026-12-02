import { describe, expect, it } from 'vitest'
import { buildCv } from './cvBuilder'
import { reviewCv } from './cvReview'
import { defaultFont, defaultFontSize, isFontId, isFontSize } from './fonts'
import { createSeedDocument } from './model'
import { parseDocument } from './parse'
import {
  defaultSkillsFormat,
  isTemplateId,
  templateHasLeftDates,
  templateHasRail,
  templateIds,
  templateMeta,
  templates,
} from './templates'

describe('CV templates catalog', () => {
  it('exposes 17 unique templates (3 original + 14 added) with valid defaults', () => {
    expect(templateIds).toHaveLength(17)
    expect(templates).toHaveLength(17)
    expect(new Set(templates.map((item) => item.id)).size).toBe(17)

    for (const id of templateIds) {
      expect(isTemplateId(id)).toBe(true)
      expect(isFontId(defaultFont(id))).toBe(true)
      expect(isFontSize(defaultFontSize(id))).toBe(true)
      expect(['list', 'comma']).toContain(defaultSkillsFormat(id))
      expect(templateMeta(id).id).toBe(id)
    }

    expect(isTemplateId('unknown-template')).toBe(false)
    expect(templateHasRail('sidebar')).toBe(true)
    expect(templateHasRail('nordic')).toBe(true)
    expect(templateHasRail('split')).toBe(true)
    expect(templateHasRail('harvard')).toBe(false)
    expect(templateHasLeftDates('timeline')).toBe(true)
    expect(templateHasLeftDates('swiss')).toBe(false)
  })

  it('builds, persists, and reviews CVs across all 13 templates', () => {
    const seed = createSeedDocument()
    const experienceIds = seed.bank.slice(0, 2).map((item) => item.id)

    for (const templateId of templateIds) {
      const { document, cvId } = buildCv(seed, {
        title: `CV ${templateId}`,
        position: 'Software Engineer',
        summary: 'Experienced engineer.',
        templateId,
        experienceIds,
      })
      const parsed = parseDocument(JSON.parse(JSON.stringify(document)))
      const cv = parsed.cvs.find((item) => item.id === cvId)!
      expect(cv.templateId).toBe(templateId)
      expect(cv.fontId).toBe(defaultFont(templateId))
      expect(cv.versions[0].snapshot.presentation?.templateId).toBe(templateId)

      const review = reviewCv(cv, cv.versions[0].snapshot, parsed.bank)
      const hasAtsFinding = review.findings.some((finding) => finding.kind === 'ats')
      expect(hasAtsFinding).toBe(!templateMeta(templateId).atsSafe)
    }
  })
})
