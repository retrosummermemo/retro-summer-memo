import { sectionsView } from '../../../domain/content'
import { experienceHasEntry, personalExperiences } from '../../../domain/experiences'
import type { ResumeDocument } from '../../../domain/model'

/** Resolve a readable name from the stored information, including older free-form entries. */
export function careerEntries(doc: ResumeDocument) {
  const achievements = personalExperiences(doc.bank, doc.knowledge)
  return sectionsView(doc).flatMap(section => section.entries.flatMap(entry => {
    const linked = achievements.filter(item => experienceHasEntry(item, entry.id))
    const sectionName = section.id === 'experience' ? 'Experiencia laboral' : section.id === 'education' ? 'Formación' : section.name
    const dates = [entry.start, entry.end].filter(Boolean).join(' — ')
    const names = [entry.title, entry.extra?.title, entry.extra?.name, entry.extra?.role, entry.extra?.position, entry.extra?.degree, entry.extra?.project, entry.extra?.language, entry.extra?.label, entry.extra?.text, entry.extra?.company,
      entry.subtitle, entry.description, linked[0]?.text, entry.url]
    const title = names.find((value): value is string => typeof value === 'string' && !!value.trim() && !/^sin t[ií]tulo$/i.test(value.trim()))?.trim()
      || [dates, entry.location].filter(Boolean).join(' · ')
    if (!title) return []
    return [{ entry, title, dates, linked, sectionId: section.id, sectionName }]
  }))
}
