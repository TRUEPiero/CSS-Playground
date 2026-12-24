<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{ value?: string }>()
const emit = defineEmits<{ apply: [value: string] }>()
const defaults = { blur: 0, brightness: 100, contrast: 100, saturate: 100, grayscale: 0 }
const amounts = ref({ ...defaults })
const filters = computed(() => Object.entries(amounts.value)
  .map(([name, value]) => name + '(' + value + (name === 'blur' ? 'px)' : '%)')).join(' '))

watch(() => props.value, value => {
  const next = { ...defaults }
  for (const match of (value ?? '').matchAll(/(\w+)\((\d+)(px|%)\)/g)) {
    if (Object.hasOwn(defaults, match[1])) next[match[1] as keyof typeof defaults] = Number(match[2])
  }
  amounts.value = next
}, { immediate: true })
</script>

<template>
  <div class="tools">
    <label v-for="(value, key) in amounts" :key="key">
      {{ key }} {{ value }}{{ key === 'blur' ? 'px' : '%' }}
      <input v-model.number="amounts[key]" type="range" min="0"
        :max="key === 'blur' ? 40 : key === 'grayscale' ? 100 : 250" />
    </label>
    <button class="wide" @click="emit('apply', filters)">Заменить filter</button>
  </div>
</template>
