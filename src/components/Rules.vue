<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import type { rulesOf } from '../stylesheet'
import { createHighlight } from '../highlight'

defineProps<{ rules: ReturnType<typeof rulesOf> }>()
const emit = defineEmits<{
  select: [index: number]
  toggle: [index: number]
  duplicate: [index: number]
  remove: [index: number]
}>()
const search = ref('')
const notice = ref('')
const highlight = createHighlight()
onUnmounted(highlight.hide)

function show(selector: string) {
  highlight.hide()
  try {
    const matches = document.querySelectorAll(selector)
    notice.value = 'Совпадений: ' + matches.length
    if (matches[0]) highlight.show(matches[0])
  } catch {
    notice.value = 'Селектор недоступен для поиска'
  }
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    notice.value = 'Правило скопировано'
  } catch {
    // The Clipboard API may be unavailable on HTTP pages.
    const textarea = document.createElement('textarea')
    textarea.value = text
    document.body.append(textarea)
    textarea.select()
    notice.value = document.execCommand('copy') ? 'Правило скопировано' : 'Не удалось скопировать'
    textarea.remove()
  }
}
</script>

<template>
  <input v-model="search" class="wide" placeholder="Поиск по селектору или свойству" />
  <p>{{ notice || (rules.length ? 'Наведите на правило для подсветки первого совпадения' : 'Пока нет правил') }}</p>
  <template v-for="({ rule, enabled, media }, index) in rules" :key="index">
    <article v-if="rule.toString().toLowerCase().includes(search.toLowerCase())"
      @mouseenter="show(rule.selector)" @mouseleave="highlight.hide">
      <small v-if="media">@media {{ media }}</small>
      <div class="row">
        <input type="checkbox" :checked="enabled" title="Применять правило" @change="emit('toggle', index)" />
        <button class="selector" @click="emit('select', index)">{{ rule.selector }}</button>
      </div>
      <div class="row">
        <button @click="emit('duplicate', index)">Дублировать</button>
        <button @click="copy(rule.toString())">Копировать</button>
        <button class="danger" @click="highlight.hide(); emit('remove', index)">Удалить</button>
      </div>
    </article>
  </template>
</template>
