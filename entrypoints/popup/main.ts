import { browser } from 'wxt/browser'
import { connectPage, originPatterns } from '../../src/access'

const status = document.querySelector('p')!
const button = document.querySelector('button')!

function showError(error: unknown) {
  status.textContent = 'Не удалось открыть панель. ' + String(error)
}

async function start() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  const id = tab?.id
  if (id == null || !tab.url || !/^https?:/.test(tab.url)) {
    status.textContent = 'Откройте обычную страницу HTTP или HTTPS.'
    return
  }

  const host = new URL(tab.url).hostname
  const access = { origins: originPatterns(host) }
  async function openPanel() {
    await connectPage(id!, host)
    window.close()
  }

  if (await browser.permissions.contains(access)) return openPanel()
  status.textContent = `Для автоматического применения стилей нужен доступ к ${host} по HTTP и HTTPS.`
  button.hidden = false
  button.onclick = () => {
    browser.permissions.request(access).then(granted => {
      if (granted) return openPanel()
      status.textContent = 'Доступ к ' + host + ' не предоставлен.'
    }).catch(showError)
  }
}

start().catch(showError)
