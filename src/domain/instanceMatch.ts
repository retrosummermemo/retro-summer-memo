import { reviewCv } from './cvReview'
import type { Cv, ResumeDocument } from './model'

export type CvMatchSummary = {
  percent: number
  covered: string[]
  backedMissing: string[]
  total: number
  estimatedPages: number
}

/** Computes an honest keyword match percentage between a CV instance and its target posting. */
export function computeCvMatch(cv: Cv, doc: ResumeDocument, fallbackPosting = ''): CvMatchSummary | null {
  const version = [...cv.versions].reverse().find((item) => !item.snapshot.placeholder) ?? cv.versions.at(-1)
  if (!version || version.snapshot.placeholder) return null
  const presentation = version.snapshot.presentation ?? { ...cv, sections: doc.sections }
  const posting = (presentation.posting || cv.posting || fallbackPosting).trim()
  if (!posting) return null

  const review = reviewCv({ ...cv, ...presentation }, version.snapshot, doc.bank, posting)
  if (!review.keywords) return null
  const total =
    review.keywords.covered.length +
    review.keywords.backedButMissing.length +
    review.keywords.notInExperience.length
  if (total === 0) return null

  return {
    percent: Math.round((review.keywords.covered.length / total) * 100),
    covered: review.keywords.covered,
    backedMissing: review.keywords.backedButMissing,
    total,
    estimatedPages: review.estimatedPages,
  }
}
