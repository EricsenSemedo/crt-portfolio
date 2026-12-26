import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Prototype preview only (vite build --base=./): the data files name their media from the site's
// root, so point those at the page's own folder, and turn the room switch on.
function runFromAnyFolder() {
  let relative = false
  const fix = (text) => text.replace(/(["'`(=\s])\/crt-portfolio\//g, '$1./')
  return {
    name: 'run-from-any-folder',
    apply: 'build',
    configResolved(config) { relative = config.base === './' },
    renderChunk(code) { return relative ? { code: fix(code), map: null } : null },
    transformIndexHtml: {
      order: 'post',
      handler(html) { return relative ? fix(html).replace('<head>', '<head>\n    <script>window.__proto ??= { room: "now" }</script>') : html },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), runFromAnyFolder()],
  base: "/crt-portfolio/",
  test: {
    environment: "jsdom",
    globals: true,
  },
})
