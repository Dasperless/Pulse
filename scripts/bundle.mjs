// Inlines the page, its scripts and pulse.wasm into dist/pulse.html, which opens from disk.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const web = new URL('../web/', import.meta.url)
const text = (name) => readFileSync(new URL(name, web), 'utf8')
const wasm = readFileSync(new URL('pulse.wasm', web)).toString('base64')

const html = text('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${text('style.css')}</style>`)
  .replace('<script src="pulse.js"></script>', () => `<script>globalThis.PULSE_WASM_BASE64 = '${wasm}'</script>\n<script>\n${text('pulse.js')}</script>`)
  .replace('<script src="app.js"></script>', () => `<script>\n${text('app.js')}</script>`)

const dist = new URL('../dist/', import.meta.url)
mkdirSync(dist, { recursive: true })
writeFileSync(new URL('pulse.html', dist), html)
console.log('wrote dist/pulse.html')
