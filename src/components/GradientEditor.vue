<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { readColor, withAlpha } from '../colors'

const props = defineProps<{ value?: string }>()
const emit = defineEmits<{ apply: [value: string]; preview: [value?: string] }>()
const radial = ref(false)
const angle = ref(135)
const stops = ref([
  { hex: '#5746cd', alpha: 100, offset: 0 },
  { hex: '#54dabb', alpha: 100, offset: 100 },
])

const gradient = computed(() => {
  const start = radial.value ? 'radial-gradient(circle' : 'linear-gradient(' + angle.value + 'deg'
  const sorted = [...stops.value].sort((a, b) => a.offset - b.offset)
  const colors = sorted.map(stop => withAlpha(stop.hex, stop.alpha) + ' ' + stop.offset + '%')
  return start + ', ' + colors.join(', ') + ')'
})

// Only load the format produced here. Custom CSS stays intact until Apply.
watch(() => props.value, value => {
  const match = value?.match(/^(linear|radial)-gradient\((circle|\d+deg), (.+)\)$/)
  if (!match) return
  const parsed = []
  for (const part of match[3].split(', ')) {
    const stop = part.match(/^(#[\da-f]{6}(?:[\da-f]{2})?) (\d+)%$/i)
    if (!stop) return
    parsed.push({ ...readColor(stop[1]), offset: Number(stop[2]) })
  }
  radial.value = match[1] === 'radial'
  if (!radial.value) angle.value = parseInt(match[2])
  stops.value = parsed
}, { immediate: true })
</script>

<template>
  <div class="tools">
    <label>Градиент
      <select v-model="radial"><option :value="false">Линейный</option><option :value="true">Радиальный</option></select>
    </label>
    <div class="sample" :style="{ backgroundImage: gradient }"></div>
    <label v-if="!radial">Угол {{ angle }}° <input v-model.number="angle" type="range" min="0" max="360" /></label>
    <div v-for="(stop, i) in stops" :key="i">
      <div class="stop">
        <input v-model="stop.hex" type="color" aria-label="Цвет точки" />
        <input v-model.number="stop.offset" type="range" aria-label="Положение" />
        <span>{{ stop.offset }}%</span>
        <button :disabled="stops.length <= 2" title="Удалить точку" @click="stops.splice(i, 1)">×</button>
      </div>
      <label>Альфа {{ stop.alpha }}% <input v-model.number="stop.alpha" type="range" /></label>
    </div>
    <button @click="stops.push({ hex: '#ffffff', offset: 50, alpha: 100 })">+ Точка</button>
    <button class="wide" @mouseenter="emit('preview', gradient)" @mouseleave="emit('preview')"
      @click="emit('apply', gradient)">Применить градиент</button>
  </div>
</template>
