/** What the MCP hands each widget as structuredContent. Built in src/mcp/views.ts. */

export type CvViewItem = {
  title: string
  subtitle: string
  meta: string
  text?: string
  bullets: string[]
}

export type CvViewSection = {
  title: string
  items: CvViewItem[]
  /** Short items printed in one line (skills). */
  inline?: string[]
}

export type CvView = {
  kind: 'cv'
  cv_id: string
  title: string
  target: string
  version: { id: string; label: string; created_at: string } | null
  accent: string
  serif: boolean
  name: string
  headline: string
  contact: string[]
  summary: string
  sections: CvViewSection[]
  review: { pages: number; findings: string[] }
  open_url: string
  suggestions: { label: string; prompt: string }[]
}

export type MemoViewFact = {
  memo_id: string
  kind: string
  kind_label: string
  text: string
  filed: string[]
  source: string
  at: string
}

export type MemoView = {
  kind: 'memo'
  name: string
  stats: { facts: number; pending: number; sections: number; achievements: number; cvs: number }
  pending: MemoViewFact[]
  months: { label: string; facts: MemoViewFact[] }[]
  sections: { name: string; count: number }[]
  suggestions: { label: string; prompt: string }[]
  open_url: string
}
