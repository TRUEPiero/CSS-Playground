import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script'
import { pageStyles } from '../src/site'
import { applicable, compose, type Style } from '../src/library'
import { library, request, subscribe } from '../src/storage'

// This small script runs on granted sites even when the editor is closed.
export default defineUnlistedScript(() => {
  const context = globalThis as typeof globalThis & { playgroundActive?: boolean }
  if (context.playgroundActive) return
  context.playgroundActive = true

  let href = location.href
  let styles: Style[] = []
  let selected = ''
  let original = false
  // Reuse the stylesheet if the browser reloaded the extension in an open tab.
  const style =
    document.querySelector<HTMLStyleElement>('style[data-css-playground=""]') ??
    document.createElement('style')
  style.dataset.cssPlayground = ''

  let savedCss = ''
  let preview: string | undefined
  let revision = 0
  let fallback: CSSStyleSheet | undefined
  const observer = new MutationObserver(() => {
    if (!style.isConnected || !style.textContent) display()
  })

  function display() {
    if (original) return render('')
    if (preview === undefined) return render(savedCss)
    render(compose(styles, selected, { css: preview, enabled: true }))
  }

  pageStyles.showOriginal = (active) => {
    original = active
    display()
  }
  pageStyles.selectStyle = (id) => {
    selected = id
    preview = undefined
    display()
  }
  pageStyles.applySheet = (sheet, id) => {
    savedCss = compose(styles, id, sheet)
    display()
  }

  pageStyles.previewCss = (css) => {
    preview = css
    display()
  }

  function render(css: string) {
    pageStyles.styleProblem = ''
    observer.disconnect()
    if (!css) {
      style.remove()
      if (fallback) fallback.replaceSync('')
      return
    }
    try {
      if (!fallback) {
        const parent = document.head ?? document.documentElement
        if (!parent) return
        if (style.textContent !== css) style.textContent = css
        if (parent.lastElementChild !== style) parent.append(style)
        if (style.sheet) {
          style.sheet.disabled = false
          observer.observe(parent, { childList: true })
          observer.observe(style, { childList: true })
          return
        }
        // Some pages reject inline <style> nodes.
        style.remove()
        fallback = new CSSStyleSheet()
      }
      fallback.replaceSync(css)
      if (!document.adoptedStyleSheets.includes(fallback)) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, fallback]
      }
    } catch (error) {
      pageStyles.styleProblem = 'Не удалось применить CSS: ' + String(error)
    }
  }

  function refresh() {
    const start = ++revision
    library()
      .then((items) => {
        if (revision !== start) return
        styles = applicable(items, new URL(location.href))
        savedCss = compose(styles)
        display()
      })
      .catch((error) => {
        if (!String(error).includes('Extension context invalidated')) console.warn(error)
      })
  }

  subscribe(refresh)
  request('init')
    .then(refresh)
    .catch((error) => {
      pageStyles.styleProblem = String(error)
    })
  window.setInterval(() => {
    if (href === location.href) return
    href = location.href
    preview = undefined
    refresh()
  }, 250)
  document.addEventListener('DOMContentLoaded', refresh, { once: true })
  window.addEventListener('pageshow', refresh)
})
