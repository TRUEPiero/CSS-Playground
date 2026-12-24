import css from './styles/highlight.css?inline'

// Render outside the target so we never overwrite its inline styles.
export function createHighlight() {
  const host = document.createElement('div')
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = css
  const box = document.createElement('div')
  const label = document.createElement('div')
  box.className = 'box'
  label.className = 'label'
  shadow.append(style, box, label)

  function show(element: Element) {
    const rect = element.getBoundingClientRect()
    const { left, top, width, height } = rect
    Object.assign(box.style, {
      left: left + 'px', top: top + 'px',
      width: width + 'px', height: height + 'px',
    })
    const classes = Array.from(element.classList, name => '.' + name).join('')
    label.textContent = `${element.localName}${classes}  ${Math.round(width)} × ${Math.round(height)}`
    label.style.left = Math.max(0, Math.min(left, innerWidth - 165)) + 'px'
    label.style.top = Math.max(0, top > 30 ? top - 28 : rect.bottom + 4) + 'px'
    if (!host.isConnected) document.documentElement.append(host)
  }

  return { show, hide: () => host.remove() }
}

// Keep all outlines in one shadow tree, outside the site's layout.
export function createOutlines() {
  const host = document.createElement('div')
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = css
  const layer = document.createElement('div')
  shadow.append(style, layer)
  let selectors: string[] = []
  let targets: Element[] = []
  let frame = 0

  function draw() {
    frame = 0
    const elements = new Set(targets)
    for (const selector of selectors) {
      try {
        document.querySelectorAll(selector).forEach(node => elements.add(node))
      } catch {
        // Some CSS selectors are unavailable to querySelectorAll.
      }
    }
    const boxes = document.createDocumentFragment()
    for (const element of elements) {
      if (element === host || element.localName === 'css-playground-panel') continue
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > innerHeight) continue
      const box = document.createElement('div')
      box.className = 'box'
      Object.assign(box.style, {
        left: rect.left + 'px', top: rect.top + 'px',
        width: rect.width + 'px', height: rect.height + 'px',
      })
      boxes.append(box)
    }
    layer.replaceChildren(boxes)
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function hide() {
    targets = []
    cancelAnimationFrame(frame)
    frame = 0
    host.remove()
    window.removeEventListener('scroll', schedule, true)
    window.removeEventListener('resize', schedule)
  }
  function show(next: string[]) {
    if (!next.length) return hide()
    selectors = next
    targets = []
    attach()
  }
  function showElements(next: Element[]) {
    if (!next.length) return hide()
    targets = next
    selectors = []
    attach()
  }
  function attach() {
    if (!host.isConnected) document.documentElement.append(host)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    schedule()
  }
  return { show, showElements, hide }
}
