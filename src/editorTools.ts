import { EditorView } from '@codemirror/view'
import { linter } from '@codemirror/lint'
import { snippetCompletion } from '@codemirror/autocomplete'
import { cssLanguage } from '@codemirror/lang-css'
import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { format } from 'prettier/standalone'
import postcss from 'prettier/plugins/postcss'
import { parseSheet } from './stylesheet'

// A hex ID selector, a comment and a color can contain the same characters.
export function colorAt(state: EditorState) {
  const { from, to } = state.selection.main
  for (const side of [-1, 1] as const) {
    const node = syntaxTree(state).resolveInner(from, side)
    if (node.name !== 'ColorLiteral' || node.to < to) continue
    const hex = state.sliceDoc(node.from + 1, node.to)
    if (!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(hex)) continue
    const full = hex.length < 5 ? hex.replace(/./g, '$&$&') : hex
    return { from: node.from, to: node.to, rgb: '#' + full.slice(0, 6), alpha: full.slice(6) }
  }
}

export function cssError(error: unknown) {
  const issue = error as { line?: number; column?: number; reason?: string }
  const reason = issue.reason || String(error)
  const location = issue.line ? 'Строка ' + issue.line + ', столбец ' + issue.column + '. ' : ''
  if (/^Unknown word #[a-f\d]+$/i.test(reason)) {
    return location + 'Цвет вне свойства. Удалите лишний ' + reason.slice(13) + ' или задайте его внутри правила.'
  }
  if (reason === 'Unclosed block') return location + 'Не хватает закрывающей скобки }.'
  return location + reason.split('\n')[0]
}

export function formatCss(css: string) {
  return format(css, { parser: 'css', plugins: [postcss], tabWidth: 2 })
}

export const diagnostics = linter(
  (view) => {
    try {
      parseSheet(view.state.doc.toString())
      return []
    } catch (error) {
      const issue = error as { line?: number; column?: number; reason?: string }
      const doc = view.state.doc
      const line = doc.line(Math.min(doc.lines, issue.line || 1))
      const from = Math.min(line.to, line.from + (issue.column || 1) - 1)
      return [
        {
          from,
          to: Math.min(doc.length, from + 1),
          severity: 'error',
          message: cssError(error),
        },
      ]
    }
  },
  { delay: 250 }
)

export const snippets = cssLanguage.data.of({
  autocomplete: [
    snippetCompletion('@media (max-width: #{768}px) {\n  #{selector} {\n    #{}\n  }\n}', {
      label: 'media',
      detail: 'Ширина экрана',
    }),
    snippetCompletion(':root {\n  --#{name}: #{value};\n}', { label: 'root', detail: 'Переменная' }),
    snippetCompletion('display: flex;\nalign-items: center;\njustify-content: center;', {
      label: 'center',
      detail: 'Центрирование',
    }),
  ],
})

export function ruleAt(view: EditorView, position = view.state.selection.main.head) {
  const css = view.state.doc.toString()
  try {
    let found: { selector: string; text: string; onSelector: boolean } | undefined
    parseSheet(css).walkRules((rule) => {
      const start = rule.source?.start?.offset
      const end = rule.source?.end?.offset
      if (start == null || end == null || position < start || position >= end) return
      found = {
        selector: rule.selector,
        text: rule.toString(),
        onSelector: position < start + rule.selector.length,
      }
    })
    return found
  } catch {
    return undefined
  }
}
