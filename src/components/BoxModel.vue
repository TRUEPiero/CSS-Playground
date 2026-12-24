<script setup lang="ts">
import { computed, ref } from 'vue'
import { sides } from '../properties'
import LengthInput from './LengthInput.vue'

const props = defineProps<{
  values: Map<string, { value: string; important: boolean }>
  computedValues: Record<string, string>
}>()
const emit = defineEmits<{ apply: [changes: Record<string, string>, field: string] }>()
const link = ref('Одна')
const layer = ref('padding')
const side = ref('top')
const layers = ['margin', 'border', 'padding']
const current = computed(() => property(layer.value, side.value))
const invalid = ref(false)

function property(group: string, edge: string) {
  if (group === 'content') return edge
  return group === 'border' ? 'border-' + edge + '-width' : group + '-' + edge
}

function select(group: string, edge: string) {
  layer.value = group
  side.value = edge
  invalid.value = false
}

function update(value: string) {
  invalid.value = !!value && !CSS.supports(current.value, value)
  if (invalid.value) return
  let edges = [side.value]
  if (layer.value !== 'content') {
    if (link.value === 'Все') edges = sides
    if (link.value === 'По оси') edges = sides.filter((_, i) => i % 2 === sides.indexOf(side.value) % 2)
  }
  const changes = Object.fromEntries(edges.map(edge => [property(layer.value, edge), value]))
  emit('apply', changes, current.value)
}

function pixels(name: string) {
  return Number.parseFloat(props.computedValues[name]) || 0
}

function contentSize(dimension: string) {
  let size = pixels(dimension)
  if (props.computedValues['box-sizing'] === 'border-box') {
    for (const edge of dimension === 'width' ? ['left', 'right'] : ['top', 'bottom']) {
      size -= pixels(property('border', edge)) + pixels(property('padding', edge))
    }
  }
  return Math.max(0, Math.round(size))
}

function startDrag(event: PointerEvent, group: string, edge: string) {
  select(group, edge)
  const handle = event.currentTarget as HTMLElement
  const initial = pixels(current.value)
  handle.setPointerCapture(event.pointerId)
  handle.onpointermove = move => {
    const dx = move.clientX - event.clientX
    const dy = move.clientY - event.clientY
    const delta = { top: -dy, right: dx, bottom: dy, left: -dx }[edge] ?? 0
    const size = Math.round(initial + delta)
    update((group === 'margin' ? size : Math.max(0, size)) + 'px')
  }
  handle.onlostpointercapture = () => { handle.onpointermove = null }
}
</script>

<template>
  <div class="model">
    <div v-for="group in layers" :key="group" :class="['layer', group]">
      <small>{{ group }}</small>
      <button v-for="edge in sides" :key="edge" :class="[edge, { active: current === property(group, edge) }]"
        :title="property(group, edge)" @pointerdown="startDrag($event, group, edge)" @click="select(group, edge)">
        {{ Math.round(pixels(property(group, edge))) }}
      </button>
    </div>
    <div class="content">
      <button title="width" @click="select('content', 'width')">{{ contentSize('width') }}</button>×
      <button title="height" @click="select('content', 'height')">{{ contentSize('height') }}</button>
    </div>
  </div>
  <div class="row">
    <strong>{{ current }}</strong>
    <select v-if="layer !== 'content'" v-model="link" aria-label="Связать стороны">
      <option>Одна</option><option>По оси</option><option>Все</option>
    </select>
  </div>
  <div class="row">
    <LengthInput :key="current" :id="current" prefix="box-" :value="values.get(current)?.value ?? ''"
      :invalid="invalid" :placeholder="computedValues[current]" @change="update" />
    <button @click="update('')">Сбросить</button>
  </div>
</template>
