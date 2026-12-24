import { defineConfig } from 'wxt'

const icons = Object.fromEntries(
  [16, 24, 32, 48, 64, 96, 128, 256].map(size => [size, `css-playground/${size}.png`]),
)

export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  manifestVersion: 3,
  vite: () => ({
    build: {
      // Escape Unicode in the final bundles, including dependency regex literals.
      minify: 'terser',
      terserOptions: {
        format: { ascii_only: true },
      },
    },
  }),
  manifest: ({ browser }) => ({
    ...(browser === 'firefox' && {
      browser_specific_settings: { gecko: { id: 'css-playground@local.invalid', strict_min_version: '128.0' } },
    }),
    name: 'CSS Playground',
    description: 'Визуальный редактор CSS с локальными темами, историей и сравнением изменений на выбранных сайтах.',
    options_ui: { page: 'dashboard.html', open_in_tab: true },
    icons,
    action: { default_title: 'CSS Playground', default_icon: icons },
    permissions: ['storage', 'scripting', 'activeTab', 'unlimitedStorage'],
    optional_host_permissions: ['http://*/*', 'https://*/*'],
  }),
})
