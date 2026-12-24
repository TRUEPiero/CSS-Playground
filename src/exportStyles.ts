import type { Root, Rule } from 'postcss'
import { declarations, rulesOf } from './stylesheet'

export const formats = ['CSS', 'SCSS', 'Tailwind', 'React', 'Переменные'] as const
export type Format = (typeof formats)[number]

function reactName(prop: string) {
  if (prop.startsWith('--')) return prop
  return prop.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
}

const utilities: Record<string, string> = {
  'display:flex': 'flex',
  'display:grid': 'grid',
  'display:none': 'hidden',
  'display:block': 'block',
  'display:inline-flex': 'inline-flex',
  'flex-direction:column': 'flex-col',
  'flex-direction:row': 'flex-row',
  'justify-content:center': 'justify-center',
  'justify-content:space-between': 'justify-between',
  'align-items:center': 'items-center',
  'position:relative': 'relative',
  'position:absolute': 'absolute',
  'width:100%': 'w-full',
  'height:100%': 'h-full',
  'overflow:hidden': 'overflow-hidden',
  'text-align:center': 'text-center',
  'box-sizing:border-box': 'box-border',
}

function utility(prop: string, value: string, exact: boolean) {
  const known = utilities[prop + ':' + value]
  if (!exact && known) return known
  // Arbitrary properties keep exact values independent of the project's spacing scale.
  return '[' + prop + ':' + value.replaceAll('_', '\\_').replace(/\s/g, '_') + ']'
}

function scss(rule: Rule) {
  const bem = /^(\.[a-zA-Z][\w-]*?)(__[\w-]+|--[\w-]+|-[\w-]+)$/.exec(rule.selector)
  if (!bem) return rule.toString()
  const nested = rule.clone({ selector: '&' + bem[2] }).toString()
  return bem[1] + ' {\n  ' + nested.replaceAll('\n', '\n  ') + '\n}'
}

function wrap(text: string, media: string) {
  return media ? '@media ' + media + ' {\n  ' + text.replaceAll('\n', '\n  ') + '\n}' : text
}

export function exportStyles(root: Root, index: number, format: Format, prefix = '', exact = false) {
  const rules = rulesOf(root)
  const entry = rules[index]
  const notes: string[] = []
  if (!entry && format === 'CSS') return { text: root.toString(), notes, ext: 'css' }
  if (!entry && format === 'SCSS') {
    const copy = root.clone()
    for (const { rule } of rulesOf(copy)) {
      const converted = scss(rule)
      if (converted !== rule.toString()) rule.replaceWith(converted)
    }
    return { text: copy.toString(), notes, ext: 'scss' }
  }
  if (!entry) return { text: '', notes: ['Выберите правило с CSS-свойствами.'], ext: 'txt' }

  const { rule, media, enabled } = entry
  if (!enabled) notes.push('Правило отключено. Фрагмент экспортируется в активном виде.')
  if (format === 'CSS' || format === 'SCSS') {
    return {
      text: wrap(format === 'CSS' ? rule.toString() : scss(rule), media),
      notes,
      ext: format.toLowerCase(),
    }
  }

  const fields = [...declarations(rule)]
  if (fields.length !== rule.nodes.filter((node) => node.type === 'decl').length) {
    notes.push('Для повторяющихся свойств взято последнее приоритетное значение.')
  }
  if (rule.nodes.some((node) => node.type === 'rule' || node.type === 'atrule'))
    notes.push('Вложенные блоки не включены.')
  if (media || /:/.test(rule.selector))
    notes.push('Условия селектора и @media нужно перенести отдельно.')

  if (format === 'React') {
    if (fields.some(([, field]) => field.important))
      notes.push('React style не поддерживает !important.')
    const obj = Object.fromEntries(fields.map(([name, field]) => [reactName(name), field.value]))
    return { text: 'const style = ' + JSON.stringify(obj, null, 2) + ';', notes, ext: 'js' }
  }
  if (format === 'Tailwind') {
    if (fields.some(([, field]) => /["'\[\]]/.test(field.value)))
      notes.push('Проверьте экранирование кавычек и скобок в вашем шаблоне.')
    const text = fields
      .map(([name, field]) => {
        const token = utility(name, field.value, exact)
        return prefix + token + (field.important ? '!' : '')
      })
      .join(' ')
    return { text, notes, ext: 'txt' }
  }
  const slug =
    rule.selector
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'element'
  const lines = fields.map(([name, field]) => {
    const variable = name.startsWith('--') ? name : '--' + slug + '-' + name
    return '  ' + variable + ': ' + field.value + ';'
  })
  return { text: ':root {\n' + lines.join('\n') + '\n}', notes, ext: 'css' }
}
