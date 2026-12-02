import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  defaultFont,
  defaultFontSize,
  fonts,
  margins,
  pageSizes,
  pageSpec,
  type FontId,
  type FontSize,
  type MarginId,
  type PageSize,
} from '../../../domain/fonts'
import { loginLink, readerLink } from '../../../domain/readerRoute'
import {
  defaultSkillsFormat,
  templateHasRail,
  templates,
  type TemplateId,
  type TemplateMeta,
} from '../../../domain/templates'
import { ReaderDialog } from '../reader/ReaderShared'
import { ResumePreview } from '../ResumePreview'
import { generateExampleCv, marketplaceExamples } from './cvExamples'

type FilterId = 'all' | 'ats' | 'visual' | 'two-column'

const featuredOrder: TemplateId[] = [
  'classic',
  'harvard',
  'editorial',
  'executive',
  'swiss',
  'minimal',
  'timeline',
  'sidebar',
  'nordic',
  'technical',
  'split',
  'ribbon',
  'mono',
  'atelier',
  'obsidian',
  'impact',
  'cards',
]

const visualAccentIds = new Set<TemplateId>([
  'obsidian',
  'atelier',
  'impact',
  'executive',
  'cards',
  'editorial',
  'ribbon',
  'nordic',
  'split',
  'technical',
])

const orderedTemplates: TemplateMeta[] = [
  ...featuredOrder.flatMap((id) => {
    const found = templates.find((item) => item.id === id)
    return found ? [found] : []
  }),
  ...templates.filter((item) => !featuredOrder.includes(item.id)),
]

const filterDefs: { id: FilterId; label: string; match: (template: TemplateMeta) => boolean }[] = [
  { id: 'all', label: 'Todos', match: () => true },
  { id: 'ats', label: 'ATS', match: (template) => template.atsSafe },
  { id: 'visual', label: 'Con color', match: (template) => visualAccentIds.has(template.id) },
  { id: 'two-column', label: '2 columnas', match: (template) => templateHasRail(template.id) },
]

const modalFontSizes: FontSize[] = [10, 11, 12]

type ModalOverrides = {
  templateId: TemplateId
  fontId: FontId
  fontSize: FontSize
  marginId: MarginId
  pageSize: PageSize
  skillsFormat: 'list' | 'comma'
}

function defaultsFor(templateId: TemplateId): ModalOverrides {
  return {
    templateId,
    fontId: defaultFont(templateId),
    fontSize: defaultFontSize(templateId),
    marginId: 'normal',
    pageSize: 'a4',
    skillsFormat: defaultSkillsFormat(templateId),
  }
}

