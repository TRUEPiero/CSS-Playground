<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, toRaw, watch } from 'vue'
import { browser } from 'wxt/browser'
import CodeEditor from '../../src/components/CodeEditor.vue'
import Versions from '../../src/components/Versions.vue'
import { compileScope, createStyle, matches, replaceCss, version, type Style } from '../../src/library'
import { library, request, subscribe } from '../../src/storage'
import { parseSheet, rulesOf } from '../../src/stylesheet'
import { download } from '../../src/files'

const items = shallowRef<Style[]>([])
const query = ref('')
const filters = ['Все стили', 'Избранное', 'Включены', 'Отключены']
const filter = ref(filters[0])
const category = ref('')
const sort = ref('Изменены')
const compact = ref(localStorage.getItem('view') === 'list')
watch(compact, (value) => localStorage.setItem('view', value ? 'list' : 'cards'))
const draft = ref<Style>()
const page = ref('Оформление')
const dirty = ref(false)
const busy = ref(false)
const notice = ref('')
const error = ref('')
const testUrl = ref('')
const urls = ref<URL[]>([])
const upload = ref<HTMLInputElement>()
const source = new URLSearchParams(location.search).get('host') || ''
const categories = computed(() =>
  [...new Set(items.value.map((item) => item.category).filter(Boolean))].sort()
)
const visible = computed(() => {
  const result = items.value.filter((item) => {
    if (category.value && item.category !== category.value) return false
    if (filter.value === 'Избранное' && !item.favorite) return false
    if (filter.value === 'Включены' && !item.history.present.enabled) return false
    if (filter.value === 'Отключены' && item.history.present.enabled) return false
    return [item.name, item.description, ...item.tags, ...item.include, item.history.present.css]
      .join(' ')
      .toLowerCase()
      .includes(query.value.toLowerCase().trim())
  })
  return result.sort((a, b) => {
    switch (sort.value) {
      case 'Название':
        return a.name.localeCompare(b.name)
      case 'Домен':
        return a.include[0].localeCompare(b.include[0])
      case 'Созданы':
        return b.created - a.created
      case 'Правила':
        return count(b) - count(a)
      case 'Порядок':
        return a.priority - b.priority
      default:
        return b.updated - a.updated
    }
  })
})

function count(item: Style) {
  try {
    return rulesOf(parseSheet(item.history.present.css)).length
  } catch {
    return 0
  }
}

function filterBy(name: string, group = '') {
  category.value = group
  filter.value = name
}

function lines(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function scopePreset(mode: 'host' | 'page' | 'section') {
  if (!draft.value) return
  try {
    const url = new URL(testUrl.value)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error()
    const section = url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1)
    const path = mode === 'page' ? url.pathname : mode === 'section' ? section + '*' : '/*'
    draft.value.include = [url.host + path]
    error.value = ''
  } catch {
    error.value = 'Сначала укажите полный адрес страницы в поле проверки URL.'
  }
}

const scopeReport = computed(() => {
  const item = draft.value
  if (!item) return ''
  try {
    const n = urls.value.filter((url) => matches(item, url)).length
    const result = testUrl.value
      ? matches(item, new URL(testUrl.value))
        ? 'Адрес подходит'
        : 'Адрес исключён'
      : ''
    return [result, 'Подходящих доступных вкладок: ' + n].filter(Boolean).join(' · ')
  } catch {
    return 'Проверьте условия и адрес для проверки'
  }
})

async function refresh() {
  items.value = await library()
}

const unsubscribe = subscribe(refresh)
request('init')
  .then(refresh)
  .catch((reason) => {
    error.value = String(reason)
  })
browser.tabs.query({}).then((tabs) => {
  urls.value = tabs.filter((tab) => tab.url?.startsWith('http')).map((tab) => new URL(tab.url!))
  testUrl.value = urls.value.find((url) => url.host === source)?.href ?? ''
})
function warn(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}
window.addEventListener('beforeunload', warn)
onUnmounted(() => {
  unsubscribe()
  window.removeEventListener('beforeunload', warn)
})
watch(
  draft,
  () => {
    dirty.value = true
  },
  { deep: true, flush: 'sync' }
)

function edit(item: Style, tab = 'Оформление') {
  error.value = notice.value = ''
  page.value = tab
  draft.value = structuredClone(toRaw(item))
  dirty.value = !item.revision
}

function close() {
  if (dirty.value && !confirm('Закрыть без сохранения изменений?')) return
  draft.value = undefined
  dirty.value = false
  error.value = ''
}

function duplicate(item: Style) {
  const clone = createStyle(item.group)
  edit({
    ...item,
    id: clone.id,
    name: item.name + ' · копия',
    revision: 0,
    created: Date.now(),
    history: { ...clone.history, present: { ...item.history.present, enabled: false } },
    versions: [],
  })
}

