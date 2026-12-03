import { useEffect, useMemo, useRef, useState } from 'react'
import { personalExperiences, reviewStatus, type Experience, type ReviewDecision } from '../../../domain/experiences'
import type { ResumeDocument } from '../../../domain/model'
import { onboardingCompletion } from '../../../domain/onboardingImport'
import { formatDay } from '../../format'
import { ReaderLink, type Navigate } from '../reader/ReaderShared'
import './companion.css'

/** Minimalist geometric companion emblem (orbital arc + diagonal slash). */
export function CompanionGlyph({
  size = 38,
  thinking = false,
  hasAlert = false,
}: {
  size?: number
  thinking?: boolean
  hasAlert?: boolean
}) {
  return (
    <span
      className={[
        'companion-orb',
        thinking ? 'is-thinking' : '',
        hasAlert ? 'has-alert' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 24 24"
        fill="none"
      >
        <path
          className="companion-arc"
          d="M18.36 6.64a8 8 0 1 0 1.46 7.4"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          className="companion-slash"
          d="M9.5 14.5 19.5 4.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="10.2" cy="13.8" r="1.6" fill="currentColor" />
      </svg>
      {hasAlert ? <span className="companion-ping" /> : null}
    </span>
  )
}

function collectUniqueSkills(items: Experience[]): string[] {
  return Array.from(
    new Set(items.flatMap((item) => item.skills).map((skill) => skill.trim()).filter(Boolean)),
  )
}

/**
 * Header notification trigger + popover for CV Auto-update (skills & achievements detected in chat)
 * and Master milestone history.
 */
export function CompanionNotification({
  document: doc,
  navigate,
  onReview,
}: {
  document: ResumeDocument
  navigate: Navigate
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [busyId, setBusyId] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  const autoUpdateEnabled = doc.profile.extra?.autoUpdateNotifications !== false
  const pending = useMemo(
    () => (autoUpdateEnabled ? doc.bank.filter((item) => reviewStatus(item) === 'pending') : []),
    [autoUpdateEnabled, doc.bank],
  )
  const pendingSkills = useMemo(() => collectUniqueSkills(pending), [pending])
  const approved = personalExperiences(doc.bank, doc.knowledge)
  const recentSkills = useMemo(() => collectUniqueSkills(approved.slice(-6).reverse()).slice(0, 6), [approved])
  const status = onboardingCompletion(doc)
  const linkCount = doc.profile.fields.filter((field) => field.kind === 'link' && field.value.trim()).length

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  async function decide(item: Experience, decision: ReviewDecision) {
    setBusyId(item.id)
    try {
      await onReview(item, decision)
    } finally {
      setBusyId('')
    }
  }

  async function approveAll() {
    setBusyId('all')
    try {
      for (const item of pending) {
        await onReview(item, 'approved')
      }
    } finally {
      setBusyId('')
    }
  }

  const badgeCount = pendingSkills.length || pending.length

  return (
    <div className="companion-notif" ref={rootRef}>
      <button
        type="button"
        className={pending.length > 0 ? 'companion-trigger has-unread' : 'companion-trigger'}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          pending.length > 0
            ? `Auto-update de CV: ${badgeCount} ${badgeCount === 1 ? 'nueva habilidad detectada' : 'nuevas habilidades detectadas'}`
            : 'Auto-update de CV y actividad de tu Master'
        }
        onClick={() => setOpen((value) => !value)}
      >
        <CompanionGlyph size={28} hasAlert={pending.length > 0} />
        {pending.length > 0 ? (
          <span className="companion-trigger-label">
            Auto-update · +{badgeCount} {badgeCount === 1 ? 'skill' : 'skills'}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="companion-popover" role="dialog" aria-label="Auto-update de CV y novedades">
          {/* Section 1: Auto-update skill detection */}
          <section className="companion-pop-section">
            <header className="companion-pop-head">
              <div className="companion-pop-title-group">
                <strong>Auto-update de CV</strong>
                <span className={autoUpdateEnabled ? 'companion-live-pill is-on' : 'companion-live-pill'}>
                  {autoUpdateEnabled ? 'Activo' : 'Pausado'}
                </span>
              </div>
              {pending.length > 1 ? (
                <button
                  type="button"
                  className="companion-approve-all"
                  disabled={busyId !== ''}
                  onClick={() => void approveAll()}
                >
                  Sumar todas ({pending.length})
                </button>
              ) : (
                <ReaderLink
                  to={{ view: 'settings' }}
                  navigate={(route) => {
                    setOpen(false)
                    navigate(route)
                  }}
                  className="companion-pop-link"
                >
                  Ajustes
                </ReaderLink>
              )}
            </header>

            {pending.length > 0 ? (
              <ul className="companion-pop-list">
                {pending.map((item) => (
                  <li key={item.id} className="companion-pop-item">
                    <span className="companion-detected-kicker">Nueva habilidad detectada en el chat</span>
                    {item.skills.length > 0 ? (
                      <div className="companion-pop-skills">
                        {item.skills.slice(0, 5).map((skill) => (
                          <span key={skill}>+ {skill}</span>
                        ))}
                      </div>
                    ) : null}
                    <p>{item.text}</p>
                    <div className="companion-pop-actions">
                      <button
                        type="button"
                        className="companion-mini-btn is-primary"
                        disabled={busyId !== ''}
                        onClick={() => void decide(item, 'approved')}
                      >
                        Actualizar mi CV
                      </button>
                      <button
                        type="button"
                        className="companion-mini-btn"
                        disabled={busyId !== ''}
                        onClick={() => void decide(item, 'dismissed')}
                      >
                        Descartar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="companion-pop-synced">
                <p className="companion-pop-calm">
                  {autoUpdateEnabled
                    ? 'Tu CV está al día. Cuando menciones una habilidad o logro nuevo en tu chat, te avisamos acá automáticamente.'
                    : 'Las notificaciones de auto-update están pausadas desde Configuración.'}
                </p>
                {recentSkills.length > 0 ? (
                  <div className="companion-recent-skills">
                    <small>Últimas habilidades en tu Master</small>
                    <div className="companion-pop-skills is-subtle">
                      {recentSkills.map((skill) => (
                        <span key={skill}>{skill}</span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          {/* Section 2: Onboarding & Master milestone history */}
          <section className="companion-pop-section is-history">
            <header className="companion-pop-head">
              <strong>Tu recorrido</strong>
              {status.finished ? (
                <span className="onboarding-done-pill">✓ Onboarding listo</span>
              ) : (
                <ReaderLink
                  to={{ view: 'onboarding' }}
                  navigate={(route) => {
                    setOpen(false)
                    navigate(route)
                  }}
                  className="companion-pop-link"
                >
                  Completar →
                </ReaderLink>
              )}
            </header>

            <ul className="companion-milestones">
              <li className={status.historyDone ? 'is-done' : ''}>
                <span className="companion-step-dot" aria-hidden="true">
                  {status.historyDone ? '✓' : ''}
                </span>
                <div>
                  <strong>Experiencia base</strong>
                  <small>
                    {status.totalEntries > 0
                      ? `${status.totalEntries} ${status.totalEntries === 1 ? 'entrada cargada' : 'entradas cargadas'}`
                      : 'Pendiente de importar'}
                  </small>
                </div>
              </li>

              <li className={linkCount > 0 || status.personalDone ? 'is-done' : ''}>
                <span className="companion-step-dot" aria-hidden="true">
                  {linkCount > 0 || status.personalDone ? '✓' : ''}
                </span>
                <div>
                  <strong>Datos y enlaces</strong>
                  <small>
                    {linkCount > 0
                      ? `${linkCount} ${linkCount === 1 ? 'enlace vinculado' : 'enlaces vinculados'}`
                      : doc.profile.name.trim()
                        ? doc.profile.name.trim()
                        : 'Sin enlaces todavía'}
                  </small>
                </div>
              </li>

              <li className={approved.length > 0 ? 'is-done' : ''}>
                <span className="companion-step-dot" aria-hidden="true">
                  {approved.length > 0 ? '✓' : ''}
                </span>
                <div>
                  <strong>Logros incorporados</strong>
                  <small>
                    {approved.length > 0
                      ? `${approved.length} ${approved.length === 1 ? 'logro en tu Master' : 'logros en tu Master'}`
                      : 'Todavía sin logros aprobados'}
                  </small>
                </div>
              </li>

              {doc.cvs.length > 0 ? (
                <li className="is-done">
                  <span className="companion-step-dot" aria-hidden="true">✓</span>
                  <div>
                    <strong>Instancias generadas</strong>
                    <small>
                      {doc.cvs.length} {doc.cvs.length === 1 ? 'CV a medida' : 'CVs a medida'}
                    </small>
                  </div>
                </li>
              ) : null}
            </ul>

            <footer className="companion-pop-foot">
              <span>
                {status.completedAt
                  ? `Onboarding completado el ${formatDay(status.completedAt)}`
                  : status.finished
                    ? 'Onboarding completado'
                    : 'Onboarding en curso'}
              </span>
              <ReaderLink
                to={{ view: 'onboarding' }}
                navigate={(route) => {
                  setOpen(false)
                  navigate(route)
                }}
                className="companion-pop-link"
              >
                Importar más
              </ReaderLink>
            </footer>
          </section>
        </div>
      ) : null}
    </div>
  )
}

/**
 * Floating live toast that appears in the bottom-right corner whenever the chat assistant
 * detects a new skill or achievement for CV auto-update.
 */
export function AutoUpdateSkillToast({
  document: doc,
  navigate,
  onReview,
}: {
  document: ResumeDocument
  navigate: Navigate
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
}) {
  const [dismissedIds, setDismissedIds] = useState<string[]>([])
  const [liveSyncedItem, setLiveSyncedItem] = useState<Experience | null>(null)
  const [busy, setBusy] = useState(false)
  const seenIdsRef = useRef<Set<string> | null>(null)

  const notificationsEnabled =
    doc.profile.extra?.autoUpdateNotifications !== false &&
    doc.profile.extra?.autoUpdateSkillToast !== false

  // Detect brand-new approved items arriving over live sync while the workspace is open
  useEffect(() => {
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(doc.bank.map((item) => item.id))
      return
    }
    const previous = seenIdsRef.current
    const newlyArrived = doc.bank.filter((item) => !previous.has(item.id))
    seenIdsRef.current = new Set(doc.bank.map((item) => item.id))

    const autoSavedWithSkills = newlyArrived.find(
      (item) => reviewStatus(item) === 'approved' && item.skills.length > 0,
    )
    if (autoSavedWithSkills) {
      setLiveSyncedItem(autoSavedWithSkills)
    }
  }, [doc.bank])

  if (!notificationsEnabled) return null

  const pendingItem = doc.bank.find(
    (item) => reviewStatus(item) === 'pending' && !dismissedIds.includes(item.id),
  )

  const target = pendingItem ?? (liveSyncedItem && !dismissedIds.includes(liveSyncedItem.id) ? liveSyncedItem : null)
  if (!target) return null

  const isPending = reviewStatus(target) === 'pending'
  const skills = target.skills.map((s) => s.trim()).filter(Boolean)

  function hideCurrent() {
    setDismissedIds((current) => [...current, target!.id])
    if (liveSyncedItem?.id === target!.id) setLiveSyncedItem(null)
  }

  async function decide(decision: ReviewDecision) {
    setBusy(true)
    try {
      await onReview(target!, decision)
      hideCurrent()
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className="autoupdate-toast" role="status" aria-live="polite">
      <div className="autoupdate-toast-head">
        <div className="autoupdate-toast-badge">
          <CompanionGlyph size={26} hasAlert />
          <div>
            <span className="autoupdate-kicker">Auto-update de CV</span>
            <strong>
              {skills.length > 0
                ? 'Nueva habilidad detectada en el chat'
                : 'Nuevo logro detectado en el chat'}
            </strong>
          </div>
        </div>
        <button
          type="button"
          className="autoupdate-close"
          aria-label="Cerrar notificación"
          onClick={hideCurrent}
        >
          ×
        </button>
      </div>

      {skills.length > 0 ? (
        <div className="companion-pop-skills">
          {skills.slice(0, 5).map((skill) => (
            <span key={skill}>+ {skill}</span>
          ))}
        </div>
      ) : null}

      <p className="autoupdate-toast-text">{target.text}</p>

      <div className="autoupdate-toast-actions">
        {isPending ? (
          <>
            <button
              type="button"
              className="companion-mini-btn is-primary"
              disabled={busy}
              onClick={() => void decide('approved')}
            >
              {busy ? 'Actualizando…' : 'Sumar a mi CV'}
            </button>
            <button
              type="button"
              className="companion-mini-btn"
              disabled={busy}
              onClick={() => void decide('dismissed')}
            >
              Descartar
            </button>
          </>
        ) : (
          <ReaderLink
            to={{ view: 'career' }}
            navigate={(route) => {
              hideCurrent()
              navigate(route)
            }}
            className="companion-mini-btn is-primary"
          >
            Ver en Mi Perfil →
          </ReaderLink>
        )}
      </div>
    </aside>
  )
}

/**
 * Dynamic inline alert shown on Mi Master ONLY when new skills or achievements
 * arrived from chats and are waiting to be approved.
 */
export function MasterCompanionBanner({
  document: doc,
  onReview,
}: {
  document: ResumeDocument
  onReview: (item: Experience, decision: ReviewDecision) => Promise<void>
}) {
  const [expanded, setExpanded] = useState(true)
  const [busyId, setBusyId] = useState('')
  const pending = doc.bank.filter((item) => reviewStatus(item) === 'pending')

  if (pending.length === 0) return null

  const newSkills = collectUniqueSkills(pending)

  async function decide(item: Experience, decision: ReviewDecision) {
    setBusyId(item.id)
    try {
      await onReview(item, decision)
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="companion-banner is-alert" aria-label="Auto-update de CV">
      <div className="companion-banner-top">
        <div className="companion-banner-lead">
          <CompanionGlyph size={40} hasAlert />
          <div className="companion-banner-copy">
            <strong>
              Auto-update · {pending.length}{' '}
              {pending.length === 1 ? 'nueva habilidad o logro detectado' : 'nuevas habilidades y logros detectados'}
            </strong>
            {newSkills.length > 0 ? (
              <div className="companion-skills" aria-label="Habilidades detectadas">
                {newSkills.slice(0, 6).map((skill) => (
                  <span key={skill} className="companion-skill-tag">
                    + {skill}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          className="companion-toggle-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Ocultar' : 'Revisar'}
        </button>
      </div>

      {expanded ? (
        <ul className="companion-inline-queue">
          {pending.map((item) => (
            <li key={item.id}>
              <div>
                <p>{item.text}</p>
                {item.skills.length > 0 ? <small>{item.skills.join(' · ')}</small> : null}
              </div>
              <div className="companion-inline-actions">
                <button
                  type="button"
                  className="reader-button is-primary"
                  disabled={busyId === item.id}
                  onClick={() => void decide(item, 'approved')}
                >
                  Sumar al CV
                </button>
                <button
                  type="button"
                  className="reader-button"
                  disabled={busyId === item.id}
                  onClick={() => void decide(item, 'dismissed')}
                >
                  Descartar
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
