import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { ResumeDocument } from '../../../domain/model'
import {
  annualMemoToPublicPayload,
  buildExampleAnnualMemo,
  createAnnualMemo,
  createDirectorsCutStarter,
  hasPersonalSiteContent,
  hasPersonalSiteStory,
  isValidCustomDomain,
  normalizeCustomDomain,
  personalSiteTemplates,
  toPublicSitePayload,
  type AnnualMemo,
  type PersonalSite,
  type PersonalSiteChapter,
  type PersonalSiteLink,
  type PersonalSiteWork,
} from '../../../domain/personalSite'
import { prompts } from '../assistant/prompts'
import { examplePortrait, exampleStripPhotos } from '../site/examplePhotos'
import { PersonalSiteRenderer } from '../site/PersonalSiteRenderer'
import { AssistantRequest, type AssistantContext } from './ReaderShared'
import { SiteOnboardingWizard } from './SiteOnboardingWizard'
import './siteReader.css'

type SiteMode = 'site' | 'memos'
type EditorTab = 'identity' | 'content' | 'domain'
type ViewportMode = 'desktop' | 'mobile'

type SiteReaderProps = {
  document: ResumeDocument
  assistant: AssistantContext
  onUpdateDocument: (updater: (current: ResumeDocument) => ResumeDocument) => Promise<void>
}

function resizePhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('Formato de imagen no compatible.'))
      image.onload = () => {
        const size = 320
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'))
          return
        }
        const side = Math.min(image.width, image.height)
        const sx = (image.width - side) / 2
        const sy = (image.height - side) / 2
        ctx.drawImage(image, sx, sy, side, side, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.84))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function SiteReader({ document: doc, assistant, onUpdateDocument }: SiteReaderProps) {
  const [draft, setDraft] = useState<PersonalSite>(() => doc.personalSite)
  const [syncedJson, setSyncedJson] = useState(() => JSON.stringify(doc.personalSite))
  const [mode, setMode] = useState<SiteMode>('site')
  const [selectedMemoId, setSelectedMemoId] = useState<string>(() => doc.personalSite.memos?.[0]?.id ?? '')
  const [newMemoYear, setNewMemoYear] = useState(() => String(new Date().getFullYear()))
  const [highlightInput, setHighlightInput] = useState('')
  const [tab, setTab] = useState<EditorTab>('identity')
  const [viewport, setViewport] = useState<ViewportMode>('desktop')
  const [editorOpen, setEditorOpen] = useState(true)
  const [manualEditorRequested, setManualEditorRequested] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const [copiedDns, setCopiedDns] = useState(false)
  const [facetInput, setFacetInput] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const storedJson = JSON.stringify(doc.personalSite)
  const draftJson = JSON.stringify(draft)
  const dirty = draftJson !== syncedJson

  // Sync external updates (e.g. from MCP assistant) when user has no unsaved local edits.
  if (storedJson !== syncedJson && !dirty) {
    setDraft(doc.personalSite)
    setSyncedJson(storedJson)
  }

  const normalizedDomain = normalizeCustomDomain(draft.customDomain)
  const domainValid = !normalizedDomain || isValidCustomDomain(normalizedDomain)
  const canPublish = Boolean(normalizedDomain && isValidCustomDomain(normalizedDomain))
  const dnsRecordHost = dnsSubdomainLabel(normalizedDomain)
  const hasContent = hasPersonalSiteContent(draft)
  const showSiteWizard = mode === 'site' && !hasPersonalSiteStory(draft) && !manualEditorRequested

  // When the user hasn't created content yet, preview a complete minimalist example so the site is immediately visible.
  const previewSource = useMemo(() => {
    if (hasContent) return draft
    return {
      ...createDirectorsCutStarter(
        doc.profile.name || 'Mateo Vidal',
        normalizedDomain || 'tu-sitio.com',
        examplePortrait,
        exampleStripPhotos,
      ),
      templateId: draft.templateId,
    }
  }, [hasContent, draft, doc.profile.name, normalizedDomain])

  const payload = useMemo(() => toPublicSitePayload(previewSource, doc.profile), [previewSource, doc.profile])
  const memos = useMemo(
    () => [...(draft.memos ?? [])].sort((a, b) => b.year.localeCompare(a.year)),
    [draft.memos],
  )
  const activeMemo = useMemo(
    () => memos.find((item) => item.id === selectedMemoId) ?? memos[0] ?? null,
    [memos, selectedMemoId],
  )
  const targetMemoYear = activeMemo?.year || newMemoYear.trim() || String(new Date().getFullYear())
  const memoAssistantPrompt = `Generá o actualizá mi memo anual ${targetMemoYear} en Retro Summer Memo usando save_annual_memo. No lo hagas como un recap de fin de año tipo Spotify: resumí todo mi recorrido de forma breve pero enfocá el memo en lo nuevo — lo último que estuve haciendo, construyendo y aprendiendo durante ${targetMemoYear}. Consultá antes mi sitio personal y mi Master CV.`
  const activeMemoPayload = useMemo(
    () => (activeMemo ? annualMemoToPublicPayload(activeMemo, draft, doc.profile) : null),
    [activeMemo, draft, doc.profile],
  )

  function patchMemo(memoId: string, partial: Partial<AnnualMemo>) {
    patch({
      memos: (draft.memos ?? []).map((item) =>
        item.id === memoId ? { ...item, ...partial, updatedAt: new Date().toISOString() } : item,
      ),
    })
  }

  function handleCreateMemo() {
    const year = newMemoYear.trim() || String(new Date().getFullYear())
    const created = createAnnualMemo(year, draft, doc.profile.name)
    patch({ memos: [created, ...(draft.memos ?? [])] })
    setSelectedMemoId(created.id)
    setMode('memos')
  }

  function handleCreateExampleMemo() {
    const year = newMemoYear.trim() || String(new Date().getFullYear())
    const created = buildExampleAnnualMemo(year, draft, doc.profile, doc.bank)
    patch({ memos: [created, ...(draft.memos ?? [])] })
    setSelectedMemoId(created.id)
    setMode('memos')
  }

  function handleDeleteMemo(memoId: string) {
    const next = (draft.memos ?? []).filter((item) => item.id !== memoId)
    patch({ memos: next })
    if (selectedMemoId === memoId) {
      setSelectedMemoId(next[0]?.id ?? '')
    }
  }

  function patch(partial: Partial<PersonalSite>) {
    setDraft((current) => ({ ...current, ...partial }))
    setSaveMessage('')
    setSaveError('')
  }

  async function saveSite(nextSite: PersonalSite = draft) {
    const cleanedDomain = normalizeCustomDomain(nextSite.customDomain)
    if (cleanedDomain && !isValidCustomDomain(cleanedDomain)) {
      setSaveError('Ingresá un dominio válido, por ejemplo tu-nombre.com o bio.tudominio.com.')
      return
    }
    if (nextSite.published && !cleanedDomain) {
      setSaveError('Para publicar necesitás configurar un dominio o subdominio propio.')
      return
    }
    const prepared: PersonalSite = {
      ...nextSite,
      customDomain: cleanedDomain,
    }
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try {
      await onUpdateDocument((current) => ({
        ...current,
        personalSite: prepared,
      }))
      setDraft(prepared)
      setSyncedJson(JSON.stringify(prepared))
      setSaveMessage(prepared.published ? `Publicado en ${cleanedDomain}` : 'Cambios guardados')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo guardar tu sitio.'
      setSaveError(
        message.includes('personal_sites_custom_domain_unique')
          ? 'Ese dominio ya está en uso por otra cuenta.'
          : message,
      )
    } finally {
      setSaving(false)
    }
  }

  async function patchAndSaveSite(partial: Partial<PersonalSite>) {
    const nextSite: PersonalSite = { ...draft, ...partial }
    setDraft(nextSite)
    await onUpdateDocument((current) => ({ ...current, personalSite: nextSite }))
    setSyncedJson(JSON.stringify(nextSite))
  }

  function applyStarter() {
    const starter = createDirectorsCutStarter(doc.profile.name, normalizedDomain)
    setDraft({ ...starter, templateId: draft.templateId })
    setSaveMessage('')
    setSaveError('')
    setEditorOpen(true)
    setTab('identity')
  }

  async function handlePhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const dataUrl = await resizePhotoFile(file)
      patch({ avatarUrl: dataUrl })
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'No se pudo cargar la foto.')
    }
  }

  function addFacet() {
    const value = facetInput.trim()
    if (!value) return
    if (draft.facets.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setFacetInput('')
      return
    }
    patch({ facets: [...draft.facets, value] })
    setFacetInput('')
  }

  function removeFacet(index: number) {
    patch({ facets: draft.facets.filter((_, i) => i !== index) })
  }

  function addWork() {
    const item: PersonalSiteWork = {
      id: crypto.randomUUID(),
      title: '',
      role: '',
      year: String(new Date().getFullYear()),
      category: '',
      summary: '',
      url: '',
    }
    patch({ works: [...draft.works, item] })
  }

  function updateWork(id: string, changes: Partial<PersonalSiteWork>) {
    patch({ works: draft.works.map((item) => (item.id === id ? { ...item, ...changes } : item)) })
  }

  function removeWork(id: string) {
    patch({ works: draft.works.filter((item) => item.id !== id) })
  }

  function addChapter() {
    const item: PersonalSiteChapter = { id: crypto.randomUUID(), title: '', body: '' }
    patch({ chapters: [...draft.chapters, item] })
  }

  function updateChapter(id: string, changes: Partial<PersonalSiteChapter>) {
    patch({ chapters: draft.chapters.map((item) => (item.id === id ? { ...item, ...changes } : item)) })
  }

  function removeChapter(id: string) {
    patch({ chapters: draft.chapters.filter((item) => item.id !== id) })
  }

  function addLink() {
    const item: PersonalSiteLink = { id: crypto.randomUUID(), label: '', url: '', note: '' }
    patch({ links: [...draft.links, item] })
  }

  function updateLink(id: string, changes: Partial<PersonalSiteLink>) {
    patch({ links: draft.links.map((item) => (item.id === id ? { ...item, ...changes } : item)) })
  }

  function removeLink(id: string) {
    patch({ links: draft.links.filter((item) => item.id !== id) })
  }

  async function copyCname() {
    try {
      await navigator.clipboard.writeText('cname.vercel-dns.com')
      setCopiedDns(true)
      window.setTimeout(() => setCopiedDns(false), 2000)
    } catch {
      // Clipboard may be blocked in insecure contexts.
    }
  }

  return (
    <main className="reader-page site-page" id="reader-content" tabIndex={-1}>
      <header className="site-topbar">
        <div className="site-topbar-title">
          <h1>Mi sitio</h1>
          <div className="site-mode-switch" role="tablist" aria-label="Tipo de publicación">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'site'}
              className={mode === 'site' ? 'is-active' : undefined}
              onClick={() => setMode('site')}
            >
              Sitio web
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'memos'}
              className={mode === 'memos' ? 'is-active' : undefined}
              onClick={() => setMode('memos')}
            >
              Memos anuales {memos.length > 0 ? `(${memos.length})` : ''}
            </button>
          </div>
          <span className="site-status-pill">
            <span className={`reader-dot${draft.published && canPublish ? ' is-live' : ''}`} />
            {draft.published && normalizedDomain
              ? normalizedDomain
              : normalizedDomain
                ? `Borrador · ${normalizedDomain}`
                : 'Borrador'}
          </span>
        </div>

        {!showSiteWizard ? (
          <>
            <div className="site-theme-pills" role="group" aria-label="Estilo visual del sitio">
              {personalSiteTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={draft.templateId === tpl.id}
                  onClick={() => patch({ templateId: tpl.id })}
                >
                  <span className="site-theme-dot" style={{ background: tpl.surface, borderColor: tpl.accent }} aria-hidden="true" />
                  <span>{tpl.name}</span>
                </button>
              ))}
            </div>

            <div className="site-topbar-actions">
              <div className="site-viewport-switch" role="group" aria-label="Tamaño de vista previa">
                <button type="button" aria-pressed={viewport === 'desktop'} onClick={() => setViewport('desktop')}>
                  Desktop
                </button>
                <button type="button" aria-pressed={viewport === 'mobile'} onClick={() => setViewport('mobile')}>
                  Mobile
                </button>
              </div>

              <button type="button" className="reader-button site-compact-btn" onClick={() => setEditorOpen((open) => !open)}>
                {editorOpen ? 'Ocultar editor' : 'Editar sitio'}
              </button>

              <button type="button" className="reader-button site-compact-btn" onClick={() => setFullscreen(true)}>
                Pantalla completa
              </button>

              <button
                type="button"
                className="reader-button is-primary site-compact-btn"
                disabled={saving || !dirty}
                onClick={() => void saveSite()}
              >
                {saving ? 'Guardando…' : dirty ? 'Guardar' : 'Guardado'}
              </button>
            </div>
          </>
        ) : null}
      </header>

      {saveError ? <div className="site-feedback is-error" role="alert">{saveError}</div> : null}
      {saveMessage ? <div className="site-feedback is-ok" role="status">{saveMessage}</div> : null}

      {showSiteWizard ? (
        <SiteOnboardingWizard
          document={doc}
          draft={draft}
          assistant={assistant}
          resizePhoto={resizePhotoFile}
          onPatchAndSave={patchAndSaveSite}
          onSwitchToManual={(useStarter) => {
            if (useStarter) applyStarter()
            setManualEditorRequested(true)
          }}
        />
      ) : mode === 'site' ? (
      <div className={`site-workspace${editorOpen ? '' : ' is-preview-only'}`}>
        <section className="site-preview-column" aria-label="Vista previa en vivo de tu sitio">
          <div className="site-preview-chrome">
            <div className="site-preview-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="site-preview-url">
              https://{normalizedDomain || 'tu-sitio.com'}
            </div>
            {normalizedDomain && doc.personalSite.published && !dirty ? (
              <a
                className="site-chrome-link"
                href={`/?site_host=${encodeURIComponent(normalizedDomain)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Abrir público ↗
              </a>
            ) : null}
          </div>

          {!hasContent ? (
            <div className="site-sample-banner">
              <span>Estás viendo un ejemplo. Empezá con esta base para editarlo con tu foto, bio y links.</span>
              <button type="button" className="reader-button is-primary site-compact-btn" onClick={applyStarter}>
                Usar esta base
              </button>
            </div>
          ) : null}

          <div className={`site-preview-stage is-${viewport}`}>
            <div className="site-preview-frame">
              <PersonalSiteRenderer payload={payload} embedded />
            </div>
          </div>
        </section>

        {editorOpen ? (
          <aside className="site-editor" aria-label="Editor de página personal">
            <div className="site-tabs" role="tablist" aria-label="Secciones de edición">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'identity'}
                className={`site-tab${tab === 'identity' ? ' is-active' : ''}`}
                onClick={() => setTab('identity')}
              >
                Perfil y foto
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'content'}
                className={`site-tab${tab === 'content' ? ' is-active' : ''}`}
                onClick={() => setTab('content')}
              >
                Proyectos y links
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'domain'}
                className={`site-tab${tab === 'domain' ? ' is-active' : ''}`}
                onClick={() => setTab('domain')}
              >
                Dominio
              </button>
            </div>

            <div className="site-editor-scroll">
              {tab === 'identity' ? (
                <div className="site-panel-stack">
                  <div className="site-block">
                    <div className="site-block-head">
                      <h2>Foto y presentación</h2>
                      {!hasContent ? (
                        <button type="button" className="site-text-action" onClick={applyStarter}>
                          Cargar ejemplo
                        </button>
                      ) : null}
                    </div>

                    <div className="site-avatar-control">
                      {draft.avatarUrl?.trim() ? (
                        <img className="site-avatar-thumb" src={draft.avatarUrl.trim()} alt="Foto personal" />
                      ) : (
                        <div className="site-avatar-thumb is-empty" aria-hidden="true">Foto</div>
                      )}
                      <div className="site-avatar-actions">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(event) => void handlePhotoUpload(event)}
                        />
                        <div className="site-avatar-buttons">
                          <button
                            type="button"
                            className="reader-button site-compact-btn"
                            onClick={() => fileInputRef.current?.click()}
                          >
                            {draft.avatarUrl ? 'Cambiar foto' : 'Subir foto'}
                          </button>
                          {draft.avatarUrl ? (
                            <button
                              type="button"
                              className="site-text-action is-danger"
                              onClick={() => patch({ avatarUrl: '' })}
                            >
                              Quitar
                            </button>
                          ) : null}
                        </div>
                        <input
                          type="url"
                          className="site-avatar-url"
                          aria-label="URL de tu foto"
                          value={draft.avatarUrl?.startsWith('data:') ? '' : draft.avatarUrl ?? ''}
                          placeholder="o pegá la URL de una foto (https://…)"
                          onChange={(event) => patch({ avatarUrl: event.target.value })}
                        />
                      </div>
                    </div>

                    <div className="site-grid-2">
                      <label className="site-field">
                        <span>Nombre</span>
                        <input
                          type="text"
                          value={draft.displayName}
                          placeholder={doc.profile.name || 'Tu nombre'}
                          onChange={(event) => patch({ displayName: event.target.value })}
                        />
                      </label>
                      <label className="site-field">
                        <span>Ubicación</span>
                        <input
                          type="text"
                          value={draft.location}
                          placeholder="Buenos Aires"
                          onChange={(event) => patch({ location: event.target.value })}
                        />
                      </label>
                    </div>

                    <label className="site-field">
                      <span>Saludo / línea principal</span>
                      <input
                        type="text"
                        value={draft.tagline}
                        placeholder="Hola, soy… Diseño productos y escribo código."
                        onChange={(event) => patch({ tagline: event.target.value })}
                      />
                    </label>

                    <label className="site-field">
                      <span>Bio breve</span>
                      <textarea
                        rows={3}
                        value={draft.bio}
                        placeholder="Dos o tres líneas naturales sobre vos y qué te interesa construir."
                        onChange={(event) => patch({ bio: event.target.value })}
                      />
                    </label>

                    <label className="site-field">
                      <span>Ahora (opcional)</span>
                      <textarea
                        rows={2}
                        value={draft.now}
                        placeholder="En qué estás trabajando o qué te entusiasma hoy."
                        onChange={(event) => patch({ now: event.target.value })}
                      />
                    </label>

                    <div className="site-field">
                      <span>Facetas (opcional)</span>
                      {draft.facets.length > 0 ? (
                        <div className="site-chip-list">
                          {draft.facets.map((facet, index) => (
                            <span key={`${facet}-${index}`} className="site-chip">
                              {facet}
                              <button type="button" aria-label={`Quitar ${facet}`} onClick={() => removeFacet(index)}>
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <div className="site-inline-add">
                        <input
                          type="text"
                          value={facetInput}
                          placeholder="Ej: Producto, Fotografía…"
                          onChange={(event) => setFacetInput(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              addFacet()
                            }
                          }}
                        />
                        <button type="button" className="reader-button site-compact-btn" onClick={addFacet}>
                          Sumar
                        </button>
                      </div>
                    </div>

                    <div className="site-grid-2">
                      <label className="site-field">
                        <span>Botón o link principal</span>
                        <input
                          type="text"
                          value={draft.ctaLabel}
                          placeholder="Escribime"
                          onChange={(event) => patch({ ctaLabel: event.target.value })}
                        />
                      </label>
                      <label className="site-field">
                        <span>Destino</span>
                        <input
                          type="text"
                          value={draft.ctaUrl}
                          placeholder="mailto:hola@tu-sitio.com"
                          onChange={(event) => patch({ ctaUrl: event.target.value })}
                        />
                      </label>
                    </div>

                    <label className="site-field">
                      <span>Pie de página</span>
                      <input
                        type="text"
                        value={draft.colophon}
                        placeholder="Hecho sin apuro."
                        onChange={(event) => patch({ colophon: event.target.value })}
                      />
                    </label>

                    <label className="site-toggle">
                      <input
                        type="checkbox"
                        checked={draft.showCareerHighlights}
                        onChange={(event) => patch({ showCareerHighlights: event.target.checked })}
                      />
                      <span>
                        <strong>Mostrar recorrido breve</strong>
                        <small>Lista simple de roles y empresas desde tu Master (nunca logros privados).</small>
                      </span>
                    </label>
                  </div>

                  <div className="site-assistant-strip">
                    <AssistantRequest assistant={assistant} label="Redactar con tu asistente" prompt={prompts.personalSite} />
                  </div>
                </div>
              ) : null}

              {tab === 'content' ? (
                <div className="site-panel-stack">
                  <div className="site-block">
                    <div className="site-block-head">
                      <h2>Links & redes</h2>
                      <button type="button" className="site-text-action" onClick={addLink}>
                        + Agregar link
                      </button>
                    </div>

                    {draft.links.length === 0 ? (
                      <p className="reader-muted">Sumá tu email, GitHub, LinkedIn, Instagram o portfolio.</p>
                    ) : (
                      <div className="site-repeat-list">
                        {draft.links.map((link) => (
                          <div key={link.id} className="site-repeat-card">
                            <div className="site-repeat-head">
                              <span className="site-repeat-index">{link.label || 'Link'}</span>
                              <button type="button" className="site-text-action is-danger" onClick={() => removeLink(link.id)}>
                                Quitar
                              </button>
                            </div>
                            <div className="site-grid-2">
                              <label className="site-field">
                                <span>Nombre</span>
                                <input
                                  type="text"
                                  value={link.label}
                                  placeholder="GitHub"
                                  onChange={(event) => updateLink(link.id, { label: event.target.value })}
                                />
                              </label>
                              <label className="site-field">
                                <span>Nota breve</span>
                                <input
                                  type="text"
                                  value={link.note ?? ''}
                                  placeholder="Código y notas"
                                  onChange={(event) => updateLink(link.id, { note: event.target.value })}
                                />
                              </label>
                            </div>
                            <label className="site-field">
                              <span>URL o mailto:</span>
                              <input
                                type="text"
                                value={link.url}
                                placeholder="https://github.com/usuario"
                                onChange={(event) => updateLink(link.id, { url: event.target.value })}
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="site-block">
                    <div className="site-block-head">
                      <h2>Proyectos</h2>
                      <button type="button" className="site-text-action" onClick={addWork}>
                        + Agregar proyecto
                      </button>
                    </div>

                    {draft.works.length === 0 ? (
                      <p className="reader-muted">Destacá 2 o 3 cosas que construiste o te representan.</p>
                    ) : (
                      <div className="site-repeat-list">
                        {draft.works.map((work, index) => (
                          <div key={work.id} className="site-repeat-card">
                            <div className="site-repeat-head">
                              <span className="site-repeat-index">Proyecto {String(index + 1).padStart(2, '0')}</span>
                              <button type="button" className="site-text-action is-danger" onClick={() => removeWork(work.id)}>
                                Quitar
                              </button>
                            </div>
                            <div className="site-grid-2">
                              <label className="site-field">
                                <span>Título</span>
                                <input
                                  type="text"
                                  value={work.title}
                                  placeholder="Nombre del proyecto"
                                  onChange={(event) => updateWork(work.id, { title: event.target.value })}
                                />
                              </label>
                              <label className="site-field">
                                <span>Año</span>
                                <input
                                  type="text"
                                  value={work.year}
                                  placeholder="2026"
                                  onChange={(event) => updateWork(work.id, { year: event.target.value })}
                                />
                              </label>
                            </div>
                            <label className="site-field">
                              <span>En una línea</span>
                              <textarea
                                rows={2}
                                value={work.summary}
                                placeholder="Qué es y por qué te importa."
                                onChange={(event) => updateWork(work.id, { summary: event.target.value })}
                              />
                            </label>
                            <label className="site-field">
                              <span>Link (opcional)</span>
                              <input
                                type="url"
                                value={work.url}
                                placeholder="https://…"
                                onChange={(event) => updateWork(work.id, { url: event.target.value })}
                              />
                            </label>
                            <label className="site-field">
                              <span>Foto / imagen del proyecto (URL opcional)</span>
                              <input
                                type="url"
                                value={work.imageUrl ?? ''}
                                placeholder="https://…/captura.png"
                                onChange={(event) => updateWork(work.id, { imageUrl: event.target.value })}
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="site-block">
                    <div className="site-block-head">
                      <h2>Notas breves</h2>
                      <button type="button" className="site-text-action" onClick={addChapter}>
                        + Agregar nota
                      </button>
                    </div>

                    {draft.chapters.length === 0 ? (
                      <p className="reader-muted">Un párrafo corto sobre cómo trabajás o qué te apasiona.</p>
                    ) : (
                      <div className="site-repeat-list">
                        {draft.chapters.map((chapter, index) => (
                          <div key={chapter.id} className="site-repeat-card">
                            <div className="site-repeat-head">
                              <span className="site-repeat-index">Nota {String(index + 1).padStart(2, '0')}</span>
                              <button type="button" className="site-text-action is-danger" onClick={() => removeChapter(chapter.id)}>
                                Quitar
                              </button>
                            </div>
                            <label className="site-field">
                              <span>Título</span>
                              <input
                                type="text"
                                value={chapter.title}
                                placeholder="Sobre cómo trabajo"
                                onChange={(event) => updateChapter(chapter.id, { title: event.target.value })}
                              />
                            </label>
                            <label className="site-field">
                              <span>Texto</span>
                              <textarea
                                rows={3}
                                value={chapter.body}
                                placeholder="Contalo con tus palabras…"
                                onChange={(event) => updateChapter(chapter.id, { body: event.target.value })}
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              {tab === 'domain' ? (
                <div className="site-panel-stack">
                  <div className="site-block">
                    <h2>Dominio propio</h2>
                    <p className="reader-muted">
                      Tu página se sirve en tu dominio o subdominio (por ejemplo <code>tu-nombre.com</code>).
                    </p>

                    <label className="site-field">
                      <span>Dominio o subdominio</span>
                      <input
                        type="text"
                        value={draft.customDomain}
                        placeholder="tu-nombre.com"
                        onChange={(event) => patch({ customDomain: event.target.value })}
                      />
                      {!domainValid ? (
                        <small className="site-field-error">Usá solo el hostname, sin https:// ni rutas.</small>
                      ) : null}
                    </label>

                    <label className="site-toggle">
                      <input
                        type="checkbox"
                        checked={draft.published}
                        disabled={!canPublish}
                        onChange={(event) => patch({ published: event.target.checked })}
                      />
                      <span>
                        <strong>Publicar en mi dominio</strong>
                        <small>
                          {canPublish
                            ? `Visible en https://${normalizedDomain} (nunca muestra tus CVs privados ni postulaciones).`
                            : 'Escribí un dominio válido arriba para activar la publicación.'}
                        </small>
                      </span>
                    </label>

                    <div className="site-dns-card">
                      <div className="site-dns-head">
                        <strong>Registro DNS (una sola vez)</strong>
                        <button type="button" className="site-text-action" onClick={() => void copyCname()}>
                          {copiedDns ? 'Copiado ✓' : 'Copiar CNAME'}
                        </button>
                      </div>
                      <dl className="site-dns-table">
                        <div>
                          <dt>Tipo</dt>
                          <dd>CNAME</dd>
                        </div>
                        <div>
                          <dt>Host</dt>
                          <dd>{dnsRecordHost}</dd>
                        </div>
                        <div>
                          <dt>Destino</dt>
                          <dd>cname.vercel-dns.com</dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>
      ) : (
        <div className="memos-shell">
          <div className="memos-bar">
            <div className="memos-year-list" role="tablist" aria-label="Memos anuales">
              {memos.map((memo) => (
                <button
                  key={memo.id}
                  type="button"
                  role="tab"
                  aria-selected={activeMemo?.id === memo.id}
                  className={activeMemo?.id === memo.id ? 'memos-year-pill is-active' : 'memos-year-pill'}
                  onClick={() => setSelectedMemoId(memo.id)}
                >
                  <strong>{memo.year}</strong>
                  <span>{memo.title}</span>
                  {memo.published ? <span className="reader-dot is-live" title="Publicado" /> : null}
                </button>
              ))}
            </div>
            <form
              className="memos-new-form"
              onSubmit={(event) => {
                event.preventDefault()
                handleCreateMemo()
              }}
            >
              <input
                type="text"
                aria-label="Año del nuevo memo"
                value={newMemoYear}
                onChange={(event) => setNewMemoYear(event.target.value)}
                placeholder="2026"
                maxLength={8}
              />
              <button type="submit" className="reader-button is-primary site-compact-btn">
                + Nuevo memo anual
              </button>
            </form>
            <button type="button" className="reader-button site-compact-btn" onClick={handleCreateExampleMemo}>
              Cargar ejemplo
            </button>
            <AssistantRequest
              label="Generar memo con asistente"
              assistant={assistant}
              prompt={memoAssistantPrompt}
            />
          </div>

          {activeMemo && activeMemoPayload ? (
            <div className={`site-workspace${editorOpen ? '' : ' is-preview-only'}`}>
              <section className="site-preview-column" aria-label={`Vista previa del memo ${activeMemo.year}`}>
                <div className="site-preview-chrome">
                  <div className="site-preview-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="site-preview-url">
                    https://{normalizedDomain || 'tu-sitio.com'}/{activeMemo.year}
                  </div>
                </div>

                <div className={`site-preview-stage is-${viewport}`}>
                  <div className="site-preview-frame">
                    <PersonalSiteRenderer payload={activeMemoPayload} embedded />
                  </div>
                </div>
              </section>

              {editorOpen ? (
                <aside className="site-editor" aria-label={`Editor de memo ${activeMemo.year}`}>
                  <div className="site-editor-body">
                    <div className="site-panel-stack">
                      <div className="site-section-box">
                        <div className="site-section-head">
                          <h3>Memo {activeMemo.year}</h3>
                          <button
                            type="button"
                            className="site-text-action"
                            onClick={() => handleDeleteMemo(activeMemo.id)}
                          >
                            Eliminar
                          </button>
                        </div>

                        <div className="memos-grid-2">
                          <label className="site-field">
                            <span>Año</span>
                            <input
                              type="text"
                              value={activeMemo.year}
                              onChange={(event) => patchMemo(activeMemo.id, { year: event.target.value })}
                            />
                          </label>
                          <label className="site-field">
                            <span>Estilo</span>
                            <select
                              value={activeMemo.templateId}
                              onChange={(event) =>
                                patchMemo(activeMemo.id, {
                                  templateId: event.target.value as AnnualMemo['templateId'],
                                })
                              }
                            >
                              {personalSiteTemplates.map((tpl) => (
                                <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="site-field">
                          <span>Título del memo</span>
                          <input
                            type="text"
                            value={activeMemo.title}
                            placeholder={`Memo ${activeMemo.year}`}
                            onChange={(event) => patchMemo(activeMemo.id, { title: event.target.value })}
                          />
                        </label>

                        <label className="site-field">
                          <span>Subtítulo</span>
                          <input
                            type="text"
                            value={activeMemo.subtitle}
                            placeholder="Resumen de mi año"
                            onChange={(event) => patchMemo(activeMemo.id, { subtitle: event.target.value })}
                          />
                        </label>

                        <label className="site-field">
                          <span>Nota de apertura</span>
                          <textarea
                            rows={3}
                            value={activeMemo.intro}
                            onChange={(event) => patchMemo(activeMemo.id, { intro: event.target.value })}
                          />
                        </label>

                        <label className="site-toggle">
                          <input
                            type="checkbox"
                            checked={activeMemo.published}
                            onChange={(event) => patchMemo(activeMemo.id, { published: event.target.checked })}
                          />
                          <span>
                            <strong>Memo publicado</strong>
                            <small>Visible en /{activeMemo.year} cuando publiques tu sitio.</small>
                          </span>
                        </label>
                      </div>

                      <div className="site-section-box">
                        <div className="site-section-head">
                          <h3>Hitos del año</h3>
                        </div>
                        <div className="site-facet-list">
                          {activeMemo.highlights.map((item, idx) => (
                            <span key={`${item}-${idx}`} className="site-facet-chip">
                              {item}
                              <button
                                type="button"
                                aria-label={`Quitar ${item}`}
                                onClick={() =>
                                  patchMemo(activeMemo.id, {
                                    highlights: activeMemo.highlights.filter((_, i) => i !== idx),
                                  })
                                }
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="site-facet-add">
                          <input
                            type="text"
                            placeholder="Ej: Lanzamos v2 en producción"
                            value={highlightInput}
                            onChange={(event) => setHighlightInput(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' && highlightInput.trim()) {
                                event.preventDefault()
                                patchMemo(activeMemo.id, {
                                  highlights: [...activeMemo.highlights, highlightInput.trim()],
                                })
                                setHighlightInput('')
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="reader-button site-compact-btn"
                            onClick={() => {
                              if (!highlightInput.trim()) return
                              patchMemo(activeMemo.id, {
                                highlights: [...activeMemo.highlights, highlightInput.trim()],
                              })
                              setHighlightInput('')
                            }}
                          >
                            Sumar
                          </button>
                        </div>
                      </div>

                      <div className="site-section-box">
                        <div className="site-section-head">
                          <h3>Secciones del memo</h3>
                          <button
                            type="button"
                            className="site-text-action"
                            onClick={() =>
                              patchMemo(activeMemo.id, {
                                chapters: [
                                  ...activeMemo.chapters,
                                  { id: crypto.randomUUID(), title: '', body: '' },
                                ],
                              })
                            }
                          >
                            + Sección
                          </button>
                        </div>
                        <div className="site-repeat-list">
                          {activeMemo.chapters.map((chapter) => (
                            <div key={chapter.id} className="site-repeat-item">
                              <div className="site-repeat-head">
                                <input
                                  type="text"
                                  value={chapter.title}
                                  placeholder="Título de la sección"
                                  onChange={(event) =>
                                    patchMemo(activeMemo.id, {
                                      chapters: activeMemo.chapters.map((c) =>
                                        c.id === chapter.id ? { ...c, title: event.target.value } : c,
                                      ),
                                    })
                                  }
                                />
                                <button
                                  type="button"
                                  className="site-remove-btn"
                                  aria-label="Eliminar sección"
                                  onClick={() =>
                                    patchMemo(activeMemo.id, {
                                      chapters: activeMemo.chapters.filter((c) => c.id !== chapter.id),
                                    })
                                  }
                                >
                                  ×
                                </button>
                              </div>
                              <textarea
                                rows={3}
                                value={chapter.body}
                                placeholder="Escribí tus notas…"
                                onChange={(event) =>
                                  patchMemo(activeMemo.id, {
                                    chapters: activeMemo.chapters.map((c) =>
                                      c.id === chapter.id ? { ...c, body: event.target.value } : c,
                                    ),
                                  })
                                }
                              />
                            </div>
                          ))}
                        </div>

                        <label className="site-field">
                          <span>Cierre / Próximo año</span>
                          <textarea
                            rows={2}
                            value={activeMemo.closing}
                            placeholder="En qué quiero enfocarme el próximo año…"
                            onChange={(event) => patchMemo(activeMemo.id, { closing: event.target.value })}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </aside>
              ) : null}
            </div>
          ) : (
            <div className="memos-empty">
              <h2>Todavía no creaste memos anuales</h2>
              <p>
                Cada memo es una foto anual de tu sitio personal: un resumen sobrio de lo último que estuviste haciendo y aprendiendo, para poder recorrerlo año tras año.
              </p>
              <div className="reader-actions">
                <button type="button" className="reader-button is-primary" onClick={handleCreateExampleMemo}>
                  Ver ejemplo autogenerado
                </button>
                <AssistantRequest
                  label="Generar memo con asistente"
                  assistant={assistant}
                  prompt={memoAssistantPrompt}
                />
                <button type="button" className="reader-button" onClick={handleCreateMemo}>
                  Crear en blanco ({newMemoYear || new Date().getFullYear()})
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {fullscreen ? (
        <div
          className="site-fullscreen-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa a pantalla completa"
        >
          <div className="site-fullscreen-bar">
            <span>
              Vista previa · <strong>{normalizedDomain || 'tu-sitio.com'}</strong>
            </span>
            <div className="site-fullscreen-templates">
              {personalSiteTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={draft.templateId === tpl.id ? 'is-active' : ''}
                  onClick={() => patch({ templateId: tpl.id })}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
            <button type="button" className="reader-button site-compact-btn" onClick={() => setFullscreen(false)}>
              Cerrar vista previa
            </button>
          </div>
          <div className="site-fullscreen-body">
            <PersonalSiteRenderer payload={mode === 'memos' && activeMemoPayload ? activeMemoPayload : payload} />
          </div>
        </div>
      ) : null}
    </main>
  )
}

function dnsSubdomainLabel(domain: string): string {
  if (!domain) return 'www'
  const parts = domain.split('.')
  if (parts.length <= 2) return '@'
  return parts.slice(0, -2).join('.')
}
