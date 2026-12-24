<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { AtRule } from 'postcss'
import CodeEditor from './CodeEditor.vue'
import Design from './Design.vue'
import PixelPerfect from './PixelPerfect.vue'
import DesignSystem from './DesignSystem.vue'
import ExtendedExport from './ExtendedExport.vue'
import ElementNavigator from './ElementNavigator.vue'
import Comparison from './Comparison.vue'
import Versions from './Versions.vue'
import Conditions from './Conditions.vue'
import Variables from './Variables.vue'
import { splitState, withState } from '../conditions'
import { request } from '../storage'
import Rules from './Rules.vue'
import { useHistory } from '../composables/useHistory'
import { usePropertyEditor } from '../composables/usePropertyEditor'
import { parseSheet, rulesOf, toggleRule } from '../stylesheet'
import { startPicker } from '../picker'
import { properties } from '../properties'
import { pageStyles, type Inspection } from '../site'
import { readColor, withAlpha } from '../colors'
import { cssError } from '../editorTools'

const props = defineProps<{ host: HTMLElement }>()
defineEmits<{ close: [] }>()
const hostname = location.host
const {
  active,
  items,
  state,
  status,
  disconnected,
  unsaved,
  busy,
  choose,
  edit,
  undo,
  redo,
  checkpoint,
  replace,
} = useHistory()
const styleProblem = ref('')
const colorStatus = ref('')

function downloadDraft() {
  const text = cssDraft.value ?? sheet.value?.css ?? ''
  const url = URL.createObjectURL(new Blob([text], { type: 'text/css' }))
  const link = document.createElement('a')
  link.href = url
  link.download = hostname + '-draft.css'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}
const sheet = computed(() => state.value?.present)
const root = computed(() => parseSheet(sheet.value?.css ?? ''))
const rules = computed(() => rulesOf(root.value))
const tabs = ['Дизайн', 'CSS', 'Правила', 'Инструменты'] as const
const tool = ref('Pixel Perfect')
const picking = ref(false)
const tab = ref<(typeof tabs)[number]>('Дизайн')
const selector = ref('')
const pseudo = ref('')
const media = ref('')
const target = computed(() => withState(selector.value, pseudo.value))
const selectedIndex = ref(-1)
const inspection = ref<Inspection>()
const cssDraft = ref<string>()
const error = ref('')
let stopPicking: (() => void) | undefined

// A selector may occur several times. Preserve the exact entry chosen in Rules.
const index = computed(() => {
  const preferred = selectedIndex.value
  const matches = (entry: (typeof rules.value)[number]) =>
    entry.media === media.value && entry.rule.selector === target.value
  if (rules.value[preferred] && matches(rules.value[preferred])) return preferred
  return rules.value.findIndex(matches)
})
const { values, changeProperty, previewProperty, applyChanges, previewChanges, isPreviewing } =
  usePropertyEditor({
    root,
    index,
    selector: target,
    media,
    commit,
    enabled: () => sheet.value?.enabled ?? false,
  })

function describeColors(style: CSSStyleDeclaration) {
  const result: string[] = []
  for (const prop of ['background-color', 'color']) {
    const requested = values.value.get(prop)?.value
    if (!requested) continue
    const actual = readColor(style.getPropertyValue(prop))
    const label = prop === 'color' ? 'Текст' : 'Фон'
    const hex = actual.alpha === 100 ? actual.hex : withAlpha(actual.hex, actual.alpha)
    const expected = readColor(requested)
    const differs =
      /^#[\da-f]{3,8}$/i.test(requested) &&
      (expected.hex !== actual.hex || expected.alpha !== actual.alpha)
    result.push(label + ' ' + hex + (differs ? ' (отличается от CSS)' : ''))
    if (prop === 'background-color' && style.backgroundImage !== 'none') {
      result.push('Поверх фона есть изображение или градиент')
    }
  }
  return result.join(' · ')
}

function inspect() {
  styleProblem.value = pageStyles.applySheet
    ? (pageStyles.styleProblem ?? '')
    : 'Обновите вкладку сайта для подключения стилей.'
  if (isPreviewing()) return
  colorStatus.value = ''
  if (!selector.value || tab.value === 'Правила') return
  const matches = document.querySelectorAll(selector.value)
  const first = matches[0]
  if (!first) {
    inspection.value = { count: 0, values: {} }
    return
  }
  const rect = first.getBoundingClientRect()
  const style = getComputedStyle(first)
  if (sheet.value?.enabled && rules.value[index.value]?.enabled)
    colorStatus.value = describeColors(style)
  inspection.value = {
    count: matches.length,
    size: Math.round(rect.width) + ' × ' + Math.round(rect.height),
    values: Object.fromEntries(properties.map((prop) => [prop, style.getPropertyValue(prop)])),
  }
}

function validSelector(text: string) {
  try {
    document.querySelector(text)
    return !/[{}]/.test(text)
  } catch {
    return false
  }
}

