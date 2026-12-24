import postcss, { type AtRule, type Root, type Rule } from 'postcss'

const disabledCondition = 'not all /* css-playground-off */'

export function parseSheet(css: string): Root {
  const root = postcss.parse(css, { from: undefined })
  for (const node of root.nodes) {
    if (node.type === 'decl') throw new Error('Expected a CSS selector')
  }
  return root
}

// Keep disabled rules in the stylesheet so their order and comments survive
// edits in the code editor. PostCSS stores trailing comments as raw spacing.
function disabledRule(node: AtRule) {
  if (node.name !== 'media' || node.nodes?.length !== 1) return
  const condition = node.params + (node.raws.between ?? '')
  if (condition.trim() === disabledCondition && node.nodes[0].type === 'rule') {
    return node.nodes[0]
  }
}

export function rulesOf(root: Root) {
  const entries: { rule: Rule; enabled: boolean; media: string }[] = []
  function collect(container: Root | AtRule, media: string) {
    for (const node of container.nodes ?? []) {
      if (node.type === 'rule') entries.push({ rule: node, enabled: true, media })
      if (node.type !== 'atrule') continue
      const rule = disabledRule(node)
      if (rule) entries.push({ rule, enabled: false, media })
      else if (!media && node.name === 'media') collect(node, node.params)
    }
  }
  collect(root, '')
  return entries
}

export function appendRule(root: Root, selector: string, media: string) {
  const rule = postcss.rule({ selector })
  if (!media) root.append(rule)
  else {
    const wrapper = postcss.atRule({ name: 'media', params: media })
    wrapper.append(rule)
    root.append(wrapper)
  }
  return rule
}

export function toggleRule(rule: Rule, enabled: boolean) {
  if (enabled) {
    const wrapper = postcss.atRule({ name: 'media', params: disabledCondition })
    rule.replaceWith(wrapper)
    wrapper.append(rule)
  } else {
    const wrapper = rule.parent as AtRule
    wrapper.replaceWith(rule.clone())
  }
}

export function declarations(rule?: Rule) {
  const values = new Map<string, { value: string; important: boolean }>()
  for (const node of rule?.nodes ?? []) {
    if (node.type !== 'decl') continue
    const name = node.prop.startsWith('--') ? node.prop : node.prop.toLowerCase()
    const important = Boolean(node.important)
    if (important || !values.get(name)?.important) {
      values.set(name, { value: node.value, important })
    }
  }
  return values
}

export function setProperty(rule: Rule, prop: string, value: string, important: boolean) {
  // Keep fallback declarations and their order when editing the winning value.
  let winner
  for (const node of [...rule.nodes]) {
    if (node.type !== 'decl') continue
    const name = node.prop.startsWith('--') ? node.prop : node.prop.toLowerCase()
    if (name !== prop) continue
    if (!value) node.remove()
    else if (!winner?.important || node.important) winner = node
  }
  if (winner) {
    winner.value = value
    winner.important = important
    return
  }
  if (value) {
    const declaration = postcss.decl({ prop, value, important })
    declaration.raws.before = '\n  '
    rule.append(declaration)
  }
  rule.raws.semicolon = true
}
