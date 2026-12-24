<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { choices, groups } from '../properties'
import PropertyInput from './PropertyInput.vue'
import LengthInput from './LengthInput.vue'
import BoxModel from './BoxModel.vue'
import LayoutTools from './LayoutTools.vue'
import GradientEditor from './GradientEditor.vue'
import ShadowEditor from './ShadowEditor.vue'
import FilterEditor from './FilterEditor.vue'
import QuickActions from './QuickActions.vue'
import { readColor, withAlpha } from '../colors'
import { isLength } from '../properties'

const props = defineProps<{
  selector: string
  values: Map<string, { value: string; important: boolean }>
  computedValues: Record<string, string>
}>()
const emit = defineEmits<{
  change: [prop: string, value: string, important: boolean]
  preview: [prop: string, value?: string]
  apply: [changes: Record<string, string>, field?: string]
  previewChanges: [changes?: Record<string, string>]
}>()
const names = {
  Layout: 'Расположение', Size: 'Размеры', Position: 'Позиционирование',
  Flex: 'Flexbox', Grid: 'Grid', Alignment: 'Выравнивание и интервалы',
  Spacing: 'Отступы', Typography: 'Текст',
  Background: 'Фон', Border: 'Границы', Effects: 'Эффекты', Animation: 'Анимация',
}
const drafts = ref<Record<string, string>>({})
const linkBorders = ref(false)
watch(() => props.values, () => { drafts.value = {} })

function change(prop: string, value: string) {
  const clean = value.trim()
  if (clean && !CSS.supports(prop, clean)) {
    drafts.value[prop] = value
    return
  }
  delete drafts.value[prop]
  if (linkBorders.value && /^border-(top|right|bottom|left)-/.test(prop)) {
    const suffix = prop.split('-').pop()
    const linked = groups.Border.filter(name => /^border-(top|right|bottom|left)-/.test(name) && name.endsWith('-' + suffix))
    emit('apply', Object.fromEntries(linked.map(name => [name, clean])), 'linked-' + suffix)
    return
  }
  emit('change', prop, clean, props.values.get(prop)?.important ?? false)
}

function togglePriority(prop: string) {
  const current = props.values.get(prop)
  if (current) emit('change', prop, current.value, !current.important)
}

function color(prop: string) {
  return readColor(props.values.get(prop)?.value || props.computedValues[prop] || '#000000')
}

// CSS also accepts keywords and variables. The number input accepts neither.
const lineCount = computed(() => {
  const value = props.values.get('-webkit-line-clamp')?.value ?? ''
  return /^[1-9]\d{0,2}$/.test(value) ? value : ''
})

function limitLines(count: string) {
  if (count && !/^[1-9]\d{0,2}$/.test(count)) return
  emit('apply', {
    display: count ? '-webkit-box' : '',
    '-webkit-box-orient': count ? 'vertical' : '',
    '-webkit-line-clamp': count,
    overflow: count ? 'hidden' : '',
  })
}
</script>

<template>
  <button class="wide" @mouseenter="emit('previewChanges', { display: values.get('display')?.value === 'none' ? '' : 'none' })"
    @mouseleave="emit('previewChanges')" @click="change('display', values.get('display')?.value === 'none' ? '' : 'none')">
    {{ values.get('display')?.value === 'none' ? 'Сбросить скрытие' : 'Скрыть элемент' }}
  </button>
  <QuickActions :selector="selector" :computed-values="computedValues" :values="values"
    @apply="emit('apply', $event)" @preview="emit('previewChanges', $event)" />
  <details v-for="(fields, group) in groups" :key="group" :open="group === 'Layout'">
    <summary>{{ names[group] }}</summary>
    <div v-if="group === 'Background' && computedValues['background-image'] && computedValues['background-image'] !== 'none'">
      <p>Изображение или градиент может закрывать цвет фона.</p>
      <button class="wide" @mouseenter="emit('preview', 'background-image', 'none')"
        @mouseleave="emit('preview', 'background-image')" @click="change('background-image', 'none')">
        Убрать изображение и градиент
      </button>
    </div>
    <GradientEditor v-if="group === 'Background'" :value="values.get('background-image')?.value"
      @apply="change('background-image', $event)" @preview="emit('preview', 'background-image', $event)" />
    <template v-if="group === 'Effects'">
      <ShadowEditor :value="values.get('box-shadow')?.value"
        @apply="change('box-shadow', $event)" @preview="emit('preview', 'box-shadow', $event)" />
      <FilterEditor :value="values.get('filter')?.value" @apply="change('filter', $event)" />
    </template>
    <div v-if="group === 'Typography'" class="tools">
      <label>Строк текста
        <input type="number" min="1" max="999" placeholder="Все" :value="lineCount"
          @change="limitLines(($event.target as HTMLInputElement).value)" />
      </label>
    </div>
    <label v-for="name in group === 'Typography' ? ['color'] : group === 'Background' ? ['background-color'] : []"
      :key="name" class="row">
      Альфа {{ color(name).alpha }}%
      <input type="range" min="0" max="100" :value="color(name).alpha"
        @input="change(name, withAlpha(color(name).hex, ($event.target as HTMLInputElement).valueAsNumber))" />
    </label>
    <label v-if="group === 'Border'"><input v-model="linkBorders" type="checkbox" />Связать стороны и углы</label>
    <BoxModel v-if="group === 'Spacing'" :computed-values="computedValues" :values="values"
      @apply="(changes, field) => emit('apply', changes, field)" />
    <LayoutTools v-if="['Flex', 'Grid', 'Position', 'Alignment'].includes(group)" :group="group"
      :computed-values="computedValues" @apply="emit('apply', $event)" @preview="emit('previewChanges', $event)" />
    <p v-if="group === 'Size'">Потяните ↔ или выберите поле для стрелок и колеса. Shift ×10, Alt ×0,1.</p>
    <div v-for="prop in fields" :key="prop" class="field">
      <label :for="prop" :class="{ accent: values.has(prop) }">{{ prop }}</label>
      <input v-if="prop.endsWith('color')" type="color" :value="color(prop).hex"
        :aria-label="'Выбрать ' + prop" @input="change(prop, ($event.target as HTMLInputElement).value)" />
      <PropertyInput v-if="choices[prop]" :id="prop" :options="choices[prop]"
        :value="drafts[prop] ?? values.get(prop)?.value ?? ''"
        :placeholder="computedValues[prop]" :invalid="drafts[prop] !== undefined"
        @preview="emit('preview', prop, $event)" @change="change(prop, $event)" />
      <LengthInput v-else-if="isLength(prop)" :id="prop"
        :value="drafts[prop] ?? values.get(prop)?.value ?? ''"
        :placeholder="computedValues[prop]" :invalid="drafts[prop] !== undefined"
        @change="change(prop, $event)" />
      <input v-else :id="prop"
        :value="drafts[prop] ?? values.get(prop)?.value ?? ''"
        :placeholder="computedValues[prop] || '—'" :title="computedValues[prop]"
        :aria-invalid="drafts[prop] !== undefined"
        @input="change(prop, ($event.target as HTMLInputElement).value)" />
      <button title="!important" :disabled="!values.has(prop)"
        :class="{ active: values.get(prop)?.important }" @click="togglePriority(prop)">!</button>
      <button title="Сбросить свойство" :disabled="!values.has(prop) && drafts[prop] === undefined"
        @click="change(prop, '')">↺</button>
    </div>
  </details>
</template>
