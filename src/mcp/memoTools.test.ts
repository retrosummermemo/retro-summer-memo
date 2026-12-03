/**
 * The Memo tools and the chat widgets, through the same HTTP handler the Edge Function uses.
 */
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server'
import { describe, expect, it } from 'vitest'
import { createLocalStore } from '../adapters/local'
import { createMemoryInbox } from '../adapters/memoryInbox'
import { memoryStorage } from '../test/memoryStorage'
import { sampleDocument } from '../test/sample'
import { registerTools } from './tools'
import { CV_WIDGET, MEMO_WIDGET, WIDGET_MIME_TYPE } from './views'

const now = new Date('2026-12-03T12:00:00.000Z')

async function setup() {
  const store = createLocalStore(memoryStorage(), 'memo-test')
  await store.save(sampleDocument())
  const inbox = createMemoryInbox()
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: 'test', version: '0' })
    registerTools(server, { store, inbox, now: () => now })
    return server
  })
  async function rpc(method: string, params: unknown) {
    const response = await handler.fetch(
      new Request('http://localhost/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
    )
    const body = await response.text()
    return JSON.parse(body.split('\n').find((line) => line.startsWith('data:'))?.slice(5) ?? body)
  }
  async function raw(name: string, args: Record<string, unknown> = {}) {
    const message = await rpc('tools/call', { name, arguments: args })
    if (message.error) throw new Error(JSON.stringify(message.error))
    return message.result
  }
  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await raw(name, args)
    const text = result.content[0].text as string
    return result.isError ? { error: text } : text.startsWith('{') ? JSON.parse(text) : text
  }
  return { store, inbox, rpc, raw, call, load: async () => (await store.load())! }
}

describe('Memo tools', () => {
  it('remembers a book in a new section, asks about pending facts and settles them', async () => {
    const { call, load } = await setup()
    const saved = await call('remember', {
      items: [{ text: 'Estoy escribiendo un libro de arquitectura', kind: 'project', section: 'Publicaciones', entry: { title: 'Arquitectura sin humo' } }],
      confirmed: true,
      source: 'ChatGPT',
    })
    expect(saved.remembered[0]).toMatchObject({ status: 'saved' })
    expect(saved.view_url).toContain('view=memo')
    expect((await load()).sections.some((section) => section.name === 'Publicaciones')).toBe(true)
    expect((await load()).memo[0].source).toBe('chatgpt')

    const pending = await call('remember', { items: [{ text: 'Corro maratones', kind: 'interest', entry: { title: 'Maratones' } }], confirmed: false })
    expect(pending.remembered[0].status).toBe('pending')
    const started = await call('get_started')
    expect(started.memo.pending).toEqual([{ memo_id: pending.remembered[0].memo_id, text: 'Corro maratones' }])
    const review = await call('review_memo')
    expect(review.next_steps[0]).toMatch(/waiting in the Memo/)

    await call('resolve_memo', { memo_ids: [pending.remembered[0].memo_id], decision: 'saved' })
    const memo = await call('get_memo', { query: 'maratones' })
    expect(memo.memo[0]).toMatchObject({ status: 'saved', kind_label: 'Interés' })
  })

  it('refuses private life and says why', async () => {
    const { call, load } = await setup()
    const result = await call('remember', { items: [{ text: 'Me diagnosticaron diabetes', kind: 'note' }], confirmed: true })
    expect(result.skipped).toEqual([{ text: 'Me diagnosticaron diabetes', reason: 'health' }])
    expect((await load()).memo).toEqual([])
  })

  it('hands over the inbox, images included, and marks it read', async () => {
    const { call, raw, inbox } = await setup()
    await inbox.add({ kind: 'text', name: 'Nota', text: 'Trabajé 4 años en Acme liderando pagos.' })
    await inbox.add({ kind: 'link', name: 'LinkedIn', text: 'https://www.linkedin.com/in/ada' })
    await inbox.add({ kind: 'file', name: 'certificado.png', text: '', mimeType: 'image/png' }, new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }))
    expect((await call('get_started')).inbox).toMatchObject({ new_items: 3 })

    const result = await raw('read_inbox')
    const listed = JSON.parse(result.content[0].text)
    expect(listed.items.map((item: { kind: string }) => item.kind).sort()).toEqual(['file', 'link', 'text'])
    expect(result.content[1]).toMatchObject({ type: 'image', mimeType: 'image/png', data: 'iVBORw==' })

    await call('mark_inbox_read', { ids: listed.items.map((item: { id: string }) => item.id) })
    expect((await call('get_started')).inbox).toEqual({ new_items: 0 })
  })
})

describe('Chat widgets', () => {
  it('declares the widgets on the tools and serves their HTML', async () => {
    const { rpc } = await setup()
    const tools = (await rpc('tools/list', {})).result.tools as { name: string; _meta?: { ui?: { resourceUri?: string } } }[]
    expect(tools.find((tool) => tool.name === 'show_cv')?._meta?.ui?.resourceUri).toBe(CV_WIDGET)
    expect(tools.find((tool) => tool.name === 'build_cv')?._meta?.ui?.resourceUri).toBe(CV_WIDGET)
    expect(tools.find((tool) => tool.name === 'show_memo')?._meta?.ui?.resourceUri).toBe(MEMO_WIDGET)

    const read = await rpc('resources/read', { uri: CV_WIDGET })
    const content = read.result.contents[0]
    expect(content.mimeType).toBe(WIDGET_MIME_TYPE)
    expect(content.text).toMatch(/^<!doctype html>/)
    expect(content.text).toContain('<div id="root">')
    expect(content.text.length).toBeGreaterThan(5_000)
    expect(content.text.indexOf('</script>')).toBe(content.text.lastIndexOf('</script>'))
  })

  it('draws a CV and the Memo as structured content, with text for clients without widgets', async () => {
    const { raw, call } = await setup()
    const built = await raw('build_cv', { title: 'CV Web', experience_ids: [] })
    expect(built.structuredContent).toMatchObject({ kind: 'cv', title: 'CV Web', name: 'Ada Lovelace' })
    const shown = await raw('show_cv', {})
    expect(shown.structuredContent).toMatchObject({ kind: 'cv', version: { label: expect.stringMatching(/^v\d+$/) } })
    expect(shown.content[0].text).toContain('Ver y descargar: https://retro-summer-memo.com/?view=cvs')

    await call('remember', { items: [{ text: 'Doy charlas de accesibilidad', kind: 'project', section: 'Charlas', entry: { title: 'Accesibilidad para todos' } }], confirmed: true })
    const memo = await raw('show_memo', {})
    expect(memo.structuredContent).toMatchObject({ kind: 'memo', stats: { facts: 1 } })
    expect(memo.structuredContent.months[0].facts[0].filed).toEqual(['Charlas', 'Accesibilidad para todos'])
    expect(memo.content[0].text).toContain('Doy charlas de accesibilidad')
  })
})
