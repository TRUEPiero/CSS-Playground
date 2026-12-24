<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Root } from 'postcss'
import { appendRule, rulesOf, setProperty } from '../stylesheet'
import { download } from '../files'
import { readColor } from '../colors'

const props = defineProps<{ root: Root }>()
const emit = defineEmits<{ change: [css: string, field: string] }>()
const query = ref('')
const variables = ref<Record<string, string>>({})
const usage = ref<Record<string, string[]>>({})
const skipped = ref(0)
const message = ref('')
const overrides = computed(
  () =>
    rulesOf(props.root).findLast((item) => item.enabled && !item.media && item.rule.selector === ':root')
      ?.rule
)
const groups = computed(() => {
  const result: Record<string, string[]> = {}
  for (const [name, value] of Object.entries(variables.value)) {
    if (!name.toLowerCase().includes(query.value.toLowerCase())) continue
    const category = CSS.supports('color', value)
      ? 'Цвета'
      : /font|line-height/i.test(name)
        ? 'Текст'
        : /radius/i.test(name)
          ? 'Радиусы'
          : /gap|space|spacing|padding|margin/i.test(name)
            ? 'Отступы'
            : 'Другие'
    ;(result[category] ??= []).push(name)
  }
  return result
})

function scan() {
  const values: Record<string, string> = {}
  const references: Record<string, string[]> = {}
  const style = getComputedStyle(document.documentElement)
  for (const name of Array.from(style))
    if (name.startsWith('--')) values[name] = style.getPropertyValue(name).trim()
  skipped.value = 0
  function visit(rules: CSSRuleList) {
    for (const rule of Array.from(rules)) {
      if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules)
      if (!(rule instanceof CSSStyleRule)) continue
      for (const name of Array.from(rule.style)) {
        const value = rule.style.getPropertyValue(name)
        if (name.startsWith('--')) values[name] ??= value.trim()
        for (const match of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
          const selectors = (references[match[1]] ??= [])
          if (!selectors.includes(rule.selectorText)) selectors.push(rule.selectorText)
        }
      }
    }
  }
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
    try {
      visit(sheet.cssRules)
    } catch {
      skipped.value++
    }
  }
  variables.value = values
  usage.value = references
}
function update(name: string, value: string) {
  if (/[{};]/.test(value)) {
    message.value = 'Сложные значения редактируйте во вкладке CSS'
    return
  }
  const copy = props.root.clone()
  const rule = rulesOf(copy).findLast(
    (item) => item.enabled && !item.media && item.rule.selector === ':root'
  )?.rule
  if (!rule && !value) return
  setProperty(rule ?? appendRule(copy, ':root', ''), name, value, false)
  emit('change', copy.toString(), name)
  if (value) variables.value[name] = value
  else requestAnimationFrame(scan)
  message.value = ''
}
function exportTokens(type: 'css' | 'json') {
  if (type === 'json')
    return download('tokens.json', JSON.stringify(variables.value, null, 2), 'application/json')
  const body = Object.entries(variables.value)
    .map(([name, value]) => '  ' + name + ': ' + value + ';')
    .join('\n')
  download('tokens.css', ':root {\n' + body + '\n}')
}
</script>

<template>
  <details @toggle="($event.target as HTMLDetailsElement).open && scan()">
    <summary>Переменные сайта</summary>
    <p>Переопределения сохраняются в :root текущего набора. Локальные значения могут иметь приоритет.</p>
    <div class="row">
      <button @click="scan">Обновить</button>
      <button @click="exportTokens('css')">↓ CSS</button>
      <button @click="exportTokens('json')">↓ JSON</button>
    </div>
    <input v-model="query" class="wide" placeholder="Поиск по имени" />
    <p v-if="skipped">Недоступно таблиц стилей: {{ skipped }}</p>
    <p v-if="!Object.keys(groups).length">Переменных не найдено</p>
    <p v-if="message">{{ message }}</p>
    <details v-for="(names, category) in groups" :key="category">
      <summary>{{ category }} · {{ names.length }}</summary>
      <div v-for="name in names" :key="name" class="token">
        <small>{{ name }}</small>
        <div class="row">
          <input
            v-if="category === 'Цвета'"
            type="color"
            :value="readColor(variables[name]).hex"
            @input="update(name, ($event.target as HTMLInputElement).value)"
          />
          <input
            :value="variables[name]"
            @change="update(name, ($event.target as HTMLInputElement).value)"
          />
          <button
            :disabled="!overrides?.nodes.some((node) => node.type === 'decl' && node.prop === name)"
            @click="update(name, '')"
          >
            ↺
          </button>
        </div>
        <details v-if="usage[name]">
          <summary>Используется · {{ usage[name].length }}</summary>
          {{ usage[name].join(', ') }}
        </details>
      </div>
    </details>
  </details>
</template>
