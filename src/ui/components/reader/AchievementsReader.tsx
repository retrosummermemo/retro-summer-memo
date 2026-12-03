import { useState } from 'react'
import type { ResumeDocument } from '../../../domain/model'
import { personalExperiences, reviewStatus, type Experience, type ReviewDecision } from '../../../domain/experiences'
import { fold } from '../../../domain/applicationFilters'
import { AssistantRequest, type AssistantContext } from './ReaderShared'
import { careerEntries } from './careerEntries'

type Props = {
  document: ResumeDocument
  assistant: AssistantContext
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
}

export function AchievementsReader({ document: doc, assistant, onReview }: Props) {
  const pending = doc.bank.filter(item => reviewStatus(item) === 'pending')
  const approved = personalExperiences(doc.bank, doc.knowledge)
  const [tab, setTab] = useState<'pending' | 'approved'>(() => pending.length ? 'pending' : 'approved')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const entries = new Map(careerEntries(doc).map(item => [item.entry.id, item.title]))
  const shown = (tab === 'pending' ? pending : approved).filter(item =>
    fold([item.text, ...item.skills, entries.get(item.entryId ?? '')].join(' ')).includes(fold(query.trim())))

  async function decide(item: Experience, decision: ReviewDecision) {
    setBusy(item.id)
    setNotice('')
    try {
      await onReview(item, decision)
      setNotice(decision === 'approved' ? 'Logro aprobado e incorporado a tu experiencia.' : 'Propuesta descartada.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo guardar la decisión. Volvé a intentarlo.')
    } finally {
      setBusy('')
    }
  }

  return <main className="reader-page" id="reader-content" tabIndex={-1}>
    <div className="reader-page-heading"><div><h1>Experiencia y logros</h1><p>Revisá los logros que tu asistente encontró en la conversación y elegí cuáles sumar a tu CV maestro.</p></div>
      <AssistantRequest label="Extraer logros del chat" assistant={assistant} prompt="Revisá la experiencia que compartí en esta conversación. Consultá mis logros existentes y usá propose_experience para cada logro nuevo que tenga respaldo en lo que conté. Vinculalo al puesto si lo conocés. Dejámelos pendientes de aprobación en Retro Summer Memo." />
    </div>
    <div className="achievement-tools">
      <div className="achievement-tabs" role="group" aria-label="Estado de los logros">
        <button type="button" aria-pressed={tab === 'approved'} onClick={() => setTab('approved')}>Registrados <small>{approved.length}</small></button>
        <button type="button" aria-pressed={tab === 'pending'} onClick={() => setTab('pending')}>Por aprobar <small>{pending.length}</small></button>
      </div>
      <input className="career-search" type="search" aria-label="Buscar logros" placeholder="Buscar por logro o habilidad…" value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    <p role="status" className="achievement-notice">{notice}</p>
    {shown.length ? <ul className="achievement-list">{shown.map(item => <li key={item.id}>
      <div><small>{entries.get(item.entryId ?? '') || (tab === 'pending' ? 'Propuesto por tu asistente' : 'Sin puesto asociado')}</small>
        <p>{item.text}</p>{item.skills.length > 0 && <span className="achievement-skills">{item.skills.join(' · ')}</span>}
      </div>
      {tab === 'pending' && <div className="achievement-actions">
        <button type="button" className="reader-button is-primary" disabled={!!busy} onClick={() => void decide(item, 'approved')}>Aprobar</button>
        <button type="button" className="reader-button" disabled={!!busy} onClick={() => void decide(item, 'dismissed')}>Descartar</button>
      </div>}
    </li>)}</ul> : <p className="achievement-empty">{query ? 'No encontramos logros con esa búsqueda.' : tab === 'pending' ? 'Estás al día. Las nuevas propuestas del chat van a aparecer acá.' : 'Los logros que apruebes van a aparecer acá, junto a los que ya tengas registrados.'}</p>}
  </main>
}
