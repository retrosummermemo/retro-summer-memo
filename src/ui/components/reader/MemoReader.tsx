import { useMemo, useState } from 'react'
import { kindLabel, memoTimeline, pendingMemo, resolveMemo, type MemoEntry, type MemoInput, type MemoLink } from '../../../domain/memo'
import { memoInsights } from '../../../domain/memoInsights'
import { memoSuggestions } from '../../../domain/memoSuggestions'
import type { ResumeDocument } from '../../../domain/model'
import { PromptHint } from '../assistant/PromptHint'
import { ReaderLink, type AssistantContext, type Navigate } from './ReaderShared'
import { WorkspaceIcon } from './WorkspaceIcon'
import './memo.css'

type Props = {
  document: ResumeDocument
  navigate: Navigate
  assistant: AssistantContext
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}

const sourceNames: Record<string, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  copilot: 'Copilot',
  mistral: 'Le Chat',
  grok: 'Grok',
  web: 'la web',
  assistant: 'tu IA',
}

const monthFormat = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' })

function monthKey(at: string) {
  return at.slice(0, 7)
}

function monthLabel(key: string) {
  const [year, month] = key.split('-').map(Number)
  if (!year || !month) return 'Sin fecha'
  const label = monthFormat.format(new Date(Date.UTC(year, month - 1, 15)))
  return label.charAt(0).toLocaleUpperCase() + label.slice(1)
}

function dayLabel(at: string) {
  const time = Date.parse(at)
  return Number.isNaN(time) || time === 0 ? '' : dayFormat.format(new Date(time))
}

/** Where a pending fact would go, from its plan. */
function planLabel(entry: MemoEntry): string {
  const plan = entry.extra?.plan as MemoInput | undefined
  if (!plan) return ''
  const parts = [plan.section, plan.entry?.title].filter(Boolean)
  return parts.length ? `Iría en ${parts.join(' · ')}` : ''
}

