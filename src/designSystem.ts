import type { Root } from 'postcss'
import { appendRule, setProperty } from './stylesheet'
import { uniqueSelector } from './selectors'

export const categories = ['Цвета', 'Текст', 'Радиусы', 'Отступы', 'Тени'] as const
export type Category = (typeof categories)[number]
export interface Usage {
  value: string
  elements: Map<Element, Record<string, string>>
}
export type Report = Map<Category, Map<string, Usage>>

export async function scanPage(signal: AbortSignal, progress: (count: number) => void) {
  const report: Report = new Map(categories.map((category) => [category, new Map()]))
  const elements = document.body.querySelectorAll('*')
  let count = 0

  function record(
    category: Category,
    value: string,
    element: Element,
    properties: Record<string, string>
  ) {
    if (!value || ['0px', 'normal', 'none', 'transparent', 'rgba(0, 0, 0, 0)'].includes(value)) return
    const group = report.get(category)!
    let use = group.get(value)
    if (!use) {
      use = { value, elements: new Map() }
      group.set(value, use)
    }
    use.elements.set(element, { ...use.elements.get(element), ...properties })
  }

  for (const [i, element] of [document.body, ...elements].entries()) {
    if (i % 200 === 0) {
      progress(count)
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (signal.aborted) return
    }
    if (!element.isConnected || !element.getClientRects().length) continue
    const style = getComputedStyle(element)
    if (style.visibility !== 'visible') continue
    count++
    const add = (category: Category, prop: string) => {
      const value = style.getPropertyValue(prop)
      record(category, value, element, { [prop]: value })
    }
    add('Цвета', 'background-color')
    if (
      Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.textContent?.trim()) ||
      element.matches('input, textarea, select')
    ) {
      add('Цвета', 'color')
      add('Тени', 'text-shadow')
      const font = [
        'font-family',
        'font-size',
        'font-weight',
        'line-height',
        'letter-spacing',
        'font-style',
      ]
      const values = font.map((prop) => style.getPropertyValue(prop))
      record(
        'Текст',
        values.join(' · '),
        element,
        Object.fromEntries(font.map((name, n) => [name, values[n]]))
      )
    }
    for (const side of ['top', 'bottom', 'left', 'right']) {
      if (parseFloat(style.getPropertyValue('border-' + side + '-width')))
        add('Цвета', 'border-' + side + '-color')
      add('Отступы', 'padding-' + side)
      add('Отступы', 'margin-' + side)
    }
    for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
      add('Радиусы', 'border-' + corner + '-radius')
    }
    add('Отступы', 'row-gap')
    add('Отступы', 'column-gap')
    add('Тени', 'box-shadow')
  }
  progress(count)
  return report
}

// Group identical changes to avoid adding one rule per side of every element.
export async function replacement(
  root: Root,
  usage: Usage,
  targets: Element[],
  value: string,
  signal: AbortSignal
) {
  const groups = new Map<string, string[]>()
  for (const [i, element] of targets.entries()) {
    if (i % 30 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    if (signal.aborted) return
    if (!element.isConnected) throw new Error('Страница изменилась. Обновите отчёт.')
    const properties = usage.elements.get(element)!
    const style = getComputedStyle(element)
    const names = Object.keys(properties)
    if (names.some((name) => style.getPropertyValue(name) !== properties[name])) {
      throw new Error('Значения изменились. Обновите отчёт.')
    }
    const key = names.join(',')
    const selectors = groups.get(key) ?? []
    selectors.push(uniqueSelector(element))
    groups.set(key, selectors)
  }
  const copy = root.clone()
  for (const [names, selectors] of groups) {
    const rule = appendRule(copy, selectors.join(',\n'), '')
    for (const name of names.split(',')) {
      if (!CSS.supports(name, value) || /[{};]/.test(value))
        throw new Error('Значение не подходит для ' + name)
      setProperty(rule, name, value, true)
    }
  }
  return copy.toString()
}