function validate(item: Style) {
  if (!item.name.trim() || !item.include.length || !item.group.trim())
    throw new Error('Укажите название, группу и хотя бы один адрес')
  if (!Number.isFinite(item.priority)) throw new Error('Укажите порядок числом')
  for (const mask of [...item.include, ...item.exclude]) compileScope(mask)
  parseSheet(item.history.present.css)
}

async function save(item: Style, finish = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const next = structuredClone(toRaw(item))
    validate(next)
    const previous = items.value.find((candidate) => candidate.id === next.id)
    if (previous && previous.history.present.css !== next.history.present.css) {
      const updated = replaceCss(previous, next.history.present.css, 'Перед правкой в библиотеке')
      next.history.past = updated.history.past
      next.history.future = []
      next.versions.unshift(updated.versions[0])
    }
    await request('save', next)
    if (finish) {
      draft.value = undefined
      dirty.value = false
    }
    notice.value = 'Сохранено · ' + item.name
    await refresh()
  } catch (reason) {
    error.value = String(reason)
  } finally {
    busy.value = false
  }
}

async function remove(item: Style) {
  if (!confirm('Удалить «' + item.name + '» вместе со всеми версиями?')) return
  try {
    await request('delete', item)
  } catch (reason) {
    error.value = String(reason)
  }
}

function toggle(item: Style) {
  const present = item.history.present
  save({ ...item, history: { ...item.history, present: { ...present, enabled: !present.enabled } } })
}

function checkpoint(name: string, description: string) {
  if (draft.value) draft.value.versions.unshift(version(draft.value, name, description))
}

function replace(css: string, reason: string) {
  if (draft.value) draft.value = replaceCss(draft.value, css, reason)
}

function exportSet(item: Style) {
  download(item.name + '.json', JSON.stringify(item, null, 2), 'application/json')
}

async function importSet() {
  const file = upload.value?.files?.[0]
  if (!file) return
  upload.value!.value = ''
  try {
    const data = JSON.parse(await file.text())
    const item = createStyle(String(data.group || source), String(data.name || file.name))
    item.history.present = { css: String(data.history.present.css), enabled: false }
    item.include = data.include.map(String)
    item.exclude = data.exclude.map(String)
    item.description = String(data.description ?? '')
    item.kind = data.kind === 'addon' ? 'addon' : 'theme'
    item.tags = data.tags.map(String)
    item.category = String(data.category ?? '')
    item.priority = Number(data.priority)
    item.versions = (data.versions ?? []).map((v: Style['versions'][number]) => {
      parseSheet(String(v.css))
      return {
        ...version(item, String(v.name), String(v.description)),
        css: String(v.css),
        created: Number(v.created),
      }
    })
    validate(item)
    edit(item, 'CSS')
  } catch (reason) {
    error.value = 'Не удалось прочитать набор. ' + String(reason)
  }
}
</script>

