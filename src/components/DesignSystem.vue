<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { Root } from 'postcss'
import {
  scanPage,
  replacement,
  categories,
  type Report,
  type Usage,
  type Category,
} from '../designSystem'
import { createOutlines } from '../highlight'
import { readColor } from '../colors'
import { download } from '../files'

const props = defineProps<{ root: Root; visible: boolean }>()
const emit = defineEmits<{ apply: [css: string] }>()
const report = shallowRef<Report>()
const category = ref<Category>('Цвета')
const query = ref('')
const selected = shallowRef<Usage>()
const targets = shallowRef<Element[]>([])
const value = ref('')
const count = ref(0)
const limit = ref(40)
const busy = ref(false)
const message = ref('')
const outlines = createOutlines()
let task = new AbortController()

const rows = computed(() =>
  [...(report.value?.get(category.value)?.values() ?? [])]
    .filter((item) => item.value.toLowerCase().includes(query.value.toLowerCase()))
    .sort((a, b) => b.elements.size - a.elements.size)
)

function back() {
  outlines.hide()
  selected.value = undefined
  targets.value = []
  message.value = ''
}

async function scan() {
  back()
  busy.value = true
  task = new AbortController()
  try {
    report.value = await scanPage(task.signal, (n) => {
      count.value = n
    })
  } catch (reason) {
    message.value = String(reason)
  } finally {
    busy.value = false
  }
}

function inspect(item: Usage) {
  selected.value = item
  targets.value = [...item.elements.keys()]
  value.value = item.value
  limit.value = 40
}

function toggle(element: Element) {
  targets.value = targets.value.includes(element)
    ? targets.value.filter((node) => node !== element)
    : [...targets.value, element]
}

async function apply() {
  if (!selected.value || !targets.value.length) return
  const root = props.root
  busy.value = true
  task = new AbortController()
  try {
    const css = await replacement(root, selected.value, targets.value, value.value.trim(), task.signal)
    if (!css) return
    if (props.root !== root) throw new Error('Набор изменился. Обновите отчёт.')
    emit('apply', css)
    back()
    report.value = undefined
    message.value = 'Правила добавлены. Отменить замену можно одним шагом.'
  } catch (reason) {
    message.value = String(reason)
  } finally {
    busy.value = false
  }
}

function exportReport() {
  if (!report.value) return
  const data = Object.fromEntries(
    [...report.value].map(([name, group]) => [
      name,
      [...group.values()].map((item) => ({ value: item.value, count: item.elements.size })),
    ])
  )
  download('design-system.json', JSON.stringify(data, null, 2), 'application/json')
}

watch([targets, () => props.visible], () => outlines.showElements(props.visible ? targets.value : []))
watch(category, () => {
  back()
  limit.value = 40
  query.value = ''
})
watch(query, () => {
  limit.value = 40
})
onBeforeUnmount(() => {
  task.abort()
  outlines.hide()
})
</script>

<template>
  <div class="studio">
    <h3>Дизайн-система</h3>
    <p v-if="!report">Соберите стили отображаемых элементов страницы. Анализ выполняется локально.</p>
    <div class="row">
      <button v-if="busy" @click="task.abort()">Остановить</button>
      <button v-else class="active" @click="scan">
        {{ report ? 'Обновить' : 'Анализировать страницу' }}
      </button>
      <button v-if="report" @click="exportReport">↓ JSON</button>
      <small v-if="count">{{ count }} элем.</small>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="report && !busy">
      <select v-model="category" aria-label="Категория стилей" class="wide">
        <option v-for="name in categories" :key="name" :value="name">
          {{ name }} · {{ report.get(name)?.size }}
        </option>
      </select>
      <template v-if="!selected">
        <input v-model="query" class="wide" placeholder="Поиск значения" />
        <p>Справа — число элементов. Выберите значение для подсветки.</p>
        <button
          v-for="item in rows.slice(0, limit)"
          :key="item.value"
          class="sample-row"
          @click="inspect(item)"
          @mouseenter="outlines.showElements([...item.elements.keys()])"
          @mouseleave="outlines.hide"
        >
          <i v-if="category === 'Цвета'" :style="{ backgroundColor: item.value }"></i>
          <i v-if="category === 'Радиусы'" :style="{ borderRadius: item.value }"></i>
          <span>{{ item.value }}</span><strong>{{ item.elements.size }}</strong>
        </button>
        <button v-if="rows.length > limit" @click="limit += 40">Ещё 40</button>
      </template>
      <template v-else>
        <button @click="back">← Все значения</button>
        <p>{{ selected.value }}</p>
        <div v-if="category !== 'Текст'">
          <div class="row">
            <input
              v-if="category === 'Цвета'"
              aria-label="Новый цвет"
              type="color"
              :value="readColor(value).hex"
              @input="value = ($event.target as HTMLInputElement).value"
            />
            <input v-model="value" class="wide" aria-label="Новое значение" />
          </div>
          <button
            :disabled="!targets.length || !value.trim() || value === selected.value"
            class="wide active"
            @click="apply"
          >
            Заменить у выбранных · {{ targets.length }}
          </button>
          <small>Будут добавлены правила с !important в текущий набор.</small>
        </div>
        <div class="row">
          <button @click="targets = [...selected.elements.keys()]">Выбрать все</button>
          <button @click="targets = []">Снять выбор</button>
        </div>
        <div
          v-for="([element, fields], i) in [...selected.elements].slice(0, limit)"
          :key="i"
          class="sample-row"
        >
          <input type="checkbox" :checked="targets.includes(element)" @change="toggle(element)" />
          <button
            @click="element.scrollIntoView({ block: 'center' })"
            @mouseenter="outlines.showElements([element])"
            @mouseleave="outlines.showElements(targets)"
          >
            {{ element.localName
            }}{{ element.id ? '#' + element.id : '.' + [...element.classList].join('.') }}
            <small>{{ Object.keys(fields).join(', ') }}</small>
          </button>
        </div>
        <button v-if="selected.elements.size > limit" @click="limit += 40">Ещё 40</button>
      </template>
    </template>
  </div>
</template>
