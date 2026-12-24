import { createApp } from 'vue'
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script'
import Panel from '../src/components/Panel.vue'
import css from '../src/styles/index.css?inline'

export default defineUnlistedScript(() => {
  const context = globalThis as typeof globalThis & { closePlayground?: () => void }
  if (context.closePlayground) {
    context.closePlayground()
    return
  }

  const host = document.createElement('css-playground-panel')
  const root = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = css
  const mount = document.createElement('div')
  root.append(style, mount)
  document.documentElement.append(host)

  function close() {
    if (!panel.allowClose()) return
    app.unmount()
    host.remove()
    delete context.closePlayground
  }

  const app = createApp(Panel, { host, onClose: close })
  context.closePlayground = close
  const panel = app.mount(mount) as unknown as { allowClose: () => boolean }
})
