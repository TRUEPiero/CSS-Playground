<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Root } from 'postcss'
import { rulesOf } from '../stylesheet'
import { exportStyles, formats, type Format } from '../exportStyles'
import { download } from '../files'

const props = defineProps<{ root: Root; index: number; name?: string }>()
const rules = computed(() => rulesOf(props.root))
const chosen = ref(props.index)
const format = ref<Format>('CSS')
const prefix = ref('')
const exact = ref(false)
const message = ref('')
const code = ref<HTMLTextAreaElement>()
const full = computed(() => format.value === 'CSS' || format.value === 'SCSS')
const result = computed(() =>
  exportStyles(props.root, chosen.value, format.value, prefix.value.trim(), exact.value)
)
watch(format, () => {
  if (!full.value && chosen.value < 0 && rules.value.length) chosen.value = 0
})
watch(result, () => {
  message.value = ''
})
async function copy() {
  try {
    await navigator.clipboard.writeText(result.value.text)
    message.value = 'Скопировано'
  } catch {
    code.value?.select()
    message.value = 'Нажмите Ctrl+C или ⌘C, чтобы скопировать выделенное.'
  }
}
</script>

<template>
  <div class="studio">
    <h3>Экспорт кода</h3>
    <p>Свойства из набора «{{ name }}». Стили самого сайта не добавляются.</p>
    <label
      >Формат
      <select v-model="format" aria-label="Формат экспорта">
        <option v-for="name in formats" :key="name">{{ name }}</option>
      </select>
    </label>
    <label
      >Источник
      <select v-model="chosen" aria-label="Правило для экспорта">
        <option v-if="full" :value="-1">Весь набор</option>
        <option v-for="({ rule, media }, i) in rules" :key="i" :value="i">
          {{ i + 1 }} · {{ rule.selector }} {{ media }}
        </option>
      </select>
    </label>
    <template v-if="format === 'Tailwind'">
      <label>Префикс v4<input v-model="prefix" placeholder="Например tw:" /></label>
      <label><input v-model="exact" type="checkbox" /> Только произвольные свойства</label>
      <p>Точные размеры сохраняются в квадратных скобках. Проверьте классы с конфигурацией проекта.</p>
    </template>
    <p v-for="note in result.notes" :key="note">{{ note }}</p>
    <textarea
      ref="code"
      readonly
      rows="10"
      :value="result.text"
      aria-label="Результат экспорта"
      placeholder="Добавьте свойства в редакторе"
    ></textarea>
    <div class="row">
      <button :disabled="!result.text" class="active" @click="copy">Копировать</button>
      <button
        :disabled="!result.text"
        @click="download((name || 'styles') + '.' + result.ext, result.text, 'text/plain')"
      >
        Скачать .{{ result.ext }}
      </button>
    </div>
    <p role="status">{{ message }}</p>
  </div>
</template>
