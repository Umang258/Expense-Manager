import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The text reader for receipts. Its files are served by this app, never by another site.
// They aren't part of the first download: the service worker keeps them after first use.
const modules = new URL('./node_modules/', import.meta.url)
const OCR_VERSION = JSON.parse(readFileSync(new URL('tesseract.js/package.json', modules), 'utf8')).version
const OCR_FILES = Object.fromEntries(
  [
    'tesseract.js/dist/worker.min.js',
    'tesseract.js-core/tesseract-core-lstm.wasm.js',
    'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    'tesseract.js-core/LICENSE',
    '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ].map((path) => [`ocr/${path.split('/').pop()}`, new URL(path, modules)])
)

function ocrFiles({ unpack = false } = {}) {
  return {
    name: 'ocr-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = OCR_FILES[req.url.slice(1)]
        if (!file) return next()
        res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [fileName, file] of Object.entries(OCR_FILES)) {
        const source = readFileSync(file)
        if (unpack && fileName.endsWith('.gz')) this.emitFile({ type: 'asset', fileName: fileName.slice(0, -3), source: gunzipSync(source) })
        else this.emitFile({ type: 'asset', fileName, source })
      }
    },
  }
}

// The security headers of the page. The service worker answers with the page itself, so it
// needs them too. The policy names the small script in index.html by its hash.
const HEADERS = Object.fromEntries(
  JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')).headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key, h.value])
)

function checkPolicy(html) {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  const hash = createHash('sha256').update(script).digest('base64')
  if (!HEADERS['Content-Security-Policy'].includes(`'sha256-${hash}'`)) {
    throw new Error(`The script in index.html has changed. Put 'sha256-${hash}' in the Content-Security-Policy in vercel.json.`)
  }
}

// The Android app has no server that sends headers, so the policy goes in the page. Nothing
// outside the app is allowed.
function androidPage() {
  return {
    name: 'android-page',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        checkPolicy(html.replaceAll('\r\n', '\n'))
        const policy = HEADERS['Content-Security-Policy'].replace("; frame-ancestors 'none'", '').replace(/ https:[^ ;]+/g, '').replace("frame-src;", "frame-src 'none';")
        return html.replaceAll('\r\n', '\n').replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
      },
    },
  }
}

// Writes sw.js with the list of files from this build. The page itself is stored
// inside it, so the page and its files always come from the same version.
function serviceWorker() {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = String(bundle['index.html'].source).replaceAll('\r\n', '\n')
      bundle['index.html'].source = html // the same on every computer, or the hash would differ
      checkPolicy(html)
      // Only the Android app uses these, and no page of the website asks for them
      for (const [name, file] of Object.entries(bundle)) if (file.facadeModuleId?.includes('/src/native/')) delete bundle[name]
      const files = Object.keys(bundle)
        .filter((name) => /\.(js|css|woff2)$/.test(name) && !name.startsWith('ocr/'))
        // Fonts for alphabets the app doesn't use are still loaded when needed
        .filter((name) => !name.endsWith('.woff2') || /(inter|bricolage-grotesque)-latin(-ext)?-/.test(name))
        .map((name) => `/${name}`)
        .concat('/icon.svg')
        .sort()
      const template = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      const version = createHash('sha256').update(template + html + files + JSON.stringify(HEADERS)).digest('hex').slice(0, 12)
      const values = { __FILES__: files, __INDEX_HTML__: html, __HEADERS__: HEADERS, __VERSION__: version, __OCR_VERSION__: OCR_VERSION }
      const source = template.replace(/self\.(__[A-Z_]+__)/g, (_match, name) => JSON.stringify(values[name]))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'android' ? [ocrFiles({ unpack: true }), androidPage()] : [ocrFiles(), serviceWorker()])],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
}))
