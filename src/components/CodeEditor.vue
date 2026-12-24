<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Transaction } from '@codemirror/state'
import { EditorView, lineNumbers, highlightActiveLine, keymap } from '@codemirror/view'
import { css } from '@codemirror/lang-css'
import { autocompletion, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, indentWithTab } from '@codemirror/commands'
import { syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { search, searchKeymap, openSearchPanel } from '@codemirror/search'
import { colorAt, cssError, diagnostics, formatCss, ruleAt, snippets } from '../editorTools'
import { createOutlines } from '../highlight'
import { download, importCss } from '../files'

const props = defineProps<{ value: string; name?: string; page?: boolean; invalid?: boolean }>()
const emit = defineEmits<{ change: [value: string]; import: [value: string]; select: [value: string] }>()
const container = ref<HTMLDivElement>()
const picker = ref<HTMLInputElement>()
const incoming = ref<string>()
const notice = ref('')
const position = ref('1 : 1')
const color = ref<string>()
let editor: EditorView
let hover = 0
const outlines = props.page ? createOutlines() : undefined

function updateCursor(view: EditorView) {
  color.value = colorAt(view.state)?.rgb
  const pos = view.state.selection.main.head
  const line = view.state.doc.lineAt(pos)
  position.value = line.number + ' : ' + (pos - line.from + 1)
}

function leave() {
  clearTimeout(hover)
  outlines?.hide()
}

onMounted(() => {
  editor = new EditorView({
    parent: container.value!,
    root: container.value!.getRootNode() as ShadowRoot | Document,
    doc: props.value,
    extensions: [
      css(),
      lineNumbers(),
      highlightActiveLine(),
      EditorView.lineWrapping,
      syntaxHighlighting(defaultHighlightStyle),
      autocompletion(),
      snippets,
      diagnostics,
      search({ top: true }),
      keymap.of([...searchKeymap, ...completionKeymap, ...defaultKeymap, indentWithTab]),
      EditorView.domEventHandlers({
        mousemove(event, view) {
          if (!outlines) return
          clearTimeout(hover)
          hover = window.setTimeout(() => {
            const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
            const rule = pos == null ? undefined : ruleAt(view, pos)
            if (rule?.onSelector) outlines.show([rule.selector])
            else outlines.hide()
          }, 120)
        },
        mouseleave: leave,
      }),
      EditorView.updateListener.of((update) => {
        if (update.selectionSet || update.docChanged || update.viewportChanged) updateCursor(update.view)
        if (update.docChanged && !update.transactions.some((t) => t.annotation(Transaction.remote))) {
          notice.value = ''
          emit('change', update.state.doc.toString())
        }
      }),
    ],
  })
})

watch(
  () => props.value,
  (value) => {
    if (editor.state.doc.toString() === value) return
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
      annotations: Transaction.remote.of(true),
    })
  }
)
onUnmounted(() => {
  leave()
  editor.destroy()
})

async function format() {
  if (props.invalid) return
  const initial = props.value
  try {
    const formatted = await formatCss(initial)
    if (initial === props.value) emit('change', formatted)
  } catch (error) {
    notice.value = cssError(error)
  }
}

async function current(copy: boolean) {
  const rule = ruleAt(editor)
  if (!rule) {
    notice.value = 'Поставьте курсор внутри правила.'
    return
  }
  if (!copy) return emit('select', rule.selector)
  try {
    await navigator.clipboard.writeText(rule.text)
    notice.value = 'Правило скопировано'
  } catch {
    notice.value = 'Нет доступа к буферу обмена'
  }
}

function insertColor(event: Event) {
  const token = colorAt(editor.state)
  if (!token) return
  const insert = (event.target as HTMLInputElement).value + token.alpha
  editor.dispatch({ changes: { from: token.from, to: token.to, insert } })
  editor.focus()
}

async function readFile() {
  const file = picker.value?.files?.[0]
  if (!file) return
  picker.value!.value = ''
  try {
    const css = await file.text()
    importCss('', css, true)
    incoming.value = css
    notice.value = ''
  } catch (error) {
    notice.value = 'Файл не импортирован. ' + String(error)
  }
}
function accept(replace: boolean) {
  if (incoming.value === undefined) return
  try {
    emit('import', importCss(props.value, incoming.value, replace))
    incoming.value = undefined
  } catch (error) {
    notice.value = String(error)
  }
}
</script>

<template>
  <div class="workspace">
    <div class="editor-tools">
      <button @click="openSearchPanel(editor)">Поиск</button>
      <button :disabled="invalid" title="Отформатировать CSS" @click="format">Формат</button>
      <input v-if="color" type="color" :value="color" title="Заменить цвет под курсором" @change="insertColor" />
      <details>
        <summary>Ещё</summary>
        <div
          class="editor-menu"
          @click="($event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')"
        >
          <button v-if="page" :disabled="invalid" @click="current(false)">Выбрать на странице</button>
          <button :disabled="invalid" @click="current(true)">Скопировать правило</button>
          <button :disabled="invalid" @click="picker?.click()">Импорт CSS…</button>
          <button @click="download((name || 'styles') + '.css', value)">Скачать CSS</button>
        </div>
      </details>
      <small :title="invalid ? 'Исправьте CSS' : 'Строка : столбец'"
        >{{ invalid ? '!' : '' }} {{ position }}</small
      >
    </div>
    <input ref="picker" hidden type="file" accept=".css,text/css" @change="readFile" />
    <div v-if="incoming !== undefined" class="import-choice">
      <p>Импорт в «{{ name }}». Замена перезапишет текущий CSS.</p>
      <button @click="accept(false)">Добавить</button>
      <button @click="accept(true)">Заменить</button>
      <button @click="incoming = undefined">Отмена</button>
    </div>
    <p v-if="notice" role="status">{{ notice }}</p>
    <div ref="container" class="code"></div>
  </div>
</template>
