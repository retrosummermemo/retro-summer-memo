import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { defaultFont, pageSpec } from '../../../domain/fonts'
import { defaultSkillsFormat, templates, type TemplateId } from '../../../domain/templates'
import { LogoMark, Wordmark } from '../brand/Brand'
import { ReaderDialog } from '../reader/ReaderShared'
import { WorkspaceIcon } from '../reader/WorkspaceIcon'
import { ResumePreview } from '../ResumePreview'
import { cvExamples, generateExampleCv } from './cvExamples'

const profile = cvExamples[0]
type Phase = 'waiting' | 'typing' | 'pointing' | 'editing' | 'sending' | 'result'
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function ReplayIcon() {
  return <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8a6.5 6.5 0 1 1 .5 5M3.5 3.5V8H8" /></svg>
}

/** Scale the print-sized A4 document as a whole, preserving type, margins and pagination. */
function FittedDocument({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = viewport.current
    const paper = sheet.current
    if (!frame || !paper) return
    const fit = () => {
      const { clientWidth: width, clientHeight: height } = frame
      if (!width || !height) return
      const scale = Math.min(1, width / paper.offsetWidth, height / paper.offsetHeight)
      paper.style.zoom = String(scale)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(frame)
    observer.observe(paper)
    return () => observer.disconnect()
  }, [])

  return <div className="demo-document"><div className="demo-fit-area" ref={viewport}>
    <div className="demo-fit-sheet" ref={sheet} style={{ width: pageSpec('a4').width }}>{children}</div>
  </div></div>
}

