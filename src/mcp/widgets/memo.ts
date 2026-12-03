/** Widget: the user's Memo in the chat: what it holds, what waits for a yes, and what to do next. */
import { ask, brandBar, h, start, addStyles } from './shared'
import type { MemoView, MemoViewFact } from './types'

addStyles(`
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 8px; }
.stat { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; }
.stat b { display: block; font-size: 20px; color: var(--plum); }
.stat span { color: var(--muted); font-size: 12px; }
.panel { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; gap: 8px; }
.panel h3 { margin: 0; font-size: 13px; }
.fact { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; align-items: start; padding: 8px 0; border-top: 1px solid var(--line); }
.fact:first-of-type { border-top: 0; }
.kind { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--apricot); padding-top: 2px; min-width: 84px; }
.filed { color: var(--muted); font-size: 12px; }
.actions { display: flex; gap: 6px; margin-top: 4px; }
.month { font-weight: 600; color: var(--plum); margin-top: 4px; }
.done { color: var(--ok); }
.next button { text-align: left; border-radius: 10px; width: 100%; }
`)

void start<MemoView>('Retro Summer Memo · Memo', (memo, app) => {
  const root = document.getElementById('root')!
  if (memo.kind !== 'memo') return

  const factRow = (fact: MemoViewFact, pending = false) => {
    const actions = pending
      ? h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'primary', click: (event) => resolve(event, fact, 'saved') }, 'Sumar'),
          h('button', { type: 'button', click: (event) => resolve(event, fact, 'dismissed') }, 'Descartar'),
        )
      : null
    return h(
      'div',
      { class: 'fact' },
      h('span', { class: 'kind' }, fact.kind_label),
      h('div', {}, h('div', {}, fact.text), fact.filed.length ? h('div', { class: 'filed' }, `→ ${fact.filed.join(' · ')}`) : null, actions),
    )
  }

  async function resolve(event: Event, fact: MemoViewFact, decision: 'saved' | 'dismissed') {
    const box = (event.currentTarget as HTMLElement).closest('.actions')
    if (!box) return
    box.replaceChildren(h('span', { class: 'muted' }, 'Guardando…'))
    try {
      const result = await app.callServerTool({ name: 'resolve_memo', arguments: { memo_ids: [fact.memo_id], decision } })
      box.replaceChildren(h('span', { class: result.isError ? 'muted' : 'done' }, result.isError ? 'No se pudo. Pedíselo al chat.' : decision === 'saved' ? '✓ Sumado' : 'Descartado'))
    } catch {
      box.replaceChildren(h('span', { class: 'muted' }, 'No se pudo desde acá: pedíselo al chat.'))
    }
  }

  const stats = [
    [memo.stats.facts, 'recuerdos'],
    [memo.stats.sections, 'secciones'],
    [memo.stats.achievements, 'logros'],
    [memo.stats.cvs, 'CVs'],
  ] as const

  root.append(
    h(
      'div',
      { class: 'shell' },
      brandBar(app, memo.name ? `Memo de ${memo.name}` : 'Tu Memo', memo.open_url),
      h('div', { class: 'stats' }, stats.map(([value, label]) => h('div', { class: 'stat' }, h('b', {}, String(value)), h('span', {}, label)))),
      memo.pending.length
        ? h('div', { class: 'panel' }, h('h3', {}, `Esperan tu OK (${memo.pending.length})`), memo.pending.map((fact) => factRow(fact, true)))
        : null,
      memo.suggestions.length
        ? h(
            'div',
            { class: 'panel next' },
            h('h3', {}, 'Qué sigue'),
            memo.suggestions.map((item) => h('button', { type: 'button', click: () => ask(app, item.prompt) }, `${item.label} →`)),
          )
        : null,
      memo.months.length
        ? h(
            'div',
            { class: 'panel' },
            h('h3', {}, 'Lo último'),
            memo.months.flatMap((month) => [h('div', { class: 'month' }, month.label), ...month.facts.map((fact) => factRow(fact))]),
          )
        : h('div', { class: 'empty' }, 'Tu Memo está vacío. Contame qué estás haciendo: proyectos, cursos, logros, lo que te interesa.'),
      memo.sections.length ? h('div', { class: 'chips' }, memo.sections.map((section) => h('span', { class: 'chip' }, `${section.name} · ${section.count}`))) : null,
    ),
  )
})