function select(text: string, preferred = -1) {
  if (!validSelector(text)) {
    error.value = 'Селектор недоступен для визуального редактора. Используйте CSS.'
    return
  }
  error.value = ''
  selectedIndex.value = preferred
  const parts = splitState(text)
  selector.value = parts.base
  pseudo.value = parts.state
  media.value = rules.value[preferred]?.media ?? ''
  tab.value = 'Дизайн'
  inspect()
}

function pick() {
  picking.value = true
  props.host.hidden = true
  stopPicking = startPicker((text) => {
    picking.value = false
    props.host.hidden = false
    if (text) select(text)
  })
}

function commit(css: string, field?: string) {
  if (!sheet.value) return
  edit({ ...sheet.value, css }, field)
}

function changeSelector(event: Event) {
  const input = event.target as HTMLInputElement
  const next = input.value.trim()
  if (!validSelector(next)) {
    input.value = selector.value
    error.value = 'Некорректный селектор'
    return
  }
  const copy = root.value.clone()
  const entry = rulesOf(copy)[index.value]
  if (entry) {
    entry.rule.selector = withState(next, pseudo.value)
    commit(copy.toString())
  }
  selector.value = next
  error.value = ''
  inspect()
}

function changeRule(i: number, action: 'toggle' | 'duplicate' | 'remove') {
  const copy = root.value.clone()
  const { rule, enabled } = rulesOf(copy)[i]
  const node = enabled ? rule : (rule.parent as AtRule)
  if (action === 'toggle') toggleRule(rule, enabled)
  if (action === 'duplicate') node.cloneAfter({})
  if (action === 'remove') node.remove()
  selectedIndex.value = -1
  commit(copy.toString())
}

function changeCode(css: string) {
  try {
    const next = parseSheet(css)
    const previous = rules.value[index.value]?.rule
    const nextRules = rulesOf(next)
    const same =
      previous &&
      nextRules.findIndex(
        (entry) => entry.media === media.value && entry.rule.toString() === previous.toString()
      )
    if (same !== undefined && same >= 0) selectedIndex.value = same
    const replacement = nextRules[index.value]?.rule
    if (
      previous &&
      same === -1 &&
      replacement &&
      nextRules.length === rules.value.length &&
      validSelector(replacement.selector) &&
      previous.selector !== replacement.selector
    ) {
      const parts = splitState(replacement.selector)
      selector.value = parts.base
      pseudo.value = parts.state
    }
    discardDraft()
    commit(css, 'code')
  } catch (reason) {
    cssDraft.value = css
    error.value = cssError(reason)
  }
}

function switchTab(name: (typeof tabs)[number]) {
  tab.value = name
  if (cssDraft.value === undefined) error.value = ''
}

function discardDraft() {
  cssDraft.value = undefined
  error.value = ''
}

function allowClose() {
  return (
    (!unsaved.value && cssDraft.value === undefined) ||
    confirm('Закрыть панель и потерять несохранённые изменения?')
  )
}
defineExpose({ allowClose })

watch(
  () => active.value?.id,
  () => {
    discardDraft()
    selectedIndex.value = -1
  }
)
watch(sheet, () => requestAnimationFrame(inspect))
// Refresh measurements after SPA navigation and changes made by the site.
const timer = window.setInterval(inspect, 800)
onUnmounted(() => {
  window.clearInterval(timer)
  stopPicking?.()
})
</script>

