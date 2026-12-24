import type { History, Sheet } from './site'

export interface Version {
  id: string
  name: string
  description: string
  css: string
  created: number
}

export interface Style {
  id: string
  name: string
  description: string
  kind: 'theme' | 'addon'
  group: string
  include: string[]
  exclude: string[]
  category: string
  tags: string[]
  favorite: boolean
  priority: number
  created: number
  updated: number
  revision: number
  history: History
  versions: Version[]
}

// Content scripts also run on HTTP pages without crypto.randomUUID.
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('')
}

export function createStyle(host: string, name = 'Основная тема'): Style {
  const now = Date.now()
  return {
    id: newId(),
    name,
    description: '',
    kind: 'theme',
    group: host,
    include: [host + '/*'],
    exclude: [],
    category: '',
    tags: [],
    favorite: false,
    priority: 0,
    created: now,
    updated: now,
    revision: 0,
    history: { past: [], present: { css: '', enabled: true }, future: [] },
    versions: [],
  }
}

export function migrate(host: string, history: History) {
  return { ...createStyle(host, host), id: 'legacy-' + host, history }
}

export function version(style: Style, name: string, description = ''): Version {
  return { id: newId(), name, description, css: style.history.present.css, created: Date.now() }
}

export function replaceCss(style: Style, css: string, reason: string): Style {
  if (css === style.history.present.css) return style
  return {
    ...style,
    versions: [version(style, reason), ...style.versions],
    history: advance(style.history, { ...style.history.present, css }),
  }
}

export function advance(history: History, present: Sheet, typing = false): History {
  return {
    past: typing ? history.past : [...history.past.slice(-19), history.present],
    present,
    future: [],
  }
}

function escape(text: string) {
  return text.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&')
}

export function compileScope(pattern: string): (url: URL) => boolean {
  if (pattern === '*') return () => true
  if (pattern.startsWith('re:')) {
    const regex = new RegExp(pattern.slice(3))
    return (url) => regex.test(url.href)
  }
  const match = pattern.match(/^(?:(https?):\/\/)?([^/]+)(\/.*)?$/i)
  if (!match || /\s/.test(pattern)) throw new Error('Проверьте адрес ' + pattern)
  const [, protocol, domain, path = '/*'] = match
  const wildcard = domain.startsWith('*.')
  const host = wildcard ? domain.slice(2) : domain
  if (host !== '*' && /[*?#@]/.test(host)) throw new Error('Некорректный домен ' + domain)
  const parsed = host === '*' ? null : new URL('http://' + host)
  const port = domain.match(/:(\d+)$/)?.[1]
  const pathPattern = new RegExp('^' + path.split('*').map(escape).join('.*') + '$')
  return (url) => {
    if (protocol && url.protocol !== protocol.toLowerCase() + ':') return false
    if (
      parsed &&
      url.hostname !== parsed.hostname &&
      !(wildcard && url.hostname.endsWith('.' + parsed.hostname))
    )
      return false
    if (port && port !== (url.port || (url.protocol === 'https:' ? '443' : '80'))) return false
    const target =
      url.pathname + (path.includes('?') ? url.search : '') + (path.includes('#') ? url.hash : '')
    if (pathPattern.test(target)) return true
    try {
      return pathPattern.test(decodeURI(target))
    } catch {
      return false
    }
  }
}

export function matches(style: Style, url: URL) {
  if (!['http:', 'https:'].includes(url.protocol)) return false
  const test = (pattern: string) => compileScope(pattern)(url)
  return style.include.some(test) && !style.exclude.some(test)
}

export function applicable(styles: Style[], url: URL) {
  return styles
    .filter((item) => matches(item, url))
    .sort((a, b) => a.priority - b.priority || a.created - b.created || a.id.localeCompare(b.id))
}

export function compose(styles: Style[], id?: string, override?: Sheet) {
  const sheets = styles.map((item) => {
    const sheet = item.id === id && override ? override : item.history.present
    return sheet.enabled ? sheet.css : ''
  })
  if (override?.enabled && !styles.some((item) => item.id === id)) sheets.push(override.css)
  return sheets.filter(Boolean).join('\n\n')
}

// Enabling a theme only affects the other themes in its explicit group.
export function updatesFor(items: Style[], next: Style) {
  const current = items.find((item) => item.id === next.id)
  if ((current?.revision ?? 0) !== next.revision) {
    throw new Error('Набор изменён в другой вкладке. Сохраните черновик и обновите страницу.')
  }
  const changes = [next]
  if (next.kind === 'theme' && next.history.present.enabled) {
    for (const item of items) {
      if (
        item.id === next.id ||
        item.kind !== 'theme' ||
        item.group !== next.group ||
        !item.history.present.enabled
      )
        continue
      changes.push({
        ...item,
        history: { ...item.history, present: { ...item.history.present, enabled: false } },
      })
    }
  }
  return changes.map((item) => ({ ...item, revision: item.revision + 1, updated: Date.now() }))
}