export function ChatShowcase() {
  const [phase, setPhase] = useState<Phase>(() => reducedMotion() ? 'result' : 'waiting')
  const [draft, setDraft] = useState('')
  const [vacancies, setVacancies] = useState<string[]>(() => reducedMotion() ? [profile.vacancy] : [])
  const vacancy = vacancies.at(-1) ?? profile.vacancy
  const [expanded, setExpanded] = useState(false)
  const [showMobileChat, setShowMobileChat] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [template, setTemplate] = useState<TemplateId>('timeline')
  const section = useRef<HTMLElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const sent = phase === 'sending' || phase === 'result'
  const cv = useMemo(() => generateExampleCv({
    ...profile,
    vacancy,
    summary: vacancy === profile.vacancy ? profile.summary : `Postulación a ${vacancy}. ${profile.summary.split('. ')[0]}.`,
  }), [vacancy])

  const previewProps = {
    ...cv,
    blocks: cv.snapshot.blocks ?? [],
    templateId: template,
    fontId: defaultFont(template),
    fontSize: 14,
    lineHeight: 1.15,
    marginId: 'normal',
    pageSize: 'a4',
    skillsFormat: defaultSkillsFormat(template),
  } as const

  useLayoutEffect(() => {
    if (thread.current) thread.current.scrollTop = sent ? thread.current.scrollHeight : 0
  }, [sent, phase, vacancy])

  useEffect(() => {
    if (phase !== 'waiting' || !section.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setPhase('typing')
    }, { root: section.current.closest('.landing'), threshold: .5 })
    observer.observe(section.current)
    return () => observer.disconnect()
  }, [phase])

  useEffect(() => {
    if (phase === 'typing') {
      let length = 0
      const timer = window.setInterval(() => {
        length += 1
        setDraft(profile.vacancy.slice(0, length))
        if (length >= profile.vacancy.length) setPhase('pointing')
      }, 46)
      return () => window.clearInterval(timer)
    }
    if (phase === 'pointing' || phase === 'sending') {
      const timer = window.setTimeout(() => {
        if (phase === 'pointing') {
          setVacancies([profile.vacancy])
          setDraft('')
        }
        setPhase(phase === 'pointing' ? 'sending' : 'result')
      }, phase === 'pointing' ? 1050 : 620)
      return () => window.clearTimeout(timer)
    }
  }, [phase])

  function replay() {
    setShowHistory(false)
    setShowMobileChat(false)
    setVacancies(reducedMotion() ? [profile.vacancy] : [])
    setDraft('')
    setPhase(reducedMotion() ? 'result' : 'waiting')
  }

  return <section ref={section} id="demo" className="landing-section landing-hero" data-phase={phase} data-mobile-chat={showMobileChat} aria-labelledby="demo-title" tabIndex={-1}>
    <header className="landing-demo-heading">
      <h2 id="demo-title">De una conversación a tu próximo CV.</h2>
      <p>Probá otra vacante en el chat y mirá el resultado.</p>
    </header>
    <div className="demo-theater">
      <section className="demo-chat demo-window" aria-label="Conversación de ejemplo en ChatGPT">
        <aside className="demo-chat-rail" aria-label="Historial del chat">
          <button className="demo-rail-button" type="button" title="Historial del chat" aria-label="Historial del chat" aria-expanded={showHistory} aria-controls="demo-history" onClick={() => setShowHistory(!showHistory)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg>
          </button>
          <span className="demo-person" aria-label={profile.name}>{profile.name[0]}</span>
        </aside>
        {showHistory && <div className="demo-history" id="demo-history">
          <strong>Esta conversación</strong>
          <button type="button" onClick={() => { setShowHistory(false); thread.current?.scrollTo({ top: 0 }) }}>Primer mensaje de {profile.name}</button>
          {vacancies.map((role, index) => <button key={index} type="button" onClick={() => {
            setShowHistory(false)
            const message = thread.current?.querySelectorAll<HTMLElement>('.demo-exchange')[index]
            if (thread.current && message) thread.current.scrollTop = message.offsetTop
          }}>{role}</button>)}
        </div>}
        <div className="demo-chat-main">
          <header className="demo-chat-head">
            <strong>ChatGPT</strong>
            {phase === 'result' && <button className="demo-mobile-switch" type="button" onClick={() => setShowMobileChat(!showMobileChat)}>{showMobileChat ? 'Volver al CV' : 'Ver chat'}</button>}
            <button className="demo-replay" type="button" onClick={replay} aria-label="Repetir demo"><ReplayIcon /><span>Repetir demo</span></button>
          </header>
          <div className="demo-conversation" ref={thread} role="log" aria-label="Mensajes de la conversación" tabIndex={0}>
            <div className="demo-user"><span>{profile.name}</span><p>{profile.firstMessage}</p></div>
            <div className="demo-assistant">
              <span className="demo-avatar"><WorkspaceIcon name="sparkle" size={16} /></span>
              <div><strong>ChatGPT</strong><p>Sí. ¿Para qué puesto querés prepararlo?</p></div>
            </div>
            {vacancies.map((role, index) => {
              const latest = index === vacancies.length - 1
              return <div className="demo-exchange" key={index}>
                <div className="demo-user"><span>{profile.name}</span><p>{role}</p></div>
                <div className="demo-assistant">
                  <span className="demo-avatar"><WorkspaceIcon name="sparkle" size={16} /></span>
                  <div><strong>ChatGPT</strong><p>{latest && phase === 'sending' ? 'Preparando tu CV…' : profile.reply}</p>
                    {latest && phase === 'result' && <button className="demo-attachment" type="button" onClick={() => setExpanded(true)}>
                      <WorkspaceIcon name="cvs" size={20} /><span>CV de {profile.name}</span><WorkspaceIcon name="chevron" size={14} />
                    </button>}
                  </div>
                </div>
              </div>
            })}
          </div>
          <form className="demo-composer" onSubmit={event => {
            event.preventDefault()
            if (!draft.trim() || phase === 'sending') return
            setShowMobileChat(false)
            setShowHistory(false)
            setVacancies(history => [...history, draft.trim()])
            setDraft('')
            setPhase(reducedMotion() ? 'result' : 'sending')
          }}>
            <input aria-label="Escribí una vacante para tu CV" value={draft} maxLength={80} placeholder={sent ? 'Probá con otra vacante…' : 'Escribí tu respuesta…'} autoComplete="off"
              onFocus={() => { if (!sent) setPhase('editing') }}
              onChange={event => {
                setDraft(event.target.value)
                if (!sent) setPhase('editing')
              }} />
            <button type="submit" aria-label="Enviar mensaje" disabled={!draft.trim() || phase === 'sending'}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 16V4m-5 5 5-5 5 5"/></svg>
            </button>
            {phase === 'pointing' && <svg className="demo-cursor" width="24" height="29" viewBox="0 0 24 29" aria-hidden="true"><path d="m3 2 17 13-8 1-4 8z" fill="#faf7ff" stroke="#231d30" strokeWidth="1.5" strokeLinejoin="round"/></svg>}
          </form>
        </div>
      </section>
      <div className="demo-stage" aria-label="Vista previa de Retro Summer Memo">
        <section inert={phase !== 'result'} className="demo-result demo-window" aria-label="CV generado en Retro Summer Memo, formato A4">
          <div className="demo-result-bar"><LogoMark size={22} /><Wordmark /><span>A4</span><button type="button" className="demo-open" onClick={() => setExpanded(true)}>Ampliar CV</button></div>
          <FittedDocument><ResumePreview {...previewProps} /></FittedDocument>
        </section>
        <p className="demo-status" role="status"><span aria-hidden="true" />{phase === 'result' ? 'Tu CV en A4, listo para revisar' : phase === 'sending' ? 'Enviando a Retro Summer Memo' : phase === 'editing' ? 'Tu turno en el chat' : 'Escribiendo en ChatGPT'}</p>
      </div>
    </div>
    <a href="#instalacion" className="landing-next">Ahora, conectá tu asistente <span aria-hidden="true">↓</span></a>
    {expanded && <ReaderDialog title={`CV de ${profile.name}`} className="landing-cv-dialog" onClose={() => setExpanded(false)}>
      <div className="landing-styles"><label htmlFor="demo-template">Estilo del CV</label><select id="demo-template" value={template} onChange={event => setTemplate(event.target.value as TemplateId)}>{templates.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></div>
      <div className="landing-cv-full"><ResumePreview {...previewProps} /></div>
    </ReaderDialog>}
  </section>
}
