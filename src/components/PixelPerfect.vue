<script setup lang="ts">
import { onBeforeUnmount, ref, watchEffect } from 'vue'

const props = defineProps<{ picking: boolean }>()
const fileInput = ref<HTMLInputElement>()
const name = ref('')
const error = ref('')
const visible = ref(false)
const locked = ref(false)
const passthrough = ref(true)
const fixed = ref(false)
const blend = ref('normal')
const opacity = ref(50)
const scale = ref(100)
const x = ref(0)
const y = ref(0)
const width = ref(0)
const height = ref(0)
const layer = document.createElement('css-playground-reference')
const shadow = layer.attachShadow({ mode: 'closed' })
const canvas = document.createElement('canvas')
shadow.append(canvas)
let generation = 0

function fitWidth() {
  scale.value = Math.round((document.documentElement.clientWidth / width.value) * 10000) / 100
}

function reset() {
  scale.value = 100
  x.value = y.value = 0
  opacity.value = 50
  blend.value = 'normal'
  fixed.value = false
  passthrough.value = true
}

function clear() {
  generation++
  layer.remove()
  name.value = ''
  canvas.width = canvas.height = 0
  visible.value = locked.value = false
}

async function load(file?: File) {
  if (!file) return
  const token = ++generation
  error.value = ''
  if (fileInput.value) fileInput.value.value = ''
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      throw new Error('Выберите PNG, JPEG или WebP')
    const bitmap = await createImageBitmap(file)
    try {
      if (token !== generation) return
      if (bitmap.width * bitmap.height > 64000000)
        throw new Error('Макет слишком большой. Выберите изображение до 64 Мп.')
      width.value = canvas.width = bitmap.width
      height.value = canvas.height = bitmap.height
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
    } finally {
      bitmap.close()
    }
    reset()
    name.value = file.name
    visible.value = true
    locked.value = false
  } catch (reason) {
    error.value = 'Не удалось открыть макет. ' + String(reason)
  }
}

function position() {
  const offsetX = fixed.value ? 0 : window.scrollX
  const offsetY = fixed.value ? 0 : window.scrollY
  layer.style.setProperty(
    'transform',
    'translate(' + (x.value - offsetX) + 'px,' + (y.value - offsetY) + 'px)',
    'important'
  )
}

watchEffect(() => {
  if (!visible.value || !name.value) return layer.remove()
  const interactive = !passthrough.value && !locked.value && !props.picking
  const style = layer.style
  style.setProperty('all', 'initial', 'important')
  const settings = {
    position: 'fixed',
    inset: '0 auto auto 0',
    display: 'block',
    'z-index': '2147483645',
    'mix-blend-mode': blend.value,
    opacity: String(opacity.value / 100),
    'pointer-events': interactive ? 'auto' : 'none',
    cursor: 'move',
    'touch-action': 'none',
    width: (width.value * scale.value) / 100 + 'px',
    height: (height.value * scale.value) / 100 + 'px',
  }
  for (const [key, value] of Object.entries(settings)) style.setProperty(key, value, 'important')
  canvas.style.width = '100%'
  canvas.style.display = 'block'
  position()
  if (!layer.isConnected) document.documentElement.append(layer)
})

layer.onpointerdown = (event) => {
  if (event.button !== 0 || locked.value || passthrough.value) return
  event.preventDefault()
  const dx = event.clientX - x.value
  const dy = event.clientY - y.value
  layer.setPointerCapture(event.pointerId)
  layer.onpointermove = (move) => {
    x.value = Math.round(move.clientX - dx)
    y.value = Math.round(move.clientY - dy)
  }
  layer.onlostpointercapture = () => {
    layer.onpointermove = null
  }
}
window.addEventListener('scroll', position, { passive: true })
onBeforeUnmount(() => {
  window.removeEventListener('scroll', position)
  clear()
})
</script>

<template>
  <div class="studio">
    <h3>Pixel Perfect</h3>
    <p>
      Совместите макет с сайтом. В режиме «Разница» совпадающие пиксели станут чёрными при непрозрачности
      100%.
    </p>
    <input
      ref="fileInput"
      type="file"
      hidden
      accept="image/png,image/jpeg,image/webp"
      @change="load(fileInput?.files?.[0])"
    />
    <button
      class="drop"
      @dragover.prevent
      @drop.prevent="load($event.dataTransfer?.files[0])"
      @click="fileInput?.click()"
    >
      {{ name || 'Выбрать или перетащить макет' }}
      <small>{{
        name ? width + ' × ' + height + ' · Заменить' : 'PNG, JPEG, WebP · только на этом устройстве'
      }}</small>
    </button>
    <p v-if="error" class="danger">{{ error }}</p>
    <template v-if="name">
      <div class="row">
        <button class="active" @click="visible = !visible">{{ visible ? 'Скрыть' : 'Показать' }}</button>
        <button :disabled="locked" @click="reset">Сбросить</button><button @click="clear">Убрать</button>
      </div>
      <label
        >Непрозрачность · {{ opacity }}%<input v-model.number="opacity" type="range" min="0" max="100"
      /></label>
      <label
        >Наложение<select v-model="blend">
          <option value="normal">Обычное</option>
          <option value="difference">Разница</option>
          <option value="multiply">Умножение</option>
          <option value="screen">Осветление</option>
        </select></label
      >
      <fieldset :disabled="locked">
        <label
          >Масштаб · %<input
            type="number"
            :value="scale"
            min="1"
            max="800"
            @change="
              scale = Math.min(
                800,
                Math.max(1, Number(($event.target as HTMLInputElement).value) || 100)
              )
            "
        /></label>
        <div class="row">
          <button @click="scale = 50">50%</button><button @click="scale = 100">100%</button>
          <button @click="fitWidth">По ширине</button>
        </div>
        <div class="row">
          <label>X <input v-model.number="x" type="number" /></label
          ><label>Y <input v-model.number="y" type="number" /></label>
        </div>
        <label><input v-model="fixed" type="checkbox" /> Закрепить в окне при прокрутке</label>
        <label><input v-model="passthrough" type="checkbox" /> Пропускать клики на сайт</label>
        <small v-if="!passthrough">Перемещайте макет мышью прямо на странице.</small>
      </fieldset>
      <label><input v-model="locked" type="checkbox" /> Заблокировать положение</label>
      <p>Макет останется видимым при смене вкладки редактора. Закрытие панели удалит его.</p>
    </template>
  </div>
</template>
