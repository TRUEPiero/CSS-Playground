
// page.js and panel.js share the extension's isolated world in this tab.
export const pageStyles = globalThis as typeof globalThis & {
  previewCss?: (css?: string) => void
  applySheet?: (sheet: Sheet, id: string) => void
  selectStyle?: (id: string) => void
  showOriginal?: (active: boolean) => void
  styleProblem?: string
}

export interface Sheet {
  css: string
  enabled: boolean
}


export interface History {
  past: Sheet[]
  present: Sheet
  future: Sheet[]
}

export interface Inspection {
  count: number
  values: Record<string, string>
  size?: string
}


