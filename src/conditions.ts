export const states = [
  ':hover',
  ':active',
  ':focus',
  ':focus-visible',
  ':disabled',
  ':checked',
  '::before',
  '::after',
]

export function withState(selector: string, state: string) {
  if (!state) return selector
  return (selector.includes(',') ? ':is(' + selector + ')' : selector) + state
}

export function splitState(selector: string) {
  const state = states.find((s) => selector.endsWith(s)) ?? ''
  const base = selector.slice(0, selector.length - state.length)
  return base ? { base, state } : { base: selector, state: '' }
}

export function interval(min: number, max?: number) {
  if (!Number.isInteger(min) || min < 0 || (max != null && (!Number.isInteger(max) || max < min))) {
    throw new Error('Проверьте границы ширины')
  }
  return ['(min-width: ' + min + 'px)', max == null ? '' : '(max-width: ' + max + 'px)']
    .filter(Boolean)
    .join(' and ')
}

export const screens = [
  ['Телефон', interval(0, 479)],
  ['Планшет', interval(480, 767)],
  ['Ноутбук', interval(768, 1199)],
  ['Монитор', interval(1200, 1919)],
  ['Широкий', interval(1920)],
]
