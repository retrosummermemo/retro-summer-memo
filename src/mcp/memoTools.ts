/**
 * The Memo tools: what the assistant uses to keep the user's professional life on record while
 * they talk (remember), to settle facts waiting for a yes (resolve_memo), to read and review the
 * Memo (get_memo, review_memo) and to read what the user dropped in the web onboarding
 * (read_inbox, mark_inbox_read).
 */
import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import {
  INBOX_TEXT_LIMIT,
  INLINE_IMAGE_LIMIT,
  describeInboxItem,
  isAudio,
  isImage,
  type InboxItem,
} from '../domain/inbox'
import { forgetMemo, kindLabel, memoKinds, memoTimeline, remember, resolveMemo, type MemoEntry } from '../domain/memo'
import { memoInsights, type MemoInsights } from '../domain/memoInsights'
import type { ResumeDocument } from '../domain/model'
import { readerLink } from '../domain/readerRoute'
import type { DocumentStore } from '../ports/documentStore'
import type { InboxStore } from '../ports/inbox'
import { APP_URL } from './guide'
import { CV_WIDGET, MEMO_WIDGET, WIDGET_MIME_TYPE, cvText, cvView, memoText, memoView as memoWidgetView, widgetHtml, widgetMeta, widgetResourceMeta, widgets } from './views'

type Context = { store: DocumentStore; inbox?: InboxStore; now: () => Date; open: () => Promise<ResumeDocument> }

const json = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] })

const kindList = memoKinds.map((item) => `${item.kind} (${item.hint})`).join('; ')

const memoItem = z.object({
  text: z.string().min(1).describe('The fact, one or two sentences, in the user’s language and words ("Estoy escribiendo un libro sobre arquitectura de software").'),
  kind: z.string().optional().describe(`What it is: ${kindList}. Any other word works too.`),
  happened_on: z.string().optional().describe('When it happened, as told: YYYY-MM-DD, YYYY-MM, YYYY, or "" unknown.'),
  section: z
    .string()
    .optional()
    .describe(
      'Where it goes: an existing section id or name (list_sections), or a new name that creates it ("Intereses", "Publicaciones", "Charlas", "Voluntariado", "Cursos", "Certificaciones", "Idiomas", "Premios", "Docencia"…). Names of the same family are matched ("Hobbies" finds "Intereses"). Defaults by kind: project → Proyectos personales, interest → Intereses, learning → Cursos, role → experience, education → education.',
    ),
  entry: z
    .object({
      id: z.string().optional().describe('An existing entry (role, project, book…) from list_sections.'),
      title: z.string().optional().describe('Its name: the book, the project, the course, the role. Matched inside the section, created when new.'),
      subtitle: z.string().optional().describe('Company, school, publisher, issuer, platform…'),
      location: z.string().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
      description: z.string().optional().describe('One or two lines: what it is and why it matters.'),
      url: z.string().optional(),
    })
    .optional()
    .describe('The thing this fact is about. Omit for facts that only belong in the Memo (a note, a skill without a place).'),
  achievement: z
    .string()
    .optional()
    .describe('When there is a result worth a CV line: the bullet (action verb + what + measurable result). Kind "achievement" uses text when omitted. Never invent numbers.'),
  skills: z.array(z.string()).optional().describe('Skills or tools it shows.'),
  profile: z.record(z.string(), z.string()).optional().describe('Goals and preferences, as profile keys: target_roles, seniority, modality, salary_expectation, industries_to_avoid…'),
})

