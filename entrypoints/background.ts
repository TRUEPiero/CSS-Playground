import { defineBackground } from 'wxt/utils/define-background'
import { browser } from 'wxt/browser'
import { migrate, updatesFor, type Style } from '../src/library'
import { keyFor, library } from '../src/storage'
import type { History } from '../src/site'

async function handle(action: string, item?: Style, url?: string) {
  if (action === 'dashboard') {
    const host = url ? new URL(url).host : ''
    await browser.tabs.create({
      url: browser.runtime.getURL('/dashboard.html') + '?host=' + encodeURIComponent(host),
    })
    return
  }
  if (action === 'init') {
    const data = await browser.storage.local.get(null)
    if (data.migratedV1) return
    const batch: Record<string, unknown> = { migratedV1: true }
    for (const [key, value] of Object.entries(data)) {
      if (!key.startsWith('styles:')) continue
      const style = migrate(key.slice(7), value as History)
      batch[keyFor(style.id)] = style
    }
    await browser.storage.local.set(batch)
    return
  }
  if (!item) throw new Error('Не выбран набор')
  const items = await library()
  const changes = updatesFor(items, item)
  if (action === 'delete') {
    await browser.storage.local.remove(keyFor(item.id))
    return
  }
  await browser.storage.local.set(Object.fromEntries(changes.map((style) => [keyFor(style.id), style])))
  return changes[0]
}

export default defineBackground(() => {
  // Serialize read-modify-write operations across all tabs and the dashboard.
  let queue = Promise.resolve()
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === 'library') {
      queue = queue
        .then(() => handle(message.action, message.item, sender.tab?.url))
        .then((item) => reply({ item }))
        .catch((error) => reply({ error: String(error) }))
      return true
    }
    if (message?.type !== 'capture-comparison' || !sender.tab) return
    const { id, windowId } = sender.tab

    async function capture() {
      const [active] = await browser.tabs.query({ active: true, windowId })
      if (id == null || active?.id !== id) throw new Error('Вкладка больше не активна')
      const image = await browser.tabs.captureVisibleTab(windowId, { format: 'png' })
      const [current] = await browser.tabs.query({ active: true, windowId })
      if (current?.id !== id) throw new Error('Вкладка изменилась во время снимка')
      return image
    }

    capture()
      .then((image) => reply({ image }))
      .catch((error) => reply({ error: String(error) }))
    return true
  })
})
