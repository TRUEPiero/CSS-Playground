import { parseSheet } from './stylesheet'

export function download(name: string, text: string, type = 'text/css') {
  const link = document.createElement('a')
  link.download = name.replace(/[\\/:*?"<>|]/g, '-')
  const url = URL.createObjectURL(new Blob([text], { type }))
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function importCss(current: string, incoming: string, replace: boolean) {
  parseSheet(incoming)
  const next = replace || !current ? incoming : current + '\n\n' + incoming
  parseSheet(next)
  return next
}
