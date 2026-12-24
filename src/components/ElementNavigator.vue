<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { createOutlines } from '../highlight'
import { selectorOptions, uniqueSelector, unstableClasses } from '../selectors'
import type { Inspection } from '../site'

const props = defineProps<{ selector: string; inspection?: Inspection }>()
const emit = defineEmits<{ select: [selector: string] }>()
const target = shallowRef<Element | null>(null)
const pinned = ref(false)
const outlines = createOutlines()
const search = ref('')
const mode = ref('CSS')
const notice = ref('')
const results = shallowRef<Element[]>([])
const options = computed(() => target.value ? selectorOptions(target.value) : [])
const warnings = computed(() => target.value ? unstableClasses(target.value) : [])
const path = computed(() => {
  const elements: Element[] = []
  for (let node = target.value; node; node = node.parentElement) elements.unshift(node)
  return elements
})

function restore() {
  if (pinned.value && props.selector) outlines.show([props.selector])
  else outlines.hide()
}

watch(() => [props.selector, props.inspection], () => {
  target.value = props.selector ? document.querySelector(props.selector) : null
}, { immediate: true })
watch([pinned, () => props.selector], restore)
onUnmounted(outlines.hide)

function choose(selector: string) {
  notice.value = ''
  results.value = []
  outlines.hide()
  emit('select', selector)
  if (pinned.value) outlines.show([selector])
}

function go(element?: Element | null) {
  if (!element?.isConnected) return
  element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  choose(uniqueSelector(element))
}

function find() {
  const text = search.value.trim()
  if (!text) return
  results.value = []
  if (mode.value === 'CSS') return choose(text)

  const matches = new Set<Element>()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const parent = node.parentElement
    if (!parent || parent.closest('script,style,noscript,template')) continue
    if (node.textContent?.toLowerCase().includes(text.toLowerCase())) matches.add(parent)
  }
  results.value = [...matches]
  notice.value = 'Найдено: ' + matches.size
}

async function copy() {
  try {
    await navigator.clipboard.writeText(props.selector)
    notice.value = 'Селектор скопирован'
  } catch {
    notice.value = 'Нет доступа к буферу. Скопируйте текст из поля селектора.'
  }
}
</script>

<template>
  <div class="navigator">
    <form class="row" @submit.prevent="find">
      <select v-model="mode" aria-label="Поиск по"><option>CSS</option><option>Текст</option></select>
      <input v-model="search" :placeholder="mode === 'CSS' ? 'Найти по селектору' : 'Текст страницы'" />
      <button>Найти</button>
    </form>
    <p v-if="notice">{{ notice }}</p>
    <div v-if="results.length" class="matches">
      <button v-for="(node, i) in results" :key="i" @click="go(node)">
        {{ node.localName }} · {{ node.textContent?.trim().slice(0, 60) }}
      </button>
    </div>
    <template v-if="selector">
      <div class="row controls">
        <button title="Родитель" :disabled="!target?.parentElement" @click="go(target?.parentElement)">↑</button>
        <button title="Первый дочерний" :disabled="!target?.firstElementChild" @click="go(target?.firstElementChild)">↓</button>
        <button title="Предыдущий" :disabled="!target?.previousElementSibling" @click="go(target?.previousElementSibling)">←</button>
        <button title="Следующий" :disabled="!target?.nextElementSibling" @click="go(target?.nextElementSibling)">→</button>
        <button :class="{ active: pinned }" :aria-pressed="pinned" @click="pinned = !pinned">Подсветка</button>
        <button @click="copy">Копировать</button>
      </div>
      <div class="crumbs">
        <button v-for="(node, i) in path" :key="i" @click="go(node)">
          {{ node.localName }}{{ node.id ? '#' + node.id : '' }}
        </button>
      </div>
      <details v-if="target" @mouseleave="restore">
        <summary>Похожие элементы и селекторы</summary>
        <p v-if="warnings.length">Возможно, классы меняются: {{ warnings.join(', ') }}</p>
        <div class="matches">
          <button v-for="item in options" :key="item.selector" :class="{ active: item.selector === selector }"
            @mouseenter="outlines.show([item.selector])" @mouseleave="restore" @click="choose(item.selector)">
            <span>{{ item.selector }}</span><strong>{{ item.count }}</strong>
          </button>
        </div>
      </details>
    </template>
  </div>
</template>
