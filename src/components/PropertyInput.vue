<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{
  id: string
  value: string
  placeholder?: string
  invalid: boolean
  options: string[]
}>()
const emit = defineEmits<{ change: [value: string]; preview: [value?: string] }>()

function clearPreview() {
  emit('preview')
}

function close() {
  clearPreview()
  open.value = false
}

onBeforeUnmount(clearPreview)
const open = ref(false)
const field = ref<HTMLInputElement>()
const above = ref(false)
const query = ref('')
const active = ref(-1)
const matches = computed(() => props.options.filter(option =>
  option.toLowerCase().includes(query.value.trim().toLowerCase())
))
const visible = computed(() => open.value && matches.value.length > 0)

function positionList() {
  const section = field.value?.closest('section')
  if (!section || !field.value) return
  const bounds = section.getBoundingClientRect()
  const rect = field.value.getBoundingClientRect()
  const below = bounds.bottom - rect.bottom
  above.value = below < props.options.length * 28 + 6 && rect.top - bounds.top > below
}

function show() {
  positionList()
  query.value = ''
  active.value = props.options.indexOf(props.value)
  open.value = true
}

function input(event: Event) {
  clearPreview()
  positionList()
  query.value = (event.target as HTMLInputElement).value
  active.value = -1
  open.value = true
  emit('change', query.value)
}

function choose(value: string) {
  close()
  emit('change', value)
}

function navigate(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  } else if (event.key === 'Enter' && visible.value && active.value >= 0) {
    event.preventDefault()
    choose(matches.value[active.value])
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (!visible.value) show()
    const last = matches.value.length - 1
    if (event.key === 'ArrowDown') active.value = active.value === last ? 0 : active.value + 1
    else active.value = active.value <= 0 ? last : active.value - 1
  }
}
</script>

<template>
  <div class="combo">
    <input ref="field" :id="id" role="combobox" autocomplete="off" aria-autocomplete="list"
      :aria-expanded="visible" :aria-controls="id + '-options'" :aria-invalid="invalid"
      :aria-activedescendant="visible && active >= 0 ? id + '-option-' + active : undefined"
      :value="value" :placeholder="placeholder || '—'" :title="placeholder"
      @click="show" @input="input" @keydown="navigate" @blur="close" />
    <div v-show="visible" :id="id + '-options'" role="listbox" class="options" :class="{ above }">
      <div v-for="(option, index) in matches" :id="id + '-option-' + index" :key="option"
        role="option" :aria-selected="option === value" :class="{ active: index === active }"
        @mouseenter="emit('preview', option)" @mouseleave="clearPreview"
        @mousedown.prevent @click="choose(option)">{{ option }}</div>
    </div>
  </div>
</template>
