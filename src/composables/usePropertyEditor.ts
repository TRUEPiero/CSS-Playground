import { computed, onBeforeUnmount, watch, type Ref } from 'vue'
import type { AtRule, Root } from 'postcss'
import { appendRule, declarations, rulesOf, setProperty } from '../stylesheet'
import { pageStyles } from '../site'

interface EditorContext {
  root: Readonly<Ref<Root>>
  index: Readonly<Ref<number>>
  selector: Readonly<Ref<string>>
  media: Ref<string>
  enabled: () => boolean
  commit: (css: string, field: string) => void
}

export function usePropertyEditor({ root, index, selector, media, enabled, commit }: EditorContext) {
  const values = computed(() => declarations(rulesOf(root.value)[index.value]?.rule))
  let previewing = false

  // Build the same CSS for hover and selection without modifying the saved tree.
  function cssWithChanges(changes: Record<string, string>, priority?: boolean) {
    const copy = root.value.clone()
    const entry = rulesOf(copy)[index.value]
    if (!entry && !Object.values(changes).some(Boolean)) return

    const rule = entry?.rule ?? appendRule(copy, selector.value, media.value)
    for (const [prop, value] of Object.entries(changes)) {
      const important = priority ?? values.value.get(prop)?.important ?? false
      setProperty(rule, prop, value, important)
    }
    if (!rule.nodes.length) {
      if (entry?.enabled === false) (rule.parent as AtRule).remove()
      else rule.remove()
    }
    return copy.toString()
  }

  function clearPreview() {
    if (!previewing) return
    previewing = false
    pageStyles.previewCss?.()
  }

  function previewProperty(prop: string, value?: string) {
    if (!value || !enabled()) return clearPreview()
    previewChanges({ [prop]: value })
  }

  function previewChanges(changes?: Record<string, string>) {
    if (!changes || !enabled()) return clearPreview()
    previewing = true
    pageStyles.previewCss?.(cssWithChanges(changes))
  }

  function applyChanges(changes: Record<string, string>, field = '') {
    clearPreview()
    const css = cssWithChanges(changes)
    if (css !== undefined) commit(css, field && selector.value + ':' + field)
  }

  function changeProperty(prop: string, value: string, important: boolean) {
    clearPreview()
    const css = cssWithChanges({ [prop]: value }, important)
    if (css !== undefined) commit(css, selector.value + ':' + prop + ':' + important)
  }

  watch([root, selector, media, index, enabled], clearPreview)
  onBeforeUnmount(clearPreview)

  return { values, changeProperty, previewProperty, applyChanges, previewChanges, isPreviewing: () => previewing }
}
