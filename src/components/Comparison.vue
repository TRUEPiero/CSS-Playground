<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { browser } from 'wxt/browser'
import { createOutlines } from '../highlight'
import { pageStyles } from '../site'
import type { rulesOf } from '../stylesheet'

const props = defineProps<{
  host: HTMLElement
  rules: ReturnType<typeof rulesOf>
  enabled: boolean
}>()
const before = ref(false)
const busy = ref(false)
const error = ref('')
const images = ref<string[]>([])
const dialog = ref<HTMLDialogElement>()
const divider = ref(50)
function move(event: PointerEvent) {
  const stage = event.currentTarget as HTMLElement
  if (!stage.hasPointerCapture(event.pointerId)) return
  const bounds = stage.getBoundingClientRect()
  divider.value = Math.max(0, Math.min(100, ((event.clientX - bounds.left) * 100) / bounds.width))
}

function drag(event: PointerEvent) {
  if (event.button !== 0) return
  const stage = event.currentTarget as HTMLElement
  stage.setPointerCapture(event.pointerId)
  move(event)
}
const outlines = createOutlines()
let disposed = false

const changes = computed(() =>
  props.rules
    .filter((item) => item.enabled)
    .map(({ rule }) => ({
      selector: rule.selector,
      values: rule.nodes.filter((node) => node.type === 'decl').map((node) => node.toString()),
    }))
)

function showOriginal() {
  if (!props.enabled || busy.value) return
  pageStyles.showOriginal?.(true)
  before.value = true
}

function restore() {
  if (before.value) pageStyles.showOriginal?.(false)
  before.value = false
}

function press(event: PointerEvent) {
  if (event.button !== 0) return
  const button = event.currentTarget as HTMLButtonElement
  button.setPointerCapture(event.pointerId)
  showOriginal()
}

function highlight() {
  outlines.show(changes.value.map((item) => item.selector))
}

async function screenshot() {
  // Let the browser repaint and keep successive captures below the tab API limit.
  await new Promise((resolve) => window.setTimeout(resolve, 600))
  if (disposed || document.hidden) throw new Error('Вкладка недоступна')
  const result = await browser.runtime.sendMessage({ type: 'capture-comparison' })
  if (!result?.image) throw new Error(result?.error || 'Браузер не разрешил снимок')
  return result.image as string
}

async function compare() {
  if (busy.value) return
  restore()
  outlines.hide()
  busy.value = true
  error.value = ''
  props.host.hidden = true
  try {
    pageStyles.showOriginal?.(true)
    const original = await screenshot()
    pageStyles.showOriginal?.(false)
    const edited = await screenshot()
    if (!disposed) images.value = [original, edited]
  } catch (reason) {
    error.value = String(reason)
  } finally {
    pageStyles.showOriginal?.(false)
    props.host.hidden = false
    busy.value = false
  }
  await nextTick()
  if (images.value.length) dialog.value?.showModal()
}

window.addEventListener('blur', restore)
onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('blur', restore)
  outlines.hide()
  restore()
  if (busy.value) pageStyles.showOriginal?.(false)
})
</script>

<template>
  <details class="comparison">
    <summary>До / После</summary>
    <div class="row">
      <button
        :disabled="!enabled"
        @pointerdown="press"
        @lostpointercapture="restore"
        @keydown.space.prevent="showOriginal"
        @keyup.space.prevent="restore"
        @blur="restore"
      >
        {{ before ? 'Исходный вид' : 'Удерживать «До»' }}
      </button>
      <button :disabled="!enabled || busy" @click="compare">Сравнить снимки</button>
    </div>
    <p>Удерживайте кнопку или пробел на ней. Снимки захватывают видимую часть вкладки без панели.</p>
    <p v-if="error" class="danger">{{ error }}</p>
    <button
      class="wide"
      @mouseenter="highlight"
      @mouseleave="outlines.hide"
      @focus="highlight"
      @blur="outlines.hide"
    >
      Подсветить совпадения · {{ changes.length }} правил
    </button>
    <div class="change-list">
      <div
        v-for="(item, i) in changes"
        :key="i"
        @mouseenter="outlines.show([item.selector])"
        @mouseleave="outlines.hide"
      >
        <strong>{{ item.selector }}</strong>
        <div v-for="(value, j) in item.values" :key="j">{{ value }}</div>
      </div>
    </div>
    <dialog ref="dialog" @close="images = []" @cancel="images = []">
      <div class="row">
        <strong>До / После</strong>
        <small>Перетащите границу на снимке</small>
        <button @click="dialog?.close()">Закрыть</button>
      </div>
      <div
        class="screens"
        role="slider"
        tabindex="0"
        aria-label="Граница сравнения"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(divider)"
        @pointerdown.prevent="drag"
        @pointermove="move"
        @keydown.left.prevent="divider = Math.max(0, divider - 2)"
        @keydown.right.prevent="divider = Math.min(100, divider + 2)"
        @keydown.home.prevent="divider = 0"
        @keydown.end.prevent="divider = 100"
      >
        <img
          v-for="(src, i) in images"
          :key="i"
          :src="src"
          :alt="i ? 'После' : 'До'"
          draggable="false"
          :style="i ? { clipPath: 'inset(0 0 0 ' + divider + '%)' } : {}"
        />
        <i :style="{ left: divider + '%' }"></i>
      </div>
      <div class="row">
        <a v-for="(src, i) in images" :key="i" :href="src" :download="i ? 'after.png' : 'before.png'">
          {{ i ? 'Сохранить после' : 'Сохранить до' }} · PNG
        </a>
      </div>
    </dialog>
  </details>
</template>
