import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { browser } from 'wxt/browser'
import { pageStyles, type Sheet } from '../site'
import { advance, applicable, createStyle, newId, replaceCss, version, type Style } from '../library'
import { library, request, subscribe } from '../storage'

export function useHistory() {
  const active = shallowRef<Style>()
  const items = shallowRef<Style[]>([])
  const state = computed(() => active.value?.history)
  const status = ref('Загрузка…')
  const disconnected = ref(false)
  const unsaved = ref(false)
  const busy = ref(false)
  let lastField = ''
  let lastTime = 0
  let href = location.href
  let generation = 0
  let disposed = false

  function report(error: unknown) {
    disconnected.value = String(error).includes('context invalidated')
    status.value = disconnected.value ? 'Связь с расширением потеряна' : String(error)
  }

  async function refresh(preferred = active.value?.id) {
    if (busy.value || unsaved.value || disposed) return
    const token = ++generation
    try {
      const all = await library()
      const styles = applicable(all, new URL(location.href))
      if (token !== generation || busy.value || disposed) return
      if (!styles.length) {
        // Visiting an excluded route must never create a saved theme or disable another one.
        const item = createStyle(location.host, location.host)
        item.id = 'default-' + location.host
        if (all.some((style) => style.id === item.id || style.group === location.host)) {
          item.id = newId()
          item.group = item.id
          item.include = [location.host + location.pathname]
          item.name = location.pathname
        }
        styles.push(item)
      }
      items.value = styles
      const current =
        styles.find((item) => item.id === preferred) ??
        styles.find((item) => item.kind === 'theme' && item.history.present.enabled) ??
        styles.find((item) => item.history.present.enabled) ??
        styles[0]
      if (active.value?.id !== current.id || active.value.revision !== current.revision) {
        active.value = current
        pageStyles.selectStyle?.(current.id)
        lastField = ''
      }
      status.value = 'Сохранено'
      href = location.href
    } catch (error) {
      report(error)
    }
  }

  // Coalesce rapid input without letting an older response replace a newer draft.
  async function save(next: Style) {
    generation++
    active.value = next
    unsaved.value = true
    pageStyles.applySheet?.(next.history.present, next.id)
    if (busy.value) return
    busy.value = true
    status.value = 'Сохранение…'
    try {
      let revision = next.revision
      while (unsaved.value) {
        const snapshot: Style = active.value!
        const stored = await request('save', { ...snapshot, revision })
        revision = stored.revision
        if (active.value === snapshot) {
          active.value = stored
          unsaved.value = false
        }
      }
      status.value = 'Сохранено'
    } catch (error) {
      report(error)
    } finally {
      busy.value = false
    }
    if (!unsaved.value) void refresh(location.href === href ? active.value?.id : '')
  }

  async function choose(id: string) {
    const item = items.value.find((candidate) => candidate.id === id)
    if (!item || busy.value || unsaved.value) return
    lastField = ''
    pageStyles.selectStyle?.(id)
    active.value = item
    if (item.kind === 'theme' && !item.history.present.enabled) {
      edit({ ...item.history.present, enabled: true })
    }
  }

  function edit(sheet: Sheet, field = '') {
    const item = active.value
    if (!item) return
    const history = item.history
    if (sheet.css === history.present.css && sheet.enabled === history.present.enabled) return
    const now = Date.now()
    const typing = !!field && field === lastField && now - lastTime < 650
    lastTime = now
    lastField = field
    void save({ ...item, history: advance(history, sheet, typing) })
  }

  function undo() {
    const item = active.value
    if (!item?.history.past.length) return
    const { past, present, future } = item.history
    lastField = ''
    void save({
      ...item,
      history: { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] },
    })
  }

  function redo() {
    const item = active.value
    if (!item?.history.future.length) return
    const { past, present, future } = item.history
    lastField = ''
    void save({
      ...item,
      history: { past: [...past, present], present: future[0], future: future.slice(1) },
    })
  }

  function checkpoint(name: string, description = '') {
    const item = active.value
    if (item && name.trim())
      void save({ ...item, versions: [version(item, name.trim(), description), ...item.versions] })
  }

  function replace(css: string, reason: string) {
    lastField = ''
    if (active.value) void save(replaceCss(active.value, css, reason))
  }

  const unsubscribe = subscribe(() => {
    void refresh()
  })
  request('init')
    .then(() => refresh())
    .catch(report)
  const timer = window.setInterval(() => {
    try {
      if (!browser.runtime.id) disconnected.value = true
      else if (location.href !== href) void refresh('')
    } catch {
      disconnected.value = true
    }
  }, 400)
  onUnmounted(() => {
    disposed = true
    clearInterval(timer)
    if (!disconnected.value) unsubscribe()
  })

  return {
    active,
    items,
    state,
    status,
    disconnected,
    unsaved,
    busy,
    choose,
    edit,
    undo,
    redo,
    checkpoint,
    replace,
  }
}
