<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{
  selector: string
  computedValues: Record<string, string>
  values: Map<string, { value: string; important: boolean }>
}>()
type Patch = Record<string, string>
const emit = defineEmits<{ apply: [changes: Patch]; preview: [changes?: Patch] }>()
const color = ref('#5746cd')
const warning = ref('')
const category = ref('Размер')
const categories = ['Размер', 'Текст', 'Позиция', 'Прочее']
const explanation = ref('')
const actions = computed<[string, string, Patch][]>(() => {
  const size = parseFloat(props.computedValues['font-size']) || 16
  const sticky = { position: 'sticky', 'z-index': '10' }
  if (category.value === 'Размер') return [
    ['Заполнить ширину', 'Растянуть блок до ширины родителя с учётом отступов и рамки.', { width: '100%', 'max-width': 'none', 'box-sizing': 'border-box' }],
    ['Снять лимит высоты', 'Убрать максимальную высоту. Фиксированная высота останется.', { 'max-height': 'none' }],
    ['Убрать отступы', 'Обнулить внешние и внутренние отступы со всех сторон.', { padding: '0', margin: '0' }],
    ['Скруглить углы', 'Задать радиус 12 пикселей всем углам.', { 'border-radius': '12px' }],
  ]
  if (category.value === 'Позиция') return [
    ['Прижать к верху', 'При прокрутке удерживать блок у верхнего края контейнера.', { ...sticky, top: '0', bottom: 'auto' }],
    ['Прижать к низу', 'При прокрутке удерживать блок у нижнего края контейнера.', { ...sticky, bottom: '0', top: 'auto' }],
    ['Закрепить шапку', 'Выберите заголовок таблицы. Он закрепится сверху и получит белый фон.', { ...sticky, top: '0', bottom: 'auto', 'background-color': '#ffffff' }],
  ]
  if (category.value === 'Текст') return [
    ['Шрифт +2 px', 'Увеличить размер шрифта относительно первого совпадения.', { 'font-size': size + 2 + 'px' }],
    ['Шрифт −2 px', 'Уменьшить размер шрифта относительно первого совпадения.', { 'font-size': Math.max(1, size - 2) + 'px' }],
    ['Переносить слова', 'Разрешить перенос длинных слов внутри блока.', { 'white-space': 'normal', 'overflow-wrap': 'anywhere' }],
    ['Показать весь текст', 'Снять ограничение строк и разрешить выход текста за границы.', { 'white-space': 'normal', overflow: 'visible', 'text-overflow': 'clip', '-webkit-line-clamp': 'unset' }],
    ['Применить цвет', 'Задать выбранный цвет текста. Дочерние элементы могут иметь свой цвет.', { color: color.value }],
  ]
  return [
    ['Прокрутка по X', 'Показывать горизонтальную прокрутку, когда содержимое шире блока.', { 'overflow-x': 'auto' }],
    ['Без анимаций', 'Отключить CSS-анимации и плавные переходы элемента.', { animation: 'none', transition: 'none' }],
    ['Сбросить правило', 'Удалить все свойства текущего правила. Действие можно отменить.', Object.fromEntries([...props.values.keys()].map(name => [name, '']))],
  ]
})

function preview(description: string, changes: Patch) {
  explanation.value = description
  warning.value = ''
  let parent = document.querySelector(props.selector)?.parentElement
  while (parent && (changes.position || changes.width)) {
    const style = getComputedStyle(parent)
    if (changes.position && /(auto|scroll|hidden|clip)/.test(style.overflow)) {
      warning.value = 'Прокрутка или обрезка родителя может ограничить закрепление.'
      break
    }
    if (changes.width && style.maxWidth !== 'none') {
      warning.value = 'Родитель ограничивает ширину до ' + style.maxWidth
      break
    }
    parent = parent.parentElement
  }
  emit('preview', changes)
}

function clear() {
  explanation.value = ''
  warning.value = ''
  emit('preview')
}
onBeforeUnmount(clear)
</script>

<template>
  <details>
    <summary>Быстрые действия</summary>
    <div class="row categories">
      <button v-for="name in categories" :key="name" :class="{ active: category === name }"
        @click="clear(); category = name">{{ name }}</button>
    </div>
    <label v-if="category === 'Текст'" class="row">Цвет текста <input v-model="color" type="color" /></label>
    <div class="action-grid">
      <button v-for="[title, description, changes] in actions" :key="title" :disabled="!Object.keys(changes).length"
        :aria-label="description" @mouseenter="preview(description, changes)" @mouseleave="clear"
        @focus="explanation = description" @blur="clear" @click="clear(); emit('apply', changes)">
        {{ title }}
      </button>
    </div>
    <p class="explanation">{{ explanation || 'Наведите для примерки. Нажмите, чтобы применить ко всем совпадениям селектора.' }}</p>
    <p v-if="warning">{{ warning }}</p>
  </details>
</template>