function FittedSheet({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = viewport.current
    const paper = sheet.current
    if (!frame || !paper) return
    const fit = () => {
      const { clientWidth: width, clientHeight: height } = frame
      if (!width || !height) return
      const scale = Math.min(1, width / paper.offsetWidth, height / paper.offsetHeight)
      paper.style.zoom = String(scale)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(frame)
    observer.observe(paper)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="tpl-large-paper" ref={viewport} aria-hidden="true">
      <div className="tpl-large-sheet" ref={sheet} style={{ width: pageSpec('a4').width }}>
        {children}
      </div>
    </div>
  )
}

export function TemplateMarketplace({ canOpenWorkspace }: { canOpenWorkspace: boolean }) {
  const [filter, setFilter] = useState<FilterId>('all')
  const [selectedId, setSelectedId] = useState<TemplateId>('classic')
  const [profileIndex, setProfileIndex] = useState(0)
  const [active, setActive] = useState<ModalOverrides | null>(null)
  const [copiedId, setCopiedId] = useState<TemplateId | null>(null)

  const profile = marketplaceExamples[profileIndex] ?? marketplaceExamples[0]
  const cv = useMemo(() => generateExampleCv(profile), [profile])
  const blocks = cv.snapshot.blocks ?? []

  const visibleTemplates = useMemo(() => {
    const matcher = filterDefs.find((item) => item.id === filter)?.match ?? (() => true)
    return orderedTemplates.filter(matcher)
  }, [filter])

  const previewTemplate = templates.find((item) => item.id === selectedId) ?? visibleTemplates[0] ?? orderedTemplates[0]

  const activeMeta = active ? templates.find((item) => item.id === active.templateId) ?? templates[0] : null
  const activeList = orderedTemplates
  const activeIndex = activeMeta ? activeList.findIndex((item) => item.id === activeMeta.id) : -1

  function openTemplate(id: TemplateId) {
    setCopiedId(null)
    setActive(defaultsFor(id))
  }

  function stepTemplate(delta: -1 | 1) {
    if (activeIndex < 0 || activeList.length === 0) return
    const next = activeList[(activeIndex + delta + activeList.length) % activeList.length]
    openTemplate(next.id)
  }

  async function copyPrompt(template: TemplateMeta) {
    const text = `Armame mi CV para esta vacante en Retro Summer Memo usando el template "${template.id}" (${template.name}).`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(template.id)
    } catch {
      setCopiedId(null)
    }
  }

  const workspaceHref = canOpenWorkspace ? readerLink({ view: 'career' }) : loginLink()

  return (
    <section
      id="templates"
      className="landing-section landing-site-showcase tpl-split-showcase"
      aria-labelledby="templates-title"
      tabIndex={-1}
    >
      {/* Izquierda: opciones de templates */}
      <div className="landing-site-copy tpl-options-col">
        <span className="landing-kicker">Motor de CVs · {templates.length} estilos</span>
        <h2 id="templates-title">
          Elegí el estilo. <em>El motor lo arma en A4.</em>
        </h2>
        <p>
          Desde formatos clásicos ATS de una columna hasta diseños editoriales con barra lateral o papel crema.
          Tocá cualquiera para previsualizarlo en grande.
        </p>

        <div className="tpl-filters" role="group" aria-label="Filtrar templates">
          {filterDefs.map((item) => (
            <button
              key={item.id}
              type="button"
              className={filter === item.id ? 'tpl-pill is-active' : 'tpl-pill'}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="tpl-selector-list" role="listbox" aria-label="Elegir template de CV">
          {visibleTemplates.map((template) => {
            const isSelected = previewTemplate.id === template.id
            return (
              <button
                key={template.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={isSelected ? 'tpl-selector-item is-selected' : 'tpl-selector-item'}
                onClick={() => setSelectedId(template.id)}
              >
                <span className="tpl-swatch" style={{ background: template.accent }} aria-hidden="true" />
                <span className="tpl-selector-name">{template.name}</span>
                <span className="tpl-word-tag">
                  {templateHasRail(template.id) ? '2 col' : template.atsSafe ? 'ATS' : 'Editorial'}
                </span>
              </button>
            )
          })}
        </div>

        <div className="landing-site-cta-row">
          <a href={workspaceHref} className="landing-button is-primary">
            {canOpenWorkspace ? 'Usar en mi espacio' : 'Probar gratis'}
          </a>
          <button type="button" className="landing-button" onClick={() => openTemplate(previewTemplate.id)}>
            Personalizar en grande ↗
          </button>
        </div>
      </div>

      {/* Derecha: imagen/preview grande del template elegido */}
      <div className="landing-site-stage tpl-stage-large">
        <div
          className="tpl-large-sheet-wrap"
          role="button"
          tabIndex={0}
          aria-label={`Ampliar template ${previewTemplate.name}`}
          onClick={() => openTemplate(previewTemplate.id)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              openTemplate(previewTemplate.id)
            }
          }}
        >
          <div className="tpl-large-bar">
            <span className="tpl-swatch" style={{ background: previewTemplate.accent }} aria-hidden="true" />
            <strong>{previewTemplate.name}</strong>
            <small>{previewTemplate.detail}</small>
          </div>
          <FittedSheet>
            <ResumePreview
              snapshot={cv.snapshot}
              sections={cv.sections}
              enabledSections={cv.enabledSections}
              blocks={blocks}
              templateId={previewTemplate.id}
              fontId={defaultFont(previewTemplate.id)}
              fontSize={defaultFontSize(previewTemplate.id)}
              lineHeight={1.15}
              marginId="normal"
              pageSize="a4"
              skillsFormat={defaultSkillsFormat(previewTemplate.id)}
            />
          </FittedSheet>
        </div>
      </div>

      {active && activeMeta ? (
        <ReaderDialog
          title={`${activeMeta.name} · Vista previa`}
          className="tpl-dialog"
          onClose={() => setActive(null)}
        >
          <div className="tpl-modal-layout">
            <div className="tpl-modal-stage">
              <div className="tpl-modal-nav">
                <button type="button" className="tpl-nav-btn" onClick={() => stepTemplate(-1)}>
                  ← Anterior
                </button>
                <span className="tpl-modal-counter">
                  {activeIndex + 1} / {activeList.length} · {activeMeta.name}
                </span>
                <button type="button" className="tpl-nav-btn" onClick={() => stepTemplate(1)}>
                  Siguiente →
                </button>
              </div>
              <div className="tpl-modal-paper">
                <ResumePreview
                  snapshot={cv.snapshot}
                  sections={cv.sections}
                  enabledSections={cv.enabledSections}
                  blocks={blocks}
                  templateId={active.templateId}
                  fontId={active.fontId}
                  fontSize={active.fontSize}
                  lineHeight={1.15}
                  marginId={active.marginId}
                  pageSize={active.pageSize}
                  skillsFormat={active.skillsFormat}
                />
              </div>
            </div>

            <aside className="tpl-modal-panel" aria-label="Opciones del template">
              <div className="tpl-modal-meta">
                <div className="tpl-card-head">
                  <span className="tpl-swatch" style={{ background: activeMeta.accent }} aria-hidden="true" />
                  <strong>{activeMeta.name}</strong>
                  {activeMeta.atsSafe ? <span className="tpl-badge is-ats">ATS</span> : null}
                </div>
                <p>{activeMeta.detail}</p>
              </div>

              <div className="tpl-modal-controls">
                <div className="tpl-control">
                  <span className="tpl-control-label">Perfil de ejemplo</span>
                  <div className="tpl-choice-row">
                    {marketplaceExamples.map((example, index) => (
                      <button
                        key={example.id ?? example.name}
                        type="button"
                        aria-pressed={index === profileIndex}
                        onClick={() => setProfileIndex(index)}
                      >
                        {example.label ?? example.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tpl-control">
                  <span className="tpl-control-label">Tipografía</span>
                  <div className="tpl-choice-row">
                    {fonts.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        aria-pressed={active.fontId === font.id}
                        onClick={() => setActive((current) => (current ? { ...current, fontId: font.id } : current))}
                      >
                        {font.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tpl-control-grid">
                  <div className="tpl-control">
                    <span className="tpl-control-label">Tamaño</span>
                    <div className="tpl-choice-row">
                      {modalFontSizes.map((size) => (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={active.fontSize === size}
                          onClick={() => setActive((current) => (current ? { ...current, fontSize: size } : current))}
                        >
                          {size}pt
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tpl-control">
                    <span className="tpl-control-label">Hoja</span>
                    <div className="tpl-choice-row">
                      {pageSizes.map((paper) => (
                        <button
                          key={paper.id}
                          type="button"
                          aria-pressed={active.pageSize === paper.id}
                          onClick={() => setActive((current) => (current ? { ...current, pageSize: paper.id } : current))}
                        >
                          {paper.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="tpl-control">
                  <span className="tpl-control-label">Márgenes</span>
                  <div className="tpl-choice-row">
                    {margins.map((margin) => (
                      <button
                        key={margin.id}
                        type="button"
                        aria-pressed={active.marginId === margin.id}
                        onClick={() => setActive((current) => (current ? { ...current, marginId: margin.id } : current))}
                      >
                        {margin.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="tpl-control">
                  <span className="tpl-control-label">Habilidades</span>
                  <div className="tpl-choice-row">
                    <button
                      type="button"
                      aria-pressed={active.skillsFormat === 'list'}
                      onClick={() => setActive((current) => (current ? { ...current, skillsFormat: 'list' } : current))}
                    >
                      Bloques / lista
                    </button>
                    <button
                      type="button"
                      aria-pressed={active.skillsFormat === 'comma'}
                      onClick={() => setActive((current) => (current ? { ...current, skillsFormat: 'comma' } : current))}
                    >
                      En línea
                    </button>
                  </div>
                </div>
              </div>

              <div className="tpl-prompt-box">
                <span className="tpl-control-label">Pedíselo a tu asistente</span>
                <code>
                  Armame mi CV para esta vacante en Retro Summer Memo usando el template &quot;{activeMeta.id}&quot; (
                  {activeMeta.name}).
                </code>
                <button
                  type="button"
                  className="landing-button tpl-copy-btn"
                  onClick={() => void copyPrompt(activeMeta)}
                >
                  {copiedId === activeMeta.id ? 'Pedido copiado ✓' : 'Copiar pedido'}
                </button>
              </div>

              <div className="tpl-modal-cta">
                <a className="landing-button is-primary" href={workspaceHref}>
                  {canOpenWorkspace ? 'Abrir mi espacio' : 'Empezar con este template'}
                </a>
              </div>
            </aside>
          </div>
        </ReaderDialog>
      ) : null}
    </section>
  )
}
