/**
 * The Memo's next steps for the user to read (the app, the chat widget): short Spanish labels,
 * each with the request to send their assistant. Built from memoInsights' structured fields.
 */
import type { MemoInsights } from './memoInsights'

export type MemoSuggestion = {
  kind: 'pending' | 'cv_refresh' | 'application_cv' | 'section' | 'gap' | 'duplicates' | 'polish'
  label: string
  /** What to ask the assistant to get it done. */
  prompt: string
}

const quote = (text: string) => `«${text}»`
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function memoSuggestions(insights: MemoInsights, limit = 6): MemoSuggestion[] {
  const out: MemoSuggestion[] = []
  if (insights.pending.length > 0) {
    out.push({
      kind: 'pending',
      label: `${plural(insights.pending.length, 'cosa espera', 'cosas esperan')} tu OK para entrar al Memo`,
      prompt: 'Repasemos lo que quedó pendiente en mi Memo: preguntame qué sumar y qué descartar.',
    })
  }
  for (const refresh of insights.cv_refresh.slice(0, 2)) {
    const target = refresh.application ? `el CV para ${refresh.application.company}` : quote(refresh.title)
    out.push({
      kind: 'cv_refresh',
      label: `Actualizar ${target} con ${plural(refresh.new_experiences.length, 'logro nuevo', 'logros nuevos')}`,
      prompt: `Actualizá ${target} con los logros nuevos de mi Memo y mostrámelo.`,
    })
  }
  for (const application of insights.applications_without_cv.slice(0, 2)) {
    out.push({
      kind: 'application_cv',
      label: `Armar el CV para ${application.company}${application.title ? ` (${application.title})` : ''}`,
      prompt: `Armemos el CV para mi postulación a ${application.company}${application.title ? ` (${application.title})` : ''}.`,
    })
  }
  for (const section of insights.unused_sections.slice(0, 1)) {
    out.push({
      kind: 'section',
      label: `${quote(section.name)} no aparece en ningún CV`,
      prompt: `¿En qué CV conviene mostrar ${quote(section.name)}? Si suma, agregala.`,
    })
  }
  const roles = insights.gaps.roles_without_achievements
  if (roles.length > 0) {
    out.push({
      kind: 'gap',
      label: `${plural(roles.length, 'trabajo sin logros', 'trabajos sin logros')}: ${roles.slice(0, 2).join(', ')}`,
      prompt: `Haceme preguntas para sumar logros en ${roles[0]}.`,
    })
  }
  const numbers = insights.gaps.achievements_without_results.length
  if (numbers > 0) {
    out.push({
      kind: 'gap',
      label: `${plural(numbers, 'logro sin números', 'logros sin números')}`,
      prompt: 'Ayudame a ponerle números a mis logros que no tienen resultados medibles.',
    })
  }
  if (insights.gaps.skills_without_evidence.length > 0) {
    out.push({
      kind: 'gap',
      label: `Habilidades sin un logro que las respalde: ${insights.gaps.skills_without_evidence.slice(0, 3).join(', ')}`,
      prompt: `¿Dónde usé ${insights.gaps.skills_without_evidence.slice(0, 3).join(', ')}? Preguntame y guardalo como logros.`,
    })
  }
  if (insights.duplicates.length > 0) {
    out.push({
      kind: 'duplicates',
      label: `${plural(insights.duplicates.length, 'par de logros dice', 'pares de logros dicen')} lo mismo`,
      prompt: 'Revisá mis logros repetidos y proponeme cómo unirlos.',
    })
  }
  for (const polish of insights.cv_polish.slice(0, 1)) {
    out.push({ kind: 'polish', label: `Pulir ${quote(polish.title)}`, prompt: `Dejá pulido mi CV ${quote(polish.title)} según su revisión.` })
  }
  return out.slice(0, limit)
}
