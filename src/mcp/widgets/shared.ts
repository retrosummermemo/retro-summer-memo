/**
 * What every widget shares: the connection to the chat client (MCP Apps, through the official
 * App class, which works in ChatGPT and Claude), theming, and small DOM helpers. Widgets render
 * from the tool result's structuredContent; nothing is fetched from elsewhere.
 */
import { App } from '@modelcontextprotocol/ext-apps'

export type Child = Node | string | null | undefined | false

export function h(tag: string, attrs: Record<string, string | ((event: Event) => void)> = {}, ...children: (Child | Child[])[]): HTMLElement {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === 'function') node.addEventListener(key, value)
    else node.setAttribute(key, value)
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue
    node.append(typeof child === 'string' ? document.createTextNode(child) : child)
  }
  return node
}

const baseStyle = `
:root { color-scheme: light; --paper:#F5F2ED; --card:#FFFFFF; --ink:#26222B; --muted:#6E6574; --line:#E4DDD3; --plum:#534361; --apricot:#A65B49; --gold:#F8CE88; --chip:#F0E8DE; --ok:#3D7A57; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { color-scheme: dark; --paper:#17151A; --card:#211E25; --ink:#F2EEE8; --muted:#A79FAE; --line:#3A3440; --plum:#C9B6DA; --apricot:#E9BDAB; --chip:#2C2731; --ok:#8CC9A4; } }
:root[data-theme="dark"] { color-scheme: dark; --paper:#17151A; --card:#211E25; --ink:#F2EEE8; --muted:#A79FAE; --line:#3A3440; --plum:#C9B6DA; --apricot:#E9BDAB; --chip:#2C2731; --ok:#8CC9A4; }
* { box-sizing: border-box; }
html, body { margin: 0; background: transparent; color: var(--ink); font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
button { font: inherit; cursor: pointer; border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 999px; padding: 6px 12px; }
button:hover { border-color: var(--apricot); }
button.primary { background: var(--plum); color: var(--paper); border-color: var(--plum); }
button:focus-visible, a:focus-visible { outline: 2px solid var(--apricot); outline-offset: 2px; }
a { color: var(--apricot); }
.shell { padding: 14px; display: grid; gap: 12px; }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; justify-content: space-between; }
.brand { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--plum); }
.sun { width: 18px; height: 18px; border-radius: 50% 50% 0 0; background: linear-gradient(var(--gold) 0 40%, transparent 40% 52%, #EE9E7A 52% 72%, transparent 72% 80%, #C67F91 80%); }
.muted { color: var(--muted); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { background: var(--chip); border-radius: 999px; padding: 3px 10px; font-size: 12px; }
.empty { padding: 24px; text-align: center; color: var(--muted); }
`

export function useStyles(css: string) {
  const style = document.createElement('style')
  style.textContent = baseStyle + css
  document.head.append(style)
}

/**
 * Connects to the chat client and calls `render` with each tool result. Falls back to ChatGPT's
 * window.openai.toolOutput when the bridge is not there.
 */
export async function start<T>(name: string, render: (data: T, app: App) => void) {
  const root = document.getElementById('root') ?? document.body.appendChild(h('div', { id: 'root' }))
  const app = new App({ name, version: '1.0.0' })
  const show = (data: unknown) => {
    if (!data || typeof data !== 'object') return
    root.replaceChildren()
    render(data as T, app)
  }
  app.ontoolresult = (result) => show(result.structuredContent)
  app.onhostcontextchanged = (context) => applyTheme(context?.theme)
  try {
    await app.connect()
    applyTheme(app.getHostContext()?.theme)
  } catch {
    // Not inside an MCP Apps host: try ChatGPT's own globals.
  }
  const openai = (window as unknown as { openai?: { toolOutput?: unknown; theme?: string } }).openai
  if (openai?.toolOutput) {
    applyTheme(openai.theme)
    show(openai.toolOutput)
  }
  return app
}

function applyTheme(theme: unknown) {
  if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme
}

/** Opens a link through the host (sandboxed iframes cannot navigate on their own). */
export function openLink(app: App, url: string) {
  app.openLink({ url }).catch(() => window.open(url, '_blank', 'noopener'))
}

/** Sends a message to the chat as if the user typed it. */
export function ask(app: App, text: string) {
  app.sendMessage({ role: 'user', content: [{ type: 'text', text }] }).catch(() => undefined)
}

export function brandBar(app: App, label: string, url: string): HTMLElement {
  return h(
    'div',
    { class: 'bar' },
    h('span', { class: 'brand' }, h('span', { class: 'sun', 'aria-hidden': 'true' }), label),
    h('button', { type: 'button', click: () => openLink(app, url) }, 'Abrir en Retro Summer Memo ↗'),
  )
}
