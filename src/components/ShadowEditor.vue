<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { readColor, withAlpha } from '../colors'

const props = defineProps<{ value?: string }>()
const emit = defineEmits<{ apply: [value: string]; preview: [value?: string] }>()
const fields = { x: 'X', y: 'Y', blur: 'Размытие', spread: 'Размер', alpha: 'Альфа' }
function newShadow() {
  return { x: 0, y: 8, blur: 24, spread: 0, hex: '#000000', alpha: 18, inset: false }
}
const layers = ref([newShadow()])
const css = computed(() => layers.value.map(layer => {
  const lengths = [layer.x, layer.y, layer.blur, layer.spread].map(n => n + 'px')
  return (layer.inset ? 'inset ' : '') + lengths.join(' ') + ' ' + withAlpha(layer.hex, layer.alpha)
}).join(', '))

watch(() => props.value, value => {
  if (!value) return
  const parsed = []
  for (const part of value.split(', ')) {
    const match = part.match(/^(inset )?(-?\d+)px (-?\d+)px (\d+)px (-?\d+)px (#[\da-f]{8})$/i)
    if (!match) return
    parsed.push({
      inset: !!match[1], x: Number(match[2]), y: Number(match[3]),
      blur: Number(match[4]), spread: Number(match[5]), ...readColor(match[6]),
    })
  }
  layers.value = parsed
}, { immediate: true })
</script>

<template>
  <div class="tools">
    <strong>Тени блока</strong>
    <div class="shadow-stage"><div class="shadow-sample" :style="{ boxShadow: css }"></div></div>
    <div v-for="(layer, i) in layers" :key="i">
      <div class="row">
        <input v-model="layer.hex" type="color" aria-label="Цвет тени" />
        <label><input v-model="layer.inset" type="checkbox" />Внутренняя</label>
        <button v-if="layers.length > 1" @click="layers.splice(i, 1)">Удалить</button>
      </div>
      <label v-for="(title, key) in fields" :key="key">
        {{ title }} {{ layer[key] }}{{ key === 'alpha' ? '%' : 'px' }}
        <input v-model.number="layer[key]" type="range" :min="key === 'blur' || key === 'alpha' ? 0 : -100" max="100" />
      </label>
    </div>
    <button @click="layers.push(newShadow())">+ Тень</button>
    <button class="wide" @mouseenter="emit('preview', css)" @mouseleave="emit('preview')"
      @click="emit('apply', css)">Применить тени</button>
  </div>
</template>
