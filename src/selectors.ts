function stableName(name: string) {
  return !/\d{5,}|[a-f0-9]{8,}|^(css-|sc-|is-|has-|active$|selected$|hover$)/i.test(name)
}

function candidates(element: Element) {
  const selectors: string[] = []
  if (element.id && stableName(element.id)) {
    selectors.push('#' + CSS.escape(element.id))
  }

  const attributes = element.getAttributeNames().filter(name => /^data-[\w-]+-id$/.test(name))
  for (const name of ['data-testid', 'data-test', 'data-id', 'name', ...attributes]) {
    const value = element.getAttribute(name)
    if (value) selectors.push(`[${name}="${CSS.escape(value)}"]`)
  }

  const classes = Array.from(element.classList).filter(stableName).slice(0, 3)
  for (const name of classes) selectors.push('.' + CSS.escape(name))
  selectors.push(CSS.escape(element.localName))
  return selectors
}

export function selectorOptions(element: Element) {
  const tag = CSS.escape(element.localName)
  const options = new Set([uniqueSelector(element), ...candidates(element)])
  const parent = element.parentElement
  if (parent) {
    const child = candidates(element).find(name => name.startsWith('.')) ?? tag
    for (const prefix of candidates(parent)) options.add(prefix + ' > ' + child)
    options.add(uniqueSelector(parent) + ' > ' + tag + ':nth-child(' +
      (Array.from(parent.children).indexOf(element) + 1) + ')')
  }
  return Array.from(options, selector => ({ selector, count: document.querySelectorAll(selector).length }))
}

export function unstableClasses(element: Element) {
  return Array.from(element.classList).filter(name => !stableName(name))
}

// Prefer a short unique selector. Add ancestors only when siblings or
// repeated components make the current path ambiguous.
export function uniqueSelector(target: Element): string {
  let suffix = ''
  let node: Element | null = target

  while (node) {
    const choices = candidates(node)
    for (const choice of choices) {
      const selector = choice + suffix
      if (document.querySelectorAll(selector).length === 1) return selector
    }

    const parent: Element | null = node.parentElement
    if (!parent) return ':root' + suffix

    const siblings = Array.from(parent.children)
    const uniqueAmongSiblings = choices.find(choice =>
      siblings.filter(sibling => sibling.matches(choice)).length === 1
    )
    const position = siblings.indexOf(node) + 1
    const part = uniqueAmongSiblings ?? `${CSS.escape(node.localName)}:nth-child(${position})`
    suffix = ' > ' + part + suffix
    node = parent
  }

  throw new Error('Element is no longer in the document')
}
