import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

// Use a separate extension copy and a temporary browser profile.
// Pregrant only the loopback fixture. The shipping manifest stays untouched.
const folder = await mkdtemp(join(tmpdir(), 'css-playground-test-'))
const extension = join(folder, 'extension')
await cp('.output/chrome-mv3', extension, { recursive: true })
const manifestPath = join(extension, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
manifest.host_permissions = ['http://127.0.0.1/*']
await writeFile(manifestPath, JSON.stringify(manifest))

const server = createServer((_, response) => {
  response.setHeader('content-type', 'text/html')
  response.end(
    '<!doctype html><style>:root{--accent:#5533aa} .card{padding:10px}</style><div class="card">Example</div>'
  )
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + server.address().port + '/project/117'
let context
try {
  context = await chromium.launchPersistentContext(join(folder, 'profile'), {
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync(chromium.executablePath()) ? chromium.executablePath() : undefined),
    headless: true,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  })
  const worker =
    context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker', { timeout: 10000 }))
  const page = context.pages()[0]
  page.on('pageerror', (err) => console.error(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(0, 400))
  })
  await page.goto(url)
  const id = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true })
    await chrome.storage.local.set({
      'styles:127.0.0.1': {
        past: [],
        present: { css: '.card { color: red }', enabled: true },
        future: [],
      },
    })
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['/page.js', '/panel.js'] })
    return tab.id
  })
  async function panel(action, selector, text = '', value = '') {
    return worker.evaluate(
      async (args) => {
        const [injection] = await chrome.scripting.executeScript({
          target: { tabId: args.id },
          args: [args],
          func: ({ action, selector, text, value }) => {
            const host = document.querySelector('css-playground-panel')
            const root = host && chrome.dom.openOrClosedShadowRoot(host)
            if (!root) return null
            const element = [...root.querySelectorAll(selector)].find((el) =>
              el.textContent.includes(text)
            )
            if (!element) return null
            if (action === 'click') element.click()
            if (action === 'image') {
              const transfer = new DataTransfer()
              transfer.items.add(new File([new Uint8Array(value)], 'test.png', { type: 'image/png' }))
              element.files = transfer.files
              element.dispatchEvent(new Event('change', { bubbles: true }))
            }
            if (action === 'value') return element.value
            if (action === 'fill') {
              element.value = value
              element.dispatchEvent(new Event('input', { bubbles: true }))
              element.dispatchEvent(new Event('change', { bubbles: true }))
            }
            if (action === 'rect') return element.getBoundingClientRect().toJSON()
            if (action === 'position') return element.getAttribute('aria-valuenow')
            if (action === 'clip') return element.style.clipPath
            return element.textContent
          },
        })
        return injection.result
      },
      { id, action, selector, text, value }
    )
  }
  async function click(selector, text = '') {
    const found = await panel('click', selector, text)
    assert.notEqual(found, null, selector + ' ' + text)
  }

  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.card')).color === 'rgb(255, 0, 0)',
    null,
    { timeout: 8000 }
  )
  console.log('OK: migration, injection')
  await click('button', 'Выбрать элемент')
  await page.mouse.click(40, 20)
  await page.waitForTimeout(300)
  await click('button', 'Скрыть элемент')
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.card')).display === 'none')
  await click('button[title="Отменить"]')
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.card')).display !== 'none')
  console.log('OK: selection, visual edit, undo')
  await click('nav button', 'Инструменты')
  const png = await readFile(join(extension, 'css-playground/128.png'))
  await panel('image', '.studio input[type=file]', '', [...png])
  const overlay = page.locator('css-playground-reference')
  await overlay.waitFor({ timeout: 4000 })
  await click('.studio button', '50%')
  assert.equal(await overlay.evaluate(el => el.getBoundingClientRect().width), 64)
  await click('.studio button', 'По ширине')
  assert.equal(await overlay.evaluate(el => el.getBoundingClientRect().width), page.viewportSize().width)
  await click('.studio button', 'Убрать')
  await overlay.waitFor({ state: 'detached' })
  await click('.studio-tabs button', 'Система')
  await click('.studio button', 'Анализировать')
  await page.waitForTimeout(300)
  await click('button.sample-row', 'rgb(255, 0, 0)')
  await panel('fill', 'input[aria-label="Новое значение"]', '', '#00ff00')
  await click('.studio button', 'Заменить у выбранных')
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.card')).color === 'rgb(0, 255, 0)', null, {timeout: 4000})
  await click('button[title="Отменить"]')
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.card')).color === 'rgb(255, 0, 0)')
  await click('.studio-tabs button', 'Экспорт')
  await panel('fill', 'select[aria-label="Формат экспорта"]', '', 'React')
  assert.match(await panel('value', '.studio textarea'), /"color": "red"/)
  await click('nav button', 'Дизайн')
  console.log('OK: Pixel Perfect PNG, scaling, design analysis, bulk edit, undo, React export')
  await click('summary', 'Переменные сайта')
  await page.waitForTimeout(300)
  await panel('fill', '.token input:not([type=color])', '', '#00ff00')
  await page.waitForFunction(
    () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === '#00ff00',
    null,
    { timeout: 3000 }
  )
  await panel('fill', 'select[aria-label="Состояние"]', '', ':hover')
  await panel('fill', 'select[aria-label="Ширина"]', '', '(min-width: 0px) and (max-width: 479px)')
  await click('button', 'Скрыть элемент')
  await page.waitForTimeout(400)
  assert.match(
    await page.locator('style[data-css-playground]').textContent(),
    /@media[^{}]+479px[^{}]*\{\s*\.card:hover/
  )
  await click('summary', 'Версии')
  await panel('fill', '.versions input', '', 'Проверка')
  await click('.versions button', 'Сохранить версию')
  await page.waitForTimeout(350)
  assert.match(await panel('text', '.versions'), /Проверка/)
  console.log('OK: CSS variables, pseudo-state, media rule, version')
  await click('nav button', 'CSS')
  await page.waitForTimeout(350)
  assert.match(await panel('text', '.cm-content'), /card/)
  await click('button', 'Формат')
  await page.waitForTimeout(500)
  await click('summary', 'До / После')
  // Headless injection doesn't confer activeTab. Substitute only the capture API
  // with a local fixture image so the dialog and pointer handling run normally.
  const image = await page.screenshot({ type: 'png' })
  await worker.evaluate(
    (data) => {
      chrome.tabs.captureVisibleTab = async () => data
    },
    'data:image/png;base64,' + image.toString('base64')
  )
  await click('button', 'Сравнить снимки')
  await page.waitForTimeout(2300)
  const rect = await panel('rect', 'dialog[open] .screens')
  if (!rect) throw new Error('Comparison failed: ' + (await panel('text', '.comparison')))
  const y = rect.top + rect.height / 2
  await page.mouse.move(rect.left + rect.width * 0.5, y)
  await page.mouse.down()
  await page.mouse.move(rect.left + rect.width * 0.78, y, { steps: 8 })
  await page.mouse.up()
  assert.ok(Number(await panel('position', '.screens')) > 74)
  assert.match(await panel('clip', '.screens img + img'), /7[5-9]/)
  assert.equal(await panel('text', 'dialog input[type=range]'), null)
  assert.equal(await panel('text', 'dialog button', 'Рядом'), null)
  await click('dialog button', 'Закрыть')
  console.log('OK: editor, comparison dialog, drag divider (fixture image)')
  const opened = context.waitForEvent('page', { timeout: 6000 })
  await click('button', 'Библиотека')
  const dashboard = await opened
  dashboard.setDefaultTimeout(5000)
  await dashboard.getByRole('button', { name: 'Создать' }).click()
  await dashboard.getByLabel('Название').fill('Тёмная тема')
  await dashboard.getByLabel('Группа тем').fill('127.0.0.1')
  await dashboard.getByRole('button', { name: 'CSS', exact: true }).last().click()
  await dashboard.locator('.cm-content').fill('.card { color: blue }')
  await dashboard.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await dashboard.locator('.drawer').waitFor({ state: 'hidden' })
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.card')).color === 'rgb(0, 0, 255)',
    null,
    { timeout: 5000 }
  )
  const original = dashboard
    .locator('article')
    .filter({ has: dashboard.getByText('127.0.0.1', { exact: true }) })
  await original.getByText('Выключено').click()
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.card')).color === 'rgb(255, 0, 0)',
    null,
    { timeout: 5000 }
  )
  console.log('OK: create and switch theme')
  await original.locator('.title').click()
  await dashboard.getByText('Адреса', { exact: true }).click()
  await dashboard.locator('textarea').first().fill('127.0.0.1/project/*')
  await dashboard.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await dashboard.locator('.drawer').waitFor({ state: 'hidden' })
  await page.bringToFront()
  await page.evaluate(() => history.pushState({}, '', '/settings'))
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.card')).color !== 'rgb(255, 0, 0)'
  )
  await page.evaluate(() => history.back())
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.card')).color === 'rgb(255, 0, 0)'
  )
  console.log('OK: dashboard, URL scope and SPA')
} finally {
  await context?.close()
  server.close()
}
