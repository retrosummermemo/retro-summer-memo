import { describe, expect, it } from 'vitest'
import {
  assistantById,
  assistants,
  buildMemoPrompt,
  capabilityOf,
  describeUploads,
  launchUrl,
  matchConnectedApp,
  summarizeInbox,
} from './assistants'

describe('assistants', () => {
  it('says honestly which plans can save', () => {
    expect(capabilityOf('claude', 'free')).toBe('write')
    expect(capabilityOf('chatgpt', 'plus')).toBe('none')
    expect(capabilityOf('chatgpt', 'pro')).toBe('read')
    expect(capabilityOf('chatgpt', 'business')).toBe('write')
    expect(capabilityOf('gemini', 'workspace')).toBe('none')
    expect(assistants.filter((item) => item.recommended).map((item) => item.id)).toEqual(['claude'])
  })

  it('falls back to the first plan and assistant', () => {
    expect(capabilityOf('claude', 'unknown')).toBe('write')
    expect(assistantById('nope').id).toBe('claude')
  })

  it('recognizes authorized clients by name', () => {
    expect(matchConnectedApp('ChatGPT')).toBe('chatgpt')
    expect(matchConnectedApp('claude.ai')).toBe('claude')
    expect(matchConnectedApp('Le Chat by Mistral')).toBe('lechat')
    expect(matchConnectedApp('Cursor')).toBe('other')
  })

  it('prefills ChatGPT and Claude, and opens the others empty', () => {
    expect(launchUrl('chatgpt', 'Hola Memo')).toEqual({ url: 'https://chatgpt.com/?q=Hola%20Memo', prefilled: true })
    expect(launchUrl('claude', 'Hola')).toEqual({ url: 'https://claude.ai/new?q=Hola', prefilled: true })
    expect(launchUrl('gemini', 'Hola')).toEqual({ url: 'https://gemini.google.com/app', prefilled: false })
    expect(launchUrl('other', 'Hola')).toEqual({ url: '', prefilled: false })
    expect(launchUrl('chatgpt', 'x'.repeat(4000))).toEqual({ url: 'https://chatgpt.com/', prefilled: false })
  })
})

describe('memo prompt', () => {
  const items = [
    { kind: 'file' as const, name: 'CV 2024.pdf', text: '', mimeType: 'application/pdf' },
    { kind: 'file' as const, name: 'perfil.png', text: '', mimeType: 'image/png' },
    { kind: 'file' as const, name: 'nota.m4a', text: '', mimeType: 'audio/mp4' },
    { kind: 'link' as const, name: 'LinkedIn', text: 'https://linkedin.com/in/ana', mimeType: '' },
    { kind: 'text' as const, name: 'Mi libro', text: 'Estoy escribiendo un libro', mimeType: '' },
    { kind: 'dictation' as const, name: 'Audio', text: 'Trabajé en Acme', mimeType: '' },
  ]

  it('summarizes what was uploaded', () => {
    const summary = summarizeInbox(items)
    expect(summary).toEqual({ files: ['CV 2024.pdf'], notes: 1, links: ['https://linkedin.com/in/ana'], dictations: 1, audios: 1, images: 1 })
    expect(describeUploads(summary)).toBe('1 archivo (CV 2024.pdf), 1 nota, 1 link, 1 audio dictado, 1 audio grabado y 1 imagen')
  })

  it('names the app and tells the assistant to read the inbox', () => {
    const prompt = buildMemoPrompt({ assistantId: 'chatgpt', summary: summarizeInbox(items) })
    expect(prompt).toMatch(/^Usá la app Retro Summer Memo\./)
    expect(prompt).toContain('read_inbox')
    expect(prompt).toContain('No inventes nada')
  })

  it('starts from a conversation when nothing was uploaded', () => {
    const prompt = buildMemoPrompt({ assistantId: 'claude', summary: summarizeInbox([]) })
    expect(prompt).toMatch(/^Usá el conector Retro Summer Memo\./)
    expect(prompt).not.toContain('read_inbox')
    expect(prompt).toContain('get_started')
  })
})
