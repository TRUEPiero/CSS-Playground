<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { Rule } from 'postcss'
import { states, screens, interval } from '../conditions'
import { pageStyles } from '../site'

const props = defineProps<{ selector: string; rule?: Rule; css: string; enabled: boolean }>()
const state = defineModel<string>('state', { required: true })
const media = defineModel<string>('media', { required: true })
const min = ref(0)
const max = ref<number | string>('')
const message = ref('')
const custom = computed(() => media.value && !screens.some(([, query]) => query === media.value))
let showing = false

function setRange() {
  try {
    media.value = interval(min.value, max.value === '' ? undefined : Number(max.value))
    message.value = ''
  } catch (error) {
    message.value = String(error)
  }
}
function preview() {
  if (!props.rule || !props.enabled) return
  const selector = state.value.startsWith('::') ? props.rule.selector : props.selector
  const temporary = props.rule.clone({ selector })
  showing = true
  pageStyles.previewCss?.(props.css + '\n' + temporary.toString())
}
function clear() {
  if (showing) pageStyles.previewCss?.()
  showing = false
}
onBeforeUnmount(clear)
</script>

<template>
  <details class="conditions">
    <summary>
      {{ state || 'Обычное' }} ·
      {{ screens.find((item) => item[1] === media)?.[0] || media || 'Все экраны' }}
    </summary>
    <div class="row">
      <select v-model="state" aria-label="Состояние">
        <option value="">Обычное</option>
        <option v-for="name in states" :key="name">{{ name }}</option>
      </select>
      <select v-model="media" aria-label="Ширина">
        <option value="">Все экраны</option>
        <option v-for="[title, query] in screens" :key="query" :value="query">{{ title }}</option>
        <option v-if="custom" :value="media">Свой диапазон</option>
      </select>
    </div>
    <p v-if="media">{{ media }}</p>
    <details>
      <summary>Свой диапазон, px</summary>
      <div class="row">
        <input v-model.number="min" type="number" min="0" placeholder="От" aria-label="Минимум" />
        <input v-model.number="max" type="number" min="0" placeholder="До ∞" aria-label="Максимум" />
        <button @click="setRange">Задать</button>
      </div>
      <p>{{ message }}</p>
    </details>
    <p v-if="state.startsWith('::')">Для нового псевдоэлемента задайте content, например "".</p>
    <button
      v-if="state || media"
      :disabled="!rule || !enabled"
      class="wide"
      @mouseenter="preview"
      @mouseleave="clear"
      @focus="preview"
      @blur="clear"
    >
      Примерить правило на текущем экране
    </button>
  </details>
</template>
