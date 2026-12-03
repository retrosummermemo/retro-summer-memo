/** Widget: a CV drawn in the chat, as it prints, with its review and quick requests. */
import { ask, brandBar, h, start, useStyles } from './shared'
import type { CvView } from './types'

useStyles(`
.page { background: #FFFFFF; color: #1F1B22; border: 1px solid var(--line); border-radius: 6px; padding: 28px 30px; box-shadow: 0 1px 2px rgba(0,0,0,.06), 0 8px 24px rgba(83,67,97,.08); font-size: 12.5px; line-height: 1.45; max-width: 820px; margin: 0 auto; width: 100%; }
.page.serif { font-family: "EB Garamond", Garamond, "Times New Roman", serif; font-size: 13.5px; }
.page h1 { margin: 0; font-size: 22px; letter-spacing: .01em; color: var(--accent); }
.page .headline { margin: 2px 0 0; font-weight: 600; }
.page .contact { margin: 4px 0 0; color: #5D5563; font-size: 11.5px; }
.page h2 { margin: 16px 0 6px; padding-bottom: 3px; border-bottom: 1.5px solid var(--accent); color: var(--accent); font-size: 12px; text-transform: uppercase; letter-spacing: .08em; }
.page .summary { margin: 10px 0 0; }
.item { margin: 8px 0; break-inside: avoid; }
.item-head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.item-title { font-weight: 600; }
.item-meta { color: #5D5563; white-space: nowrap; }
.item-sub { color: #3F3845; font-style: italic; }
.item ul { margin: 4px 0 0; padding-left: 18px; }
.item li { margin: 2px 0; }
.inline { margin: 0; }
.review { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
.review h3 { margin: 0 0 6px; font-size: 13px; }
.review ul { margin: 0; padding-left: 18px; color: var(--muted); }
@media (max-width: 520px) { .page { padding: 18px 16px; } }
`)

void start<CvView>('Retro Summer Memo · CV', (cv, app) => {
  const root = document.getElementById('root')!
  if (cv.kind !== 'cv') return
  const page = h(
    'article',
    { class: cv.serif ? 'page serif' : 'page', style: `--accent:${cv.accent}`, 'aria-label': `CV ${cv.title}` },
    h('h1', {}, cv.name || 'Tu nombre'),
    cv.headline ? h('p', { class: 'headline' }, cv.headline) : null,
    cv.contact.length ? h('p', { class: 'contact' }, cv.contact.join('  ·  ')) : null,
    cv.summary ? h('p', { class: 'summary' }, cv.summary) : null,
    cv.sections.map((section) =>
      h(
        'section',
        {},
        h('h2', {}, section.title),
        section.inline?.length ? h('p', { class: 'inline' }, section.inline.join(' · ')) : null,
        section.items.map((item) =>
          h(
            'div',
            { class: 'item' },
            h('div', { class: 'item-head' }, h('span', { class: 'item-title' }, item.title), item.meta ? h('span', { class: 'item-meta' }, item.meta) : null),
            item.subtitle ? h('div', { class: 'item-sub' }, item.subtitle) : null,
            item.text ? h('div', {}, item.text) : null,
            item.bullets.length ? h('ul', {}, item.bullets.map((bullet) => h('li', {}, bullet))) : null,
          ),
        ),
      ),
    ),
  )

  const findings = cv.review.findings
  root.append(
    h(
      'div',
      { class: 'shell' },
      brandBar(app, `${cv.title}${cv.version ? ` · ${cv.version.label}` : ' · borrador'}`, cv.open_url),
      cv.target ? h('div', { class: 'muted' }, `Para: ${cv.target} · ~${cv.review.pages} ${cv.review.pages === 1 ? 'página' : 'páginas'}`) : null,
      page,
      findings.length
        ? h('div', { class: 'review' }, h('h3', {}, 'Para pulir'), h('ul', {}, findings.map((finding) => h('li', {}, finding))))
        : null,
      cv.suggestions.length
        ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Pedidos rápidos' }, cv.suggestions.map((item) => h('button', { type: 'button', click: () => ask(app, item.prompt) }, item.label)))
        : null,
    ),
  )
})