<template>
  <main @keydown.stop @keyup.stop @click.stop>
    <header class="row">
      <strong><b>◈</b> CSS Playground</strong>
      <button title="Отменить" :disabled="!state?.past.length || cssDraft !== undefined" @click="undo">
        ↶
      </button>
      <button
        title="Повторить"
        :disabled="!state?.future.length || cssDraft !== undefined"
        @click="redo"
      >
        ↷
      </button>
      <button title="Закрыть" @click="$emit('close')">×</button>
    </header>
    <aside v-if="disconnected || (unsaved && !busy)" role="alert">
      <template v-if="disconnected">
        Связь с расширением потеряна. Обновите вкладку сайта и откройте панель заново.
      </template>
      <template v-else>{{ status }}</template>
      <div v-if="unsaved || cssDraft !== undefined">Есть несохранённые изменения.</div>
      <button v-if="sheet" @click="downloadDraft">Скачать черновик CSS</button>
    </aside>
    <aside v-else-if="styleProblem" role="alert">{{ styleProblem }}</aside>
    <template v-if="sheet">
      <div class="site row">
        <strong>{{ hostname }}</strong>
        <button
          role="switch"
          :aria-checked="sheet.enabled"
          :class="{ active: sheet.enabled }"
          @click="edit({ css: sheet.css, enabled: !sheet.enabled })"
        >
          {{ sheet.enabled ? 'Набор включён' : 'Включить набор' }}
        </button>
      </div>
      <div v-if="!sheet.enabled" class="paused" role="status">
        Набор выключен. Правки сохраняются, но на странице их не видно.
      </div>
      <div class="theme-bar">
        <select
          aria-label="Набор для редактирования"
          :value="active?.id"
          :disabled="busy || unsaved || cssDraft !== undefined"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="item in items" :key="item.id" :value="item.id">
            {{ item.history.present.enabled ? '●' : '○' }} {{ item.name }}
            {{ item.kind === 'addon' ? '· дополнение' : '' }}
          </option>
        </select>
        <button @click="request('dashboard')">Библиотека</button>
      </div>
      <button class="primary" :disabled="cssDraft !== undefined" @click="pick">⌖ Выбрать элемент</button>
      <nav class="row">
        <button
          v-for="name in tabs"
          :key="name"
          :class="{ active: tab === name }"
          :disabled="cssDraft !== undefined && name !== 'CSS'"
          @click="switchTab(name)"
        >
          {{ name }} {{ name === 'Правила' ? rules.length : '' }}
        </button>
      </nav>
      <aside v-if="error">
        {{ error }}
        <button v-if="cssDraft !== undefined" @click="discardDraft">Вернуть сохранённый CSS</button>
      </aside>
      <section v-if="tab === 'Дизайн'">
        <details class="navigation">
          <summary>Поиск и навигация по DOM</summary>
          <ElementNavigator :selector="selector" :inspection="inspection" @select="select" />
        </details>
        <Variables :root="root" @change="commit" />
        <template v-if="selector">
          <label
            >Селектор
            <input class="wide" :value="selector" @change="changeSelector" />
          </label>
          <p>Совпадений: {{ inspection?.count }} · {{ inspection?.size || 'нет на странице' }}</p>
          <Conditions
            v-model:state="pseudo"
            v-model:media="media"
            :selector="selector"
            :rule="rules[index]?.rule"
            :css="sheet.css"
            :enabled="sheet.enabled && rules[index]?.enabled !== false"
          />
          <button
            v-if="rules[index]?.enabled === false"
            class="wide paused"
            @click="changeRule(index, 'toggle')"
          >
            Правило отключено · Включить
          </button>
          <Design
            :key="target + media"
            :selector="selector"
            :values="values"
            :computed-values="inspection?.values ?? {}"
            @preview="previewProperty"
            @change="changeProperty"
            @apply="applyChanges"
            @preview-changes="previewChanges"
          />
        </template>
        <div v-else class="empty">
          <strong>Выберите элемент на странице</strong>
          <p>Нажмите «Выбрать элемент», затем укажите его мышью. Esc отменяет выбор.</p>
          <p>Или откройте правило и измените его во вкладке CSS.</p>
        </div>
      </section>
      <CodeEditor
        v-else-if="tab === 'CSS'"
        :key="active?.id"
        :name="active?.name"
        page
        :invalid="cssDraft !== undefined"
        :value="cssDraft ?? sheet.css"
        @change="changeCode"
        @select="select"
        @import="replace($event, 'Перед импортом CSS')"
      />
      <section v-else-if="tab === 'Правила'">
        <Rules
          :rules="rules"
          @select="select(rules[$event].rule.selector, $event)"
          @toggle="changeRule($event, 'toggle')"
          @duplicate="changeRule($event, 'duplicate')"
          @remove="changeRule($event, 'remove')"
        />
      </section>
      <section v-show="tab === 'Инструменты'" class="studio-panel">
        <div class="studio-tabs">
          <button v-for="name in ['Pixel Perfect', 'Система', 'Экспорт']" :key="name"
            :class="{ active: tool === name }" @click="tool = name">{{ name }}</button>
        </div>
        <PixelPerfect v-show="tool === 'Pixel Perfect'" :picking="picking" />
        <DesignSystem v-show="tool === 'Система'" :key="active?.id" :root="root"
          :visible="tab === 'Инструменты' && tool === 'Система'" @apply="commit" />
        <ExtendedExport v-if="tool === 'Экспорт' && tab === 'Инструменты'" :root="root" :index="index" :name="active?.name" />
      </section>
    </template>
    <details v-if="active && cssDraft === undefined" class="version-panel">
      <summary>Версии · {{ active.versions.length }}</summary>
      <Versions
        :key="active.id"
        page
        :item="active"
        @create="checkpoint"
        @restore="replace($event, 'Перед восстановлением')"
      />
    </details>
    <Comparison v-if="sheet" :host="host" :rules="rules" :enabled="sheet.enabled" />
    <footer>
      <div v-if="colorStatus" :title="selector + ' · первое совпадение'">{{ colorStatus }}</div>
      {{
        cssDraft !== undefined
          ? 'Черновик с ошибкой не сохранён'
          : sheet && !sheet.enabled && status === 'Сохранено'
            ? 'Сохранено · Набор выключен'
            : status
      }}
    </footer>
  </main>
</template>
