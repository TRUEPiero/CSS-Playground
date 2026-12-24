import { browser } from 'wxt/browser'
import type { Style } from './library'

export const prefix = 'library:'
export const keyFor = (id: string) => prefix + id

export async function library(): Promise<Style[]> {
  const data = await browser.storage.local.get(null)
  return Object.entries(data)
    .filter(([key]) => key.startsWith(prefix))
    .map(([, item]) => item as Style)
}

export async function request(action: 'init' | 'save' | 'delete' | 'dashboard', item?: Style) {
  const result = await browser.runtime.sendMessage({ type: 'library', action, item })
  if (!result || result.error) throw new Error(result?.error ?? 'Нет связи с библиотекой')
  return result.item as Style
}

export function subscribe(refresh: () => void) {
  function listen(changes: object, area: string) {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(prefix))) refresh()
  }
  browser.storage.onChanged.addListener(listen)
  return () => browser.storage.onChanged.removeListener(listen)
}
