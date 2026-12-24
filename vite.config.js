import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Writes sw.js with the list of files from this build. The page itself is stored
// inside it, so the page and its files always come from the same version.
function serviceWorker() {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = String(bundle['index.html'].source)
      const files = Object.keys(bundle)
        .filter((name) => /\.(js|css|woff2)$/.test(name))
        // Fonts for alphabets the app doesn't use are still loaded when needed
        .filter((name) => !name.endsWith('.woff2') || /inter-latin(-ext)?-/.test(name))
        .map((name) => `/${name}`)
        .concat('/icon.svg')
        .sort()
      const template = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      const version = createHash('sha256').update(template + html + files).digest('hex').slice(0, 12)
      const values = { __FILES__: files, __INDEX_HTML__: html, __VERSION__: version }
      const source = template.replace(/self\.(__[A-Z_]+__)/g, (_match, name) => JSON.stringify(values[name]))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
})