export function MemoReader({ document: doc, navigate, assistant, onUpdateDocument }: Props) {
  const [kind, setKind] = useState('all')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const timeline = useMemo(() => memoTimeline(doc.memo).filter((entry) => entry.status === 'saved'), [doc.memo])
  const pending = useMemo(() => pendingMemo(doc.memo), [doc.memo])
  const suggestions = useMemo(() => memoSuggestions(memoInsights(doc)).filter((item) => item.kind !== 'pending'), [doc])
  const kinds = useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of timeline) counts.set(entry.kind, (counts.get(entry.kind) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [timeline])
  const shown = kind === 'all' ? timeline : timeline.filter((entry) => entry.kind === kind)
  const months = useMemo(() => {
    const groups = new Map<string, MemoEntry[]>()
    for (const entry of shown) {
      const key = monthKey(entry.at)
      groups.set(key, [...(groups.get(key) ?? []), entry])
    }
    return [...groups.entries()]
  }, [shown])

  async function decide(entry: MemoEntry, decision: 'saved' | 'dismissed') {
    setBusy(entry.id)
    setNotice('')
    try {
      await onUpdateDocument((current) => resolveMemo(current, [entry.id], decision).document)
      setNotice(decision === 'saved' ? 'Sumado a tu Memo.' : 'Descartado.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo guardar. Volvé a intentarlo.')
    } finally {
      setBusy('')
    }
  }

  const empty = timeline.length === 0 && pending.length === 0

  return (
    <main className="reader-page memo-page" id="reader-content" tabIndex={-1}>
      <div className="reader-page-heading">
        <div>
          <h1>Tu Memo</h1>
          <p>Todo lo que le contaste a tu IA sobre tu vida profesional (trabajos, logros, proyectos, lo que aprendés, tus intereses) y dónde quedó guardado. Con esto se arman tus CVs.</p>
        </div>
        <ReaderLink to={{ view: 'onboarding' }} navigate={navigate} className="reader-button">
          <WorkspaceIcon name="plus" size={15} />
          Subir más
        </ReaderLink>
      </div>

      {empty ? (
        <section className="reader-empty memo-empty">
          <span>
            <WorkspaceIcon name="memo" size={23} />
          </span>
          <h2>Tu Memo está vacío</h2>
          <p>
            Conectá tu IA y contale lo que quieras: un proyecto, un libro que estás escribiendo, un curso, un logro en el trabajo. Te pregunta si lo suma y lo guarda en el lugar que corresponde.
          </p>
          <ReaderLink to={{ view: 'onboarding' }} navigate={navigate} className="reader-button is-primary">
            <WorkspaceIcon name="sparkle" size={15} />
            Empezar
          </ReaderLink>
          <PromptHint
            label="O decíselo a tu IA"
            prompt="Estoy escribiendo un libro sobre arquitectura de software: sumalo a mi Memo."
            onConnect={assistant.available && !assistant.authorized ? assistant.onConnect : undefined}
          />
        </section>
      ) : (
        <>
          <div className="memo-stats" role="list">
            <span role="listitem"><strong>{timeline.length}</strong> recuerdos</span>
            <span role="listitem"><strong>{pending.length}</strong> por confirmar</span>
            <span role="listitem"><strong>{kinds.length}</strong> tipos</span>
            {timeline[0] ? <span role="listitem">Último: {dayLabel(timeline[0].at)}</span> : null}
          </div>

          {pending.length > 0 ? (
            <section className="reader-panel memo-pending" aria-labelledby="memo-pending-title">
              <h2 id="memo-pending-title">¿Lo sumo a tu Memo?</h2>
              <ul>
                {pending.map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <span className="reader-tag">{kindLabel(entry.kind)}</span>
                      <p>{entry.text}</p>
                      {planLabel(entry) ? <small className="reader-muted">{planLabel(entry)}</small> : null}
                    </div>
                    <div className="memo-actions">
                      <button type="button" className="reader-button is-primary" disabled={Boolean(busy)} onClick={() => void decide(entry, 'saved')}>
                        Sumar
                      </button>
                      <button type="button" className="reader-button" disabled={Boolean(busy)} onClick={() => void decide(entry, 'dismissed')}>
                        Descartar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <p className="memo-notice" role="status">{notice}</p>

          <div className="memo-layout">
            <section aria-label="Línea de tiempo" className="memo-timeline">
              {kinds.length > 1 ? (
                <div className="memo-filters" role="group" aria-label="Filtrar por tipo">
                  <button type="button" aria-pressed={kind === 'all'} onClick={() => setKind('all')}>
                    Todo <small>{timeline.length}</small>
                  </button>
                  {kinds.map(([value, count]) => (
                    <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>
                      {kindLabel(value)} <small>{count}</small>
                    </button>
                  ))}
                </div>
              ) : null}
              {months.map(([key, entries]) => (
                <div key={key} className="memo-month">
                  <h2>{monthLabel(key)}</h2>
                  <ol>
                    {entries.map((entry) => (
                      <li key={entry.id} className="memo-item">
                        <div className="memo-item-head">
                          <span className="reader-tag">{kindLabel(entry.kind)}</span>
                          <small className="reader-muted">
                            {dayLabel(entry.at)}
                            {entry.source ? ` · vía ${sourceNames[entry.source] ?? entry.source}` : ''}
                            {entry.happenedOn ? ` · pasó en ${entry.happenedOn}` : ''}
                          </small>
                        </div>
                        <p>{entry.text}</p>
                        {entry.filed.length > 0 ? (
                          <div className="reader-tags" aria-label="Dónde quedó guardado">
                            {entry.filed.map((link) => (
                              <FiledTag key={`${link.type}-${link.id}`} link={link} navigate={navigate} />
                            ))}
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              {shown.length === 0 && timeline.length === 0 ? (
                <p className="reader-muted">Cuando confirmes lo pendiente, va a aparecer acá.</p>
              ) : null}
            </section>

            <aside className="reader-panel memo-next" aria-labelledby="memo-next-title">
              <h2 id="memo-next-title">Qué sigue</h2>
              {suggestions.length ? (
                <ul>
                  {suggestions.map((item) => (
                    <li key={item.label}>
                      <p>{item.label}</p>
                      <PromptHint label="" prompt={item.prompt} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="reader-muted">Todo al día. Seguí charlando con tu IA: lo nuevo va a entrar acá.</p>
              )}
              {assistant.available && !assistant.authorized ? (
                <button type="button" className="reader-button" onClick={assistant.onConnect}>
                  Conectar asistente
                </button>
              ) : null}
            </aside>
          </div>
        </>
      )}
    </main>
  )
}

const filedPrefix: Record<MemoLink['type'], string> = {
  section: 'Sección',
  entry: 'En',
  experience: 'Logro',
  profile: 'Perfil',
}

function FiledTag({ link, navigate }: { link: MemoLink; navigate: Navigate }) {
  const text = `${filedPrefix[link.type]}: ${link.label}`
  if (link.type === 'experience') {
    return (
      <ReaderLink to={{ view: 'achievements' }} navigate={navigate} className="reader-tag is-muted memo-filed">
        {text}
      </ReaderLink>
    )
  }
  return (
    <ReaderLink to={{ view: 'career' }} navigate={navigate} className="reader-tag is-muted memo-filed">
      {text}
    </ReaderLink>
  )
}
