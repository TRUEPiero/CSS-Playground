<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{ id: string; value: string; placeholder?: string; invalid?: boolean; prefix?: string }>()
const emit = defineEmits<{ change: [value: string] }>()
const units = ['px', '%', 'rem', 'em', 'vw', 'vh', 'vmin', 'vmax', 'ch', 'pt']
const numeric = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/i
const unit = ref('px')
const text = ref('')
const draft = ref<string>()
const base = computed(() => Number.parseFloat(text.value || props.placeholder || '0') || 0)

watch(() => props.value, value => {
  const match = numeric.exec(value)
  if (match && units.includes(match[2])) {
    text.value = match[1]
    unit.value = match[2]
  } else text.value = value
}, { immediate: true })

function type(value: string) {
  draft.value = value
  const match = numeric.exec(value)
  emit('change', match && !match[2] ? value + unit.value : value)
}

function write(number: number) {
  const allowNegative = /^(margin|top|left|right|bottom|letter-spacing)/.test(props.id)
  const next = allowNegative ? number : Math.max(0, number)
  draft.value = undefined
  emit('change', Number(next.toFixed(3)) + unit.value)
}

function step(direction: number, event: KeyboardEvent | WheelEvent) {
  if (text.value && !numeric.test(text.value)) return
  const increment = event.shiftKey ? 10 : event.altKey ? 0.1 : 1
  write(base.value + direction * increment)
}

function wheel(event: WheelEvent) {
  const input = event.currentTarget as HTMLInputElement
  if (!input.matches(':focus') || event.ctrlKey || !event.deltaY) return
  event.preventDefault()
  step(event.deltaY < 0 ? 1 : -1, event)
}

function drag(event: PointerEvent) {
  if (event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  const start = base.value
  handle.setPointerCapture(event.pointerId)
  handle.onpointermove = move => {
    const delta = Math.round((move.clientX - event.clientX) / 3)
    write(start + delta * (move.shiftKey ? 10 : 1))
  }
  handle.onlostpointercapture = () => { handle.onpointermove = null }
}
</script>

<template>
  <div class="length">
    <span class="grip" title="Потяните влево или вправо" @pointerdown.prevent="drag">↔</span>
    <input :id="(prefix ?? '') + id" :value="draft ?? text" :placeholder="placeholder || '—'" :aria-invalid="invalid"
      :title="id + ' · Shift ×10, Alt ×0.1'" @input="type(($event.target as HTMLInputElement).value)"
      @blur="draft = undefined" @keydown.up.prevent="step(1, $event)" @keydown.down.prevent="step(-1, $event)"
      @wheel="wheel" />
    <select v-model="unit" :aria-label="'Единица ' + id" @change="write(base)">
      <option v-for="name in units" :key="name">{{ name }}</option>
    </select>
  </div>
</template>