export function registerMemoTools(server: McpServer, { store, inbox, now, open }: Context) {
  const memoUrl = readerLink({ view: 'memo' }, APP_URL)

  server.registerTool(
    'remember',
    {
      title: 'Guardar en el Memo',
      description: `Keeps something the user told you about their professional life in their Memo, and files it where it belongs. Use it in ANY conversation, even when they mention it in passing and never say "Memo" or "Resume": a project (a book they are writing, an app, a podcast, a startup), something they are learning or finished studying, an achievement with a result, a new job or promotion, a talk, volunteering, teaching, an award, a lasting interest that says something about them professionally, what they are looking for. One item per fact; several facts go in one call.

How to file: pick the kind; give section + entry when the fact is about a thing (the book → section "Publicaciones", entry title = the book; a side project → "Proyectos personales"; marathons → "Intereses"). New sections and entries are created; existing ones are matched and updated. Add achievement when there is a CV-worthy result. Goals go in profile.

Asking first: unless the user asked you to save it, ask once, briefly and in their language ("¿Lo sumo a tu Memo? Lo guardaría en Publicaciones como 'Arquitectura sin humo'"), then call with confirmed=true. If you cannot ask now without breaking the flow, call with confirmed=false: it waits in the Memo for their yes (resolve_memo). Never store private life (health, beliefs, relationships, family matters, legal or money trouble, ids, passwords): the server refuses it, and so should you. Never invent.

Returns what was saved and where, what was created, and next: CVs or applications this could improve, to offer right away.`,
      inputSchema: z.object({
        items: z.array(memoItem).min(1),
        confirmed: z.boolean().describe('true: the user said yes or asked to save it; false: keep it pending until they confirm.'),
        source: z.string().optional().describe('Which assistant you are: chatgpt, claude, gemini, copilot…'),
        context: z.string().optional().describe('Short label of the conversation ("charla sobre el libro", "entrevista con Acme").'),
      }),
      annotations: { idempotentHint: true },
    },
    async ({ items, confirmed, source, context }) => {
      const document = await open()
      const result = remember(
        document,
        items.map(({ happened_on, ...item }) => ({ ...item, happenedOn: happened_on })),
        { confirmed, source: assistantName(source), context, now: now() },
      )
      if (result.remembered.length > 0) await store.save(result.document)
      const insights = memoInsights(result.document, now())
      return json({
        remembered: result.remembered,
        ...(result.skipped.length
          ? {
              skipped: result.skipped,
              skipped_note: 'Not saved: private life does not go in the Memo. If there is a professional fact inside, rephrase it without the private part and ask again.',
            }
          : {}),
        next: relatedSteps(insights, result.remembered.flatMap((item) => item.filed.filter((link) => link.type === 'experience').map((link) => link.id))),
        tell_the_user: confirmed
          ? 'Say in one line what you saved and where (section · entry). Then offer the most useful next step, if any.'
          : 'Tell them it is waiting for their OK in the Memo; ask when it fits.',
        view_url: memoUrl,
      })
    },
  )

  server.registerTool(
    'resolve_memo',
    {
      title: 'Confirmar o descartar del Memo',
      description:
        'Settles facts waiting in the Memo (pending, from remember with confirmed=false, or get_started/review_memo listing them): decision "saved" files them as planned, "dismissed" drops them. Use after the user answers "¿Lo sumo a tu Memo?".',
      inputSchema: z.object({ memo_ids: z.array(z.string()).min(1), decision: z.enum(['saved', 'dismissed']) }),
      annotations: { idempotentHint: true },
    },
    async ({ memo_ids, decision }) => {
      const document = await open()
      const { document: next, resolved } = resolveMemo(document, memo_ids, decision, now())
      await store.save(next)
      return json({ resolved, view_url: memoUrl })
    },
  )

  server.registerTool(
    'get_memo',
    {
      title: 'Ver el Memo',
      description:
        "The user's Memo, newest first: every fact they told an assistant about their professional life, with where it was filed. Read-only. Use it to answer \"¿qué sabés de mí?\", to recall what they said in other chats, or before writing about them (a CV summary, a bio, an annual memo).",
      inputSchema: z.object({
        kind: z.string().optional().describe('Only this kind (project, interest, achievement…).'),
        status: z.enum(['saved', 'pending', 'dismissed', 'all']).optional().describe('Default: saved and pending.'),
        since: z.string().optional().describe('Only facts told on or after this date (YYYY-MM-DD).'),
        query: z.string().optional().describe('Words to look for.'),
        limit: z.number().int().min(1).max(200).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ kind, status, since, query, limit }) => {
      const document = await open()
      const words = (query ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean)
      const entries = memoTimeline(document.memo).filter(
        (entry) =>
          (!kind || entry.kind === kind) &&
          (status === 'all' || (status ? entry.status === status : entry.status !== 'dismissed')) &&
          (!since || entry.at.slice(0, 10) >= since) &&
          words.every((word) => entry.text.toLocaleLowerCase().includes(word)),
      )
      return json({
        total: entries.length,
        memo: entries.slice(0, limit ?? 50).map(memoView),
        view_url: memoUrl,
      })
    },
  )

  server.registerTool(
    'review_memo',
    {
      title: 'Revisar el Memo',
      description:
        "Analyzes the whole account and says what to do next with what the Memo holds: facts waiting for a yes, CVs built before relevant new achievements (rebuild them), applications with no tailored CV, sections no CV shows, CVs with review findings to polish, roles without achievements, achievements without numbers, skills without evidence, near-duplicate achievements. Read-only. Call it after saving several facts, when the user asks \"¿qué me conviene actualizar?\" or \"dejá mi CV pulido\", and at the start of a career conversation. Act on next_steps with the user, one or two at a time.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const document = await open()
      return json({ ...memoInsights(document, now()), view_url: memoUrl })
    },
  )

  server.registerTool(
    'forget_memo',
    {
      title: 'Borrar del Memo',
      description:
        'Removes facts from the Memo (memo_ids from get_memo). What they created (sections, entries, achievements) stays; delete those with delete_entry or delete_experiences if the user wants. Confirm with the user first.',
      inputSchema: z.object({ memo_ids: z.array(z.string()).min(1) }),
      annotations: { destructiveHint: true },
    },
    async ({ memo_ids }) => {
      const document = await open()
      const unknown = memo_ids.filter((id) => !document.memo.some((entry) => entry.id === id))
      if (unknown.length) throw new Error(`No están en el Memo: ${unknown.join(', ')}. Usá get_memo.`)
      await store.save(forgetMemo(document, memo_ids))
      return json({ forgotten: memo_ids })
    },
  )

  // -------------------------------------------------------------------------
  // Visual answers (MCP Apps): clients that support them draw these in the chat
  // -------------------------------------------------------------------------

  for (const widget of widgets) {
    server.registerResource(
      widget.name,
      widget.uri,
      { title: widget.title, description: widget.description, mimeType: WIDGET_MIME_TYPE, _meta: widgetResourceMeta },
      async () => ({
        contents: [{ uri: widget.uri, mimeType: WIDGET_MIME_TYPE, text: widgetHtml(`Retro Summer Memo · ${widget.title}`, widget.script), _meta: widgetResourceMeta }],
      }),
    )
  }

  server.registerTool(
    'show_cv',
    {
      title: 'Mostrar CV',
      description:
        'Shows a CV drawn as it prints, right in the chat (clients that support MCP Apps render it; the others get its text and link), with what to polish and quick requests. Use it after building or changing a CV, or when the user wants to see one. Read-only. Without cv_id: the CV of application_id, or the most recently built CV.',
      inputSchema: z.object({
        cv_id: z.string().optional(),
        application_id: z.string().optional(),
        version_id: z.string().optional().describe('A version (list_cvs); default the latest one. "draft" shows its current content, not yet built.'),
      }),
      annotations: { readOnlyHint: true },
      _meta: widgetMeta(CV_WIDGET),
    },
    async ({ cv_id, application_id, version_id }) => {
      const document = await open()
      const cv = cv_id
        ? document.cvs.find((item) => item.id === cv_id)
        : application_id
          ? document.cvs.find((item) => item.applicationId === application_id)
          : [...document.cvs].sort((a, b) => (b.versions.at(-1)?.createdAt ?? '').localeCompare(a.versions.at(-1)?.createdAt ?? ''))[0]
      if (!cv) throw new Error(cv_id ? `No existe el CV ${cv_id}. Usá list_cvs.` : application_id ? 'Esa postulación no tiene CV todavía: copy_cv con application_id.' : 'Todavía no hay CVs: armá uno con build_cv.')
      const version = version_id === 'draft' ? undefined : version_id ? cv.versions.find((item) => item.id === version_id) : cv.versions.at(-1)
      if (version_id && version_id !== 'draft' && !version) throw new Error(`El CV no tiene la versión ${version_id}. Usá list_cvs.`)
      const view = cvView(document, cv, version)
      return { content: [{ type: 'text' as const, text: cvText(view) }], structuredContent: view }
    },
  )

  server.registerTool(
    'show_memo',
    {
      title: 'Mostrar el Memo',
      description:
        "Shows the user's Memo in the chat: how much it holds, facts waiting for their OK (they can accept or dismiss them right there), the latest facts by month, their sections and what to do next. Use it when they ask to see their Memo or what you know about them, and after loading a lot at once (onboarding, read_inbox). Read-only.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
      _meta: widgetMeta(MEMO_WIDGET),
    },
    async () => {
      const document = await open()
      const view = memoWidgetView(document, now())
      return { content: [{ type: 'text' as const, text: memoText(view) }], structuredContent: view }
    },
  )

  server.registerTool(
    'read_inbox',
    {
      title: 'Leer lo que subí',
      description:
        "What the user dropped in Retro Summer Memo for you to read: notes, dictated stories, links (LinkedIn, portfolio…), old CVs and other files, with their text when it could be read and images inline. Read-only. Call it when they say they uploaded things (\"ya subí todo\", \"actualizá mi Memo con lo que subí\") or when get_started says the inbox has new items. Then load everything: import_career for CVs and LinkedIn exports, remember for projects, interests and stories; open the links you can; ask about what you could not read. Finally mark_inbox_read with the ids you used.",
      inputSchema: z.object({ include_read: z.boolean().optional().describe('Also items already marked as read.') }),
      annotations: { readOnlyHint: true },
    },
    async ({ include_read }) => {
      if (!inbox) return json({ items: [], note: 'This account has no inbox.' })
      const items = await inbox.list({ status: include_read ? 'all' : 'new' })
      const content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[] = []
      const listed = []
      for (const item of items) {
        listed.push(await inboxView(inbox, item))
        if (isImage(item) && item.size <= INLINE_IMAGE_LIMIT) {
          const bytes = await inbox.read(item)
          if (bytes) content.push({ type: 'image', data: toBase64(bytes), mimeType: item.mimeType })
        }
      }
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                total: listed.length,
                items: listed,
                ...(listed.length === 0 ? { note: 'Nothing new. The user can add more at ' + readerLink({ view: 'onboarding' }, APP_URL) } : {}),
                next: 'Load it all (import_career, remember, update_profile), tell the user in a few lines what you saved, ask about gaps, then mark_inbox_read.',
              },
              null,
              2,
            ),
          },
          ...content,
        ],
      }
    },
  )

  server.registerTool(
    'mark_inbox_read',
    {
      title: 'Marcar como leído',
      description: 'Marks inbox items as read once their content is in the Memo, so they are not loaded twice. The web shows the user what was read.',
      inputSchema: z.object({ ids: z.array(z.string()).min(1) }),
      annotations: { idempotentHint: true },
    },
    async ({ ids }) => {
      if (!inbox) return json({ marked: [] })
      await inbox.markProcessed(ids, now().toISOString())
      return json({ marked: ids })
    },
  )
}

