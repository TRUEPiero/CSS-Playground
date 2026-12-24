import { createHighlight } from './highlight'
import { uniqueSelector } from './selectors'

export function startPicker(finish: (selector?: string) => void) {
  const highlight = createHighlight()
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  let target: Element | null = null

  function stop() {
    controller.abort()
    highlight.hide()
  }

  function hover(event: PointerEvent) {
    if (event.target instanceof Element) {
      target = event.target
      highlight.show(target)
    }
  }

  function click(event: MouseEvent) {
    event.preventDefault()
    event.stopImmediatePropagation()
    const element = event.target
    stop()
    finish(element instanceof Element && element.isConnected ? uniqueSelector(element) : undefined)
  }

  function keydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopImmediatePropagation()
    stop()
    finish()
  }

  window.addEventListener('pointermove', hover, options)
  window.addEventListener('click', click, options)
  window.addEventListener('keydown', keydown, options)
  window.addEventListener('scroll', () => {
    if (target) highlight.show(target)
  }, options)
  window.addEventListener('pagehide', stop, options)
  return stop
}
