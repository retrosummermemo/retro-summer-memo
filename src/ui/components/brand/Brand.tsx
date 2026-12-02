import '@fontsource-variable/fraunces/soft.css'
import '@fontsource-variable/fraunces/soft-italic.css'
import '@fontsource-variable/dm-sans'
import './brand.css'

export type LogoVariant = 'sun' | 'page'

const markSrc: Record<LogoVariant, string> = {
  sun: '/brand/retro-summer-memo.svg',
  page: '/brand/retro-summer-memo-page.svg',
}

/**
 * California dusk sliced sun mark (`sun`, default) or its alternate folded-page
 * document variant (`page`).
 */
export function LogoMark({ size = 32, variant = 'sun', className }: { size?: number; variant?: LogoVariant; className?: string }) {
  return <img className={['brand-mark', className].filter(Boolean).join(' ')} src={markSrc[variant]} width={size} height={size} alt="" aria-hidden="true" />
}

/** Full brand name set in soft Fraunces with italic warm apricot "Memo". */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={['wordmark', className].filter(Boolean).join(' ')}>
      Retro Summer <em>Memo</em>
    </span>
  )
}

export function Brand({ size = 32, variant = 'sun', className }: { size?: number; variant?: LogoVariant; className?: string }) {
  return (
    <span className={['brand', className].filter(Boolean).join(' ')}>
      <LogoMark size={size} variant={variant} />
      <Wordmark />
    </span>
  )
}