/** For get_started: the Memo and the inbox in a few lines. */
export async function memoBrief(document: ResumeDocument, inbox: InboxStore | undefined, now: Date) {
  const insights = memoInsights(document, now)
  const fresh = inbox ? await inbox.list({ status: 'new' }).catch(() => []) : []
  return {
    memo: {
      facts: insights.memo.saved,
      pending: insights.pending.map(({ memo_id, text }) => ({ memo_id, text })),
      next_steps: insights.next_steps.slice(0, 3),
      more: 'review_memo',
    },
    inbox: fresh.length
      ? { new_items: fresh.length, items: fresh.slice(0, 10).map(describeInboxItem), action: 'Call read_inbox and load everything into the Memo, then mark_inbox_read.' }
      : { new_items: 0 },
  }
}

function relatedSteps(insights: MemoInsights, experienceIds: string[]) {
  const ids = new Set(experienceIds)
  const cvs = insights.cv_refresh
    .filter((refresh) => refresh.new_experiences.some((experience) => ids.has(experience.id)))
    .map((refresh) => ({
      cv_id: refresh.cv_id,
      title: refresh.title,
      ...(refresh.application ? { application: refresh.application } : {}),
      suggestion: 'Built before this: offer to rebuild it with the new achievement (build_cv with cv_id).',
    }))
  return {
    ...(cvs.length ? { cvs_to_refresh: cvs } : {}),
    ...(insights.pending.length ? { pending_in_memo: insights.pending.length } : {}),
    ...(insights.unused_sections.length ? { sections_no_cv_shows: insights.unused_sections.map((section) => section.name) } : {}),
  }
}