<template>
  <div class="shell">
    <aside>
      <h2><img src="/css-playground/32.png" alt="" />CSS Playground</h2>
      <button
        v-for="name in filters"
        :key="name"
        :class="{ active: !category && filter === name }"
        @click="filterBy(name)"
      >
        {{ name }}
      </button>
      <h4>Категории</h4>
      <button
        v-for="name in categories"
        :key="name"
        :class="{ active: category === name }"
        @click="filterBy(filters[0], name)"
      >
        {{ name }}
      </button>
      <p v-if="!categories.length">Задайте категорию в настройках набора.</p>
      <hr />
      <button @click="upload?.click()">↑ Импорт набора</button>
      <input ref="upload" hidden type="file" accept=".json" @change="importSet" />
    </aside>
    <main>
      <header>
        <h1>
          {{ category || filter }} <small>{{ visible.length }}</small>
        </h1>
        <button class="primary" @click="edit(createStyle(source || 'example.com', 'Новая тема'))">
          ＋ Создать
        </button>
      </header>
      <div class="toolbar">
        <input v-model="query" type="search" placeholder="Название, домен, тег или CSS" />
        <select v-model="sort" aria-label="Сортировка">
          <option
            v-for="label in ['Изменены', 'Созданы', 'Название', 'Домен', 'Правила', 'Порядок']"
            :key="label"
          >
            {{ label }}
          </option>
        </select>
        <button @click="compact = !compact">{{ compact ? 'Карточки' : 'Список' }}</button>
      </div>
      <p role="status">{{ notice }}</p>
      <p v-if="error && !draft" class="danger">{{ error }}</p>
      <div class="grid" :class="{ compact }">
        <article v-for="item in visible" :key="item.id">
          <header>
            <button class="title" @click="edit(item)">{{ item.name }}</button>
            <button title="Избранное" @click="save({ ...item, favorite: !item.favorite })">
              {{ item.favorite ? '★' : '☆' }}
            </button>
          </header>
          <code>{{ item.include.join(' · ') }}</code>
          <p>{{ item.description }}</p>
          <small
            >{{ item.kind === 'theme' ? 'Тема' : 'Дополнение' }} · {{ count(item) }} правил ·
            {{ new Date(item.updated).toLocaleDateString('ru') }}</small
          >
          <p>{{ [item.category, ...item.tags].filter(Boolean).join(' · ') }}</p>
          <div class="tools">
            <button :class="{ active: item.history.present.enabled }" @click="toggle(item)">
              {{ item.history.present.enabled ? 'Включено' : 'Выключено' }}
            </button>
            <button @click="edit(item, 'CSS')">CSS</button>
            <button @click="edit(item, 'Версии')">Версии</button>
            <details>
              <summary>•••</summary>
              <div class="menu">
                <button @click="edit(item)">Настройки</button>
                <button @click="duplicate(item)">Дублировать</button>
                <button @click="exportSet(item)">Скачать набор</button>
                <button class="danger" @click="remove(item)">Удалить</button>
              </div>
            </details>
          </div>
        </article>
      </div>
      <p v-if="!visible.length">Наборов пока нет. Создайте тему или измените фильтр.</p>
    </main>
    <div v-if="draft" class="backdrop" @click.self="close">
      <div class="drawer" role="dialog" aria-modal="true" aria-label="Настройки набора">
        <header>
          <h2>{{ draft.name }}</h2>
          <button @click="close">Закрыть</button>
        </header>
        <nav>
          <button
            v-for="tab in ['Оформление', 'Адреса', 'CSS', 'Версии']"
            :key="tab"
            :class="{ active: page === tab }"
            @click="page = tab"
          >
            {{ tab }}
          </button>
        </nav>
        <div v-if="page === 'Оформление'" class="form">
          <label>Название<input v-model="draft.name" /></label>
          <label>Описание<input v-model="draft.description" /></label>
          <label
            >Тип<select v-model="draft.kind">
              <option value="theme">Тема</option>
              <option value="addon">Дополнение</option>
            </select></label
          >
          <label v-if="draft.kind === 'theme'"
            >Группа тем<input v-model="draft.group" list="groups"
          /></label>
          <datalist id="groups">
            <option v-for="g in new Set(items.map((item) => item.group))" :key="g">{{ g }}</option>
          </datalist>
          <p>В группе включена одна тема. Независимые дополнения можно сочетать с любой темой.</p>
          <label>Категория<input v-model="draft.category" list="categories" /></label>
          <datalist id="categories">
            <option v-for="name in categories" :key="name">{{ name }}</option>
          </datalist>
          <label
            >Теги через запятую<input
              :value="draft.tags.join(', ')"
              @change="
                draft.tags = ($event.target as HTMLInputElement).value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              "
          /></label>
          <label
            >Порядок применения · большее число идёт позже<input
              v-model.number="draft.priority"
              type="number"
          /></label>
          <label><input v-model="draft.history.present.enabled" type="checkbox" /> Включить набор</label>
        </div>
        <div v-else-if="page === 'Адреса'" class="form">
          <label>Проверить URL<input v-model="testUrl" placeholder="https://example.com/" /></label>
          <div class="toolbar presets">
            <button @click="scopePreset('host')">Весь сайт</button>
            <button @click="scopePreset('section')">Раздел</button>
            <button @click="scopePreset('page')">Страница</button>
          </div>
          <p>
            Кнопки заменяют список адресов по указанному URL. По одному условию на строку. Работает
            только там, где вы дали расширению доступ.
          </p>
          <label
            >Применять на<textarea
              rows="4"
              :value="draft.include.join('\n')"
              @change="draft.include = lines(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
          </label>
          <label
            >Исключить · приоритет выше<textarea
              rows="3"
              :value="draft.exclude.join('\n')"
              @change="draft.exclude = lines(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
          </label>
          <p>
            Примеры <code>localhost:3050/project/*</code>, <code>*.example.com/*</code>,
            <code>*/bitrix/admin/*</code>, <code>*</code>. Для регулярного выражения используйте префикс
            <code>re:</code>.
          </p>
          <p>{{ scopeReport }}</p>
        </div>
        <CodeEditor
          v-else-if="page === 'CSS'"
          :value="draft.history.present.css"
          :name="draft.name"
          @change="draft.history.present.css = $event"
          @import="replace($event, 'Перед импортом')"
        />
        <Versions
          v-else
          :item="draft"
          @create="checkpoint"
          @restore="replace($event, 'Перед восстановлением')"
        />
        <p v-if="error" class="danger">{{ error }}</p>
        <header>
          <small>{{ dirty ? 'Изменения не сохранены' : 'Версия ' + draft.revision }}</small>
          <button class="primary" :disabled="busy" @click="save(draft, true)">Сохранить</button>
        </header>
      </div>
    </div>
  </div>
</template>
