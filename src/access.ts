import { browser } from 'wxt/browser'

export function originPatterns(host: string) {
  // Keep the schemes separate, as declared in optional_host_permissions.
  return [`http://${host}/*`, `https://${host}/*`]
}

export async function connectPage(tabId: number, host: string) {
  const matches = originPatterns(host)
  const id = 'playground-' + host
  const registered = await browser.scripting.getRegisteredContentScripts({ ids: [id] })
  if (!registered.length) {
    await browser.scripting.registerContentScripts([{
      id,
      matches,
      js: ['page.js'],
      runAt: 'document_start',
      persistAcrossSessions: true,
    }])
  }

  // Registration affects future navigations. Attach to the open document too.
  await browser.scripting.executeScript({ target: { tabId }, files: ['/page.js', '/panel.js'] })
}
