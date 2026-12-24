<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue'
import { diffLines } from 'diff'
import { pageStyles } from '../site'
import type { Style, Version } from '../library'

const props = defineProps<{ item: Style; page?: boolean }>()
const emit = defineEmits<{ create: [name: string, description: string]; restore: [css: string] }>()
const name = ref('')
const description = ref('')
const selected = ref<Version>()
onBeforeUnmount(() => {
  if (props.page) pageStyles.previewCss?.()
})
const diff = computed(() => diffLines(selected.value?.css ?? '', props.item.history.present.css))

function create() {
  if (!name.value.trim()) return
  emit('create', name.value.trim(), description.value.trim())
  name.value = description.value = ''
}

function restore(snapshot: Version) {
  if (!confirm('Восстановить «' + snapshot.name + '»? Текущая версия останется в истории.')) return
  pageStyles.previewCss?.()
  emit('restore', snapshot.css)
  selected.value = undefined
}
</script>

<template>
  <div class="versions">
    <form @submit.prevent="create">
      <input v-model="name" required placeholder="Название версии" />
      <input v-model="description" placeholder="Описание (необязательно)" />
      <button :disabled="!name.trim()">Сохранить версию</button>
    </form>
    <p v-if="!item.versions.length">
      Здесь появятся снимки CSS перед импортом и ваши контрольные точки.
    </p>
    <article v-for="snapshot in item.versions" :key="snapshot.id">
      <strong>{{ snapshot.name }}</strong>
      <small>{{ new Date(snapshot.created).toLocaleString('ru') }}</small>
      <p v-if="snapshot.description">{{ snapshot.description }}</p>
      <button
        v-if="page"
        @mouseenter="pageStyles.previewCss?.(snapshot.css)"
        @mouseleave="pageStyles.previewCss?.()"
        @blur="pageStyles.previewCss?.()"
        @focus="pageStyles.previewCss?.(snapshot.css)"
      >
        Примерить
      </button>
      <button @click="selected = selected?.id === snapshot.id ? undefined : snapshot">Сравнить</button>
      <button @click="restore(snapshot)">Вернуть</button>
      <template v-if="selected?.id === snapshot.id">
        <p>− Сохранённая версия · + Текущая</p>
        <pre><span v-for="(chunk, i) in diff" :key="i" :class="{ added: chunk.added, removed: chunk.removed }">{{ chunk.value }}</span></pre>
      </template>
    </article>
  </div>
</template>
