import { loginLink, readerLink } from '../../../domain/readerRoute'
import { WorkspaceIcon } from '../reader/WorkspaceIcon'

type PricingPlan = {
  id: 'free' | 'pro' | 'annual'
  name: string
  badge?: string
  description: string
  amount: string
  period: string
  note?: string
  features: string[]
  cta: string
  featured?: boolean
  framedPerk?: {
    title: string
    detail: string
  }
}

const plans: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Para empezar a crear tu CV conversando con tu asistente.',
    amount: '$0',
    period: 'USD · para siempre',
    features: [
      'Generá tu CV con ChatGPT o Claude',
      'Templates básicos en formato A4',
      'Vista previa y descarga lista para enviar',
    ],
    cta: 'Empezar gratis',
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Para llevar cada postulación ordenada y tu perfil siempre al día.',
    amount: '$1.99',
    period: 'USD / mes',
    note: 'Cancelás cuando quieras.',
    features: [
      'Todo lo del plan Free',
      'Acceso a todos los templates',
      'Funciones avanzadas de seguimiento',
      'Tu página personal publicada',
      'Auto-update: te mantiene al día siempre',
    ],
    cta: 'Elegir Pro',
  },
  {
    id: 'annual',
    name: 'Anual',
    badge: 'Mejor valor',
    description: 'Todo lo del plan mensual, más tu CV físico encuadrado en tu pared.',
    amount: '$9.99',
    period: 'USD / año',
    note: 'Equivale a $0.83 USD / mes · ahorrás 58%.',
    features: [
      'Todo lo incluido en el plan Pro',
      'Templates completos y seguimiento avanzado',
      'Página personal y auto-update continuo',
      'Te enviamos tu CV encuadrado a cualquier parte del mundo',
    ],
    framedPerk: {
      title: 'CV encuadrado con envío global',
      detail: 'Lo imprimimos en papel editorial, lo encuadramos y te lo mandamos estés donde estés.',
    },
    cta: 'Elegir Anual',
    featured: true,
  },
]

function FramedCvIllustration() {
  return (
    <svg className="pricing-frame-art" width="44" height="54" viewBox="0 0 44 54" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="40" height="50" rx="4" fill="#231f27" stroke="#e9bdab" strokeWidth="1.5" />
      <rect x="6" y="6" width="32" height="42" rx="1.5" fill="#17161a" stroke="#e9bdab" strokeOpacity=".35" strokeWidth="1" />
      <rect x="10" y="10" width="24" height="34" rx="1" fill="#f5f2ed" />
      <rect x="13" y="14" width="11" height="2.4" rx="1" fill="#2a262c" />
      <rect x="13" y="18.2" width="7" height="1.5" rx=".75" fill="#a65b49" />
      <rect x="13" y="22.5" width="18" height="1.4" rx=".7" fill="#6f6a72" />
      <rect x="13" y="25.5" width="15" height="1.4" rx=".7" fill="#9a949d" />
      <rect x="13" y="30" width="18" height="1.4" rx=".7" fill="#6f6a72" />
      <rect x="13" y="33" width="14" height="1.4" rx=".7" fill="#9a949d" />
      <rect x="13" y="37.5" width="16" height="1.4" rx=".7" fill="#6f6a72" />
    </svg>
  )
}

export function LandingPricing({ canOpenWorkspace }: { canOpenWorkspace: boolean }) {
  const actionHref = canOpenWorkspace ? readerLink({ view: 'career' }) : loginLink()

  return (
    <section id="precios" className="landing-section landing-pricing" aria-labelledby="pricing-title" tabIndex={-1}>
      <header className="pricing-head">
        <span className="landing-kicker">Planes y precios</span>
        <h2 id="pricing-title">
          Planes simples, sin <em>vueltas.</em>
        </h2>
        <p>
          Arrancá gratis desde tu asistente y pasá a Pro o Anual cuando quieras sumar seguimiento avanzado, página personal o tu CV encuadrado.
        </p>
      </header>

      <div className="pricing-grid">
        {plans.map((plan) => (
          <article key={plan.id} className={plan.featured ? 'pricing-card is-featured' : 'pricing-card'}>
            <div className="pricing-card-top">
              <div className="pricing-name-row">
                <h3>{plan.name}</h3>
                {plan.badge ? <span className="pricing-badge">{plan.badge}</span> : null}
              </div>
              <p className="pricing-desc">{plan.description}</p>
            </div>

            <div className="pricing-price-block">
              <p className="pricing-price">
                <span className="pricing-amount">{plan.amount}</span>
                <span className="pricing-period">{plan.period}</span>
              </p>
              <p className="pricing-note">{plan.note ?? '\u00A0'}</p>
            </div>

            <ul className="pricing-features">
              {plan.features.map((feature) => (
                <li key={feature}>
                  <span className="pricing-check" aria-hidden="true">
                    <WorkspaceIcon name="check" size={15} />
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            {plan.framedPerk ? (
              <div className="pricing-framed">
                <FramedCvIllustration />
                <div>
                  <strong>{plan.framedPerk.title}</strong>
                  <p>{plan.framedPerk.detail}</p>
                </div>
              </div>
            ) : null}

            <a
              href={actionHref}
              className={plan.featured ? 'landing-button is-primary pricing-cta' : 'landing-button pricing-cta'}
            >
              {plan.cta}
            </a>
          </article>
        ))}
      </div>
    </section>
  )
}