function memoView(entry: MemoEntry) {
  return {
    memo_id: entry.id,
    at: entry.at,
    ...(entry.happenedOn ? { happened_on: entry.happenedOn } : {}),
    kind: entry.kind,
    kind_label: kindLabel(entry.kind),
    text: entry.text,
    status: entry.status,
    filed: entry.filed.map((link) => `${link.type}: ${link.label} (${link.id})`),
    source: entry.source || undefined,
    context: entry.context || undefined,
  }
}

async function inboxView(inbox: InboxStore, item: InboxItem) {
  const cut = item.text.length > INBOX_TEXT_LIMIT
  const base = {
    id: item.id,
    kind: item.kind,
    name: item.name || undefined,
    added_at: item.createdAt,
    status: item.status,
    summary: describeInboxItem(item),
  }
  if (item.kind !== 'file') return { ...base, text: item.text }
  const link = await inbox.fileUrl(item, 3600)
  return {
    ...base,
    mime_type: item.mimeType,
    size: item.size,
    ...(item.text ? { text: cut ? `${item.text.slice(0, INBOX_TEXT_LIMIT)}\n[…cortado]` : item.text } : {}),
    ...(link ? { download_url: link, download_note: 'Temporary link (1 hour). Open it if you can read files from links.' } : {}),
    ...(!item.text && isAudio(item)
      ? { note: 'Audio without a transcript: if you cannot listen to it from the link, ask the user to tell you the story here (or to dictate it in Retro Summer Memo).' }
      : !item.text && isImage(item)
        ? { note: 'Image: attached below when small enough.' }
        : !item.text
          ? { note: 'Its text could not be read in the browser: open the link if you can, or ask the user to attach the file in this chat.' }
          : {}),
  }
}

/** chatgpt, claude, gemini, copilot… from however the assistant calls itself. */
export function assistantName(value: string | undefined): string {
  const key = (value ?? '').trim().toLocaleLowerCase()
  if (!key) return 'assistant'
  if (/chatgpt|openai|gpt/.test(key)) return 'chatgpt'
  if (/claude|anthropic/.test(key)) return 'claude'
  if (/gemini|google|bard/.test(key)) return 'gemini'
  if (/copilot|microsoft/.test(key)) return 'copilot'
  if (/grok|xai/.test(key)) return 'grok'
  if (/le ?chat|mistral/.test(key)) return 'mistral'
  if (/^web|retro|app$/.test(key)) return 'web'
  return key.replace(/[^a-z0-9 -]/g, '').slice(0, 24) || 'assistant'
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
