<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { choices } from '../properties'

const props = defineProps<{ group: string; computedValues: Record<string, string> }>()
type Patch = Record<string, string>
const emit = defineEmits<{ apply: [changes: Patch]; preview: [changes?: Patch] }>()
const columns = ref(3)
const rows = ref(2)
const column = ref(1)
const row = ref(1)
const span = ref(1)
const directions = ['→', '←', '↓', '↑']
const anchors = ['↖', '↑', '↗', '←', '·', '→', '↙', '↓', '↘']
const alignments = ['start', 'center', 'end']
const controls = computed(() => {
  if (props.group === 'Flex') return ['flex-direction', 'flex-wrap']
  if (props.group === 'Grid') return ['grid-auto-flow']
  if (props.group === 'Position') return ['position']
  return ['justify-content', 'align-items', 'align-content']
})

function tracks(): Patch {
  return {
    display: 'grid',
    'grid-template-columns': 'repeat(' + columns.value + ', minmax(0, 1fr))',
    'grid-template-rows': 'repeat(' + rows.value + ', auto)',
  }
}

function placement(): Patch {
  return {
    'grid-column': column.value + ' / span ' + span.value,
    'grid-row': String(row.value),
  }
}

function anchor(index: number): Patch {
  const x = index % 3
  const y = Math.floor(index / 3)
  if (props.group === 'Alignment') {
    const vertical = props.computedValues.display?.includes('flex') &&
      props.computedValues['flex-direction']?.startsWith('column')
    return {
      'justify-content': alignments[vertical ? y : x],
      'align-items': alignments[vertical ? x : y],
    }
  }
  const position = props.computedValues.position
  return {
    position: position === 'fixed' ? 'fixed' : 'absolute',
    left: ['0', '50%', 'auto'][x], right: x === 2 ? '0' : 'auto',
    top: ['0', '50%', 'auto'][y], bottom: y === 2 ? '0' : 'auto',
    translate: (x === 1 ? '-50%' : '0') + ' ' + (y === 1 ? '-50%' : '0'),
  }
}

function apply(changes: Patch) {
  emit('preview')
  emit('apply', changes)
}
onBeforeUnmount(() => emit('preview'))
</script>

<template>
  <div class="tools" @mouseleave="emit('preview')">
    <button v-if="group === 'Flex'" class="wide" @mouseenter="emit('preview', { display: 'flex' })"
      @mouseleave="emit('preview')" @click="apply({ display: 'flex' })">Включить Flexbox</button>
    <template v-if="group === 'Grid'">
      <label>Колонки · {{ columns }} <input v-model.number="columns" type="range" min="1" max="12" /></label>
      <label>Строки · {{ rows }} <input v-model.number="rows" type="range" min="1" max="12" /></label>
      <div class="grid-map" :style="{ gridTemplateColumns: tracks()['grid-template-columns'] }">
        <i v-for="i in columns * rows" :key="i"></i>
      </div>
      <button class="wide" @mouseenter="emit('preview', tracks())" @mouseleave="emit('preview')"
        @click="apply(tracks())">Применить сетку {{ columns }} × {{ rows }}</button>
      <details>
        <summary>Положение дочернего элемента</summary>
        <p>Выберите сам элемент внутри сетки.</p>
        <label>Колонка {{ column }} <input v-model.number="column" type="range" min="1" max="12" /></label>
        <label>Строка {{ row }} <input v-model.number="row" type="range" min="1" max="12" /></label>
        <label>Ширина {{ span }} кол. <input v-model.number="span" type="range" min="1" max="12" /></label>
        <button class="wide" @mouseenter="emit('preview', placement())" @mouseleave="emit('preview')"
          @click="apply(placement())">Разместить элемент</button>
      </details>
    </template>
    <template v-if="group === 'Position' || group === 'Alignment'">
      <p>{{ group === 'Position' ? 'Привязка внутри контейнера · absolute или fixed' : 'Выравнивание содержимого' }}</p>
      <div class="anchors">
        <button v-for="(icon, i) in anchors" :key="i" @mouseenter="emit('preview', anchor(i))"
          @mouseleave="emit('preview')" @click="apply(anchor(i))">{{ icon }}</button>
      </div>
    </template>
    <div v-for="name in controls" :key="name">
      <small>{{ name }}</small>
      <div class="segments">
        <button v-for="(value, i) in choices[name]" :key="value" :title="value"
          :class="{ active: computedValues[name] === value }"
          @mouseenter="emit('preview', { [name]: value })" @mouseleave="emit('preview')"
          @click="apply({ [name]: value })">
          {{ name === 'flex-direction' ? directions[i] : value }}
        </button>
      </div>
    </div>
  </div>
</template>
