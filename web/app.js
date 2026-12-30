// Playback, scrubbing, URL-hash replay and canvas drawing. All state shown comes from pulse.wasm.
'use strict'

const ALGOS = ['quicksort', 'mergesort', 'heapsort', 'bfs', 'dijkstra', 'astar', 'wastar']
const PRESETS = ['maze', 'rooms', 'random']
const MAX_SEED = (1n << 64n) - 1n
const FLAG = { sorted: 1, frontier: 2, visited: 4, path: 8 }
// Ink on black: off-white dots for what is untouched, crimson for what is done.
const COLOR = {
  bar: '#77736d', sorted: '#dc1f3a', compare: '#f6f2ea', swap: '#d8bd85',
  open: '#161514', wall: '#5c5853', frontier: '#8c1b2c', visited: '#4a121b',
  path: '#f6f2ea', start: '#d8bd85', goal: '#ff3352', current: '#ff8a98',
}
// Which colours are printed as a dot screen instead of solid ink.
const DITHERED = new Set(['bar', 'wall', 'sorted', 'frontier'])

const ABOUT = {
  quicksort: ['quicksort', 'picks a pivot and splits around it. equal values are finished in one pass.'],
  mergesort: ['mergesort', 'sorts each half, then merges them by writing values back in order.'],
  heapsort: ['heapsort', 'builds a max-heap, then moves the largest value to the end, again and again.'],
  bfs: ['breadth-first', 'spreads out one ring at a time. on equal costs, the first path found is shortest.'],
  dijkstra: ['dijkstra', 'always expands the cheapest cell so far. it finds a cheapest path.'],
  astar: ['a*', 'adds a distance estimate, so it looks toward the goal first. still a cheapest path.'],
  wastar: ['weighted a*', 'doubles the estimate. usually looks at less, and pays at most twice the best cost.'],
}

const $ = (id) => document.getElementById(id)
const checked = (name) => document.querySelector(`input[name="${name}"]:checked`).value
const check = (name, value) => { document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true }
const canvas = $('stage')
const ctx = canvas.getContext('2d')

let pulse = null
let run = null // { session, trace, total, algo, totals, playing }
let carry = 0

const isSort = (algo) => algo < 3

function parseSeed(text) {
  if (!/^\d{1,20}$/.test(text)) return null
  const n = BigInt(text)
  return n <= MAX_SEED ? n : null
}

function readHash() {
  const q = new URLSearchParams(location.hash.slice(1))
  const algo = ALGOS.indexOf(q.get('algo'))
  const preset = PRESETS.indexOf(q.get('preset'))
  return {
    seed: parseSeed(q.get('seed') ?? '') ?? 42n,
    algo: algo < 0 ? 0 : algo,
    preset: preset < 0 ? 0 : preset,
  }
}

function hashFor({ seed, algo, preset }) {
  const q = `#seed=${seed}&algo=${ALGOS[algo]}`
  return isSort(algo) ? q : `${q}&preset=${PRESETS[preset]}`
}

/** Running counters after each step, so scrubbing never recounts the trace. */
function countsFor(trace) {
  const n = trace.length / Pulse.WORDS
  const totals = [new Uint32Array(n + 1), new Uint32Array(n + 1), new Uint32Array(n + 1)]
  const bucket = { compare: 0, swap: 1, set: 2, visit: 0, frontier: 1, path: 2 }
  for (let k = 0; k < n; k++) {
    for (const t of totals) t[k + 1] = t[k]
    const b = bucket[Pulse.TAGS[trace[k * Pulse.WORDS]]]
    if (b !== undefined) totals[b][k + 1]++
  }
  return totals
}

function start(setup) {
  run?.session.release()
  const session = pulse.init(setup.seed, setup.algo, setup.preset)
  const trace = session.exportTrace()
  run = { session, trace, total: trace.length / Pulse.WORDS, algo: setup.algo, totals: countsFor(trace), playing: false }
  check('algo', ALGOS[setup.algo])
  check('preset', PRESETS[setup.preset])
  const [title, about] = ABOUT[ALGOS[setup.algo]]
  $('title').textContent = title
  $('about').textContent = about
  $('seed').value = String(setup.seed)
  $('preset-field').hidden = isSort(setup.algo)
  $('scrub').max = run.total
  drawLegend()
  render()
}

/** Puts the setup in the address bar; `hashchange` then starts the run. */
function go(setup) {
  const hash = hashFor(setup)
  if (location.hash === hash) start(setup)
  else location.hash = hash
}

function formSetup() {
  return {
    seed: parseSeed($('seed').value.trim()) ?? readHash().seed,
    algo: ALGOS.indexOf(checked('algo')),
    preset: PRESETS.indexOf(checked('preset')),
  }
}

function setPlaying(on) {
  if (on && run.session.cursor() >= run.total) run.session.seek(0)
  run.playing = on
  carry = 0
  render()
}

function jump(k) {
  run.playing = false
  run.session.seek(Math.max(0, Math.min(run.total, k)))
  render()
}

function eventAt(k) {
  if (k <= 0) return null
  const at = (k - 1) * Pulse.WORDS
  const [tag, a, b, c] = run.trace.subarray(at, at + Pulse.WORDS)
  return { tag: Pulse.TAGS[tag], a, b, c }
}

function fitCanvas() {
  const scale = window.devicePixelRatio || 1
  const w = Math.round(canvas.clientWidth * scale)
  const h = Math.round(canvas.clientHeight * scale)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}

const patterns = new Map()

/** A fill for a palette entry: solid, or a dot screen over a darker shade of the same ink. */
function ink(key) {
  const scale = window.devicePixelRatio || 1
  if (!DITHERED.has(key)) return COLOR[key]
  const id = `${key}@${scale}`
  if (!patterns.has(id)) {
    const tile = document.createElement('canvas')
    const px = Math.max(1, Math.round(scale))
    tile.width = tile.height = px * 3
    const g = tile.getContext('2d')
    g.fillStyle = COLOR[key]
    g.fillRect(0, 0, tile.width, tile.height)
    g.fillStyle = 'rgba(10, 10, 10, 0.55)'
    g.fillRect(0, 0, px, px)
    g.fillRect(px * 2, px, px, px)
    g.fillRect(px, px * 2, px, px)
    patterns.set(id, ctx.createPattern(tile, 'repeat'))
  }
  return patterns.get(id)
}

function drawBars(values, flags, event) {
  const { width: w, height: h } = canvas
  const slot = w / values.length
  const max = Math.max(1, ...values)
  values.forEach((v, i) => {
    let key = flags[i] & FLAG.sorted ? 'sorted' : 'bar'
    if (event?.tag === 'compare' && (i === event.a || i === event.b)) key = 'compare'
    if (event?.tag === 'swap' && (i === event.a || i === event.b)) key = 'swap'
    if (event?.tag === 'set' && i === event.a) key = 'swap'
    const bar = Math.max(2, ((v + 1) / (max + 1)) * (h - 12))
    ctx.fillStyle = ink(key)
    ctx.fillRect(i * slot + slot * 0.1, h - bar, slot * 0.8, bar)
  })
}

function drawGrid(values, flags, event) {
  const { width: cols, height: rows } = run.session
  const size = Math.min(canvas.width / cols, canvas.height / rows)
  const left = (canvas.width - size * cols) / 2
  const top = (canvas.height - size * rows) / 2
  const current = event && ['visit', 'frontier', 'path'].includes(event.tag) ? event.a : -1
  values.forEach((cost, i) => {
    let key = cost === 0 ? 'wall' : 'open'
    if (flags[i] & FLAG.frontier) key = 'frontier'
    if (flags[i] & FLAG.visited) key = 'visited'
    if (flags[i] & FLAG.path) key = 'path'
    if (i === current) key = 'current'
    if (i === cols + 1) key = 'start'
    if (i === (rows - 2) * cols + cols - 2) key = 'goal'
    ctx.fillStyle = ink(key)
    ctx.fillRect(left + (i % cols) * size, top + Math.floor(i / cols) * size, Math.ceil(size) - 1, Math.ceil(size) - 1)
  })
}

/** Fills the status line: a red stamp for how the run ended, then the counters. */
function showStatus(k, event) {
  const [a, b, c] = run.totals.map((t) => t[k])
  const counts = isSort(run.algo)
    ? `${a} comparisons, ${b} swaps, ${c} writes`
    : `${a} cells visited, ${b} queued, ${c} on the path`
  let stamp = null
  let note = ''
  if (event?.tag === 'done') stamp = 'sorted'
  if (event?.tag === 'pathDone') {
    stamp = event.a ? 'path found' : 'no path'
    note = event.a ? ` cost ${event.b}.` : ' the goal cannot be reached.'
  }
  const text = `${stamp ? `${note} ` : ''}step ${k} of ${run.total} · ${counts}`
  const parts = [text]
  if (stamp) {
    const mark = document.createElement('mark')
    mark.textContent = stamp
    parts.unshift(mark)
  }
  $('status').replaceChildren(...parts)
}

function drawLegend() {
  const items = isSort(run.algo)
    ? [['bar', 'unsorted'], ['compare', 'comparing'], ['swap', 'moving'], ['sorted', 'final place']]
    : [['start', 'start'], ['goal', 'goal'], ['frontier', 'queued'], ['visited', 'visited'], ['path', 'path'], ['wall', 'wall']]
  $('legend').replaceChildren(...items.map(([key, label]) => {
    const span = document.createElement('span')
    const swatch = document.createElement('i')
    swatch.style.background = COLOR[key]
    span.append(swatch, label)
    return span
  }))
}

function render() {
  fitCanvas()
  const k = run.session.cursor()
  const event = eventAt(k)
  const { values, flags } = run.session.view()
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (isSort(run.algo)) drawBars(values, flags, event)
  else drawGrid(values, flags, event)
  $('scrub').value = k
  $('play').textContent = run.playing ? 'pause' : 'play ▸'
  showStatus(k, event)
}

let last = null
function tick(now) {
  const elapsed = last === null ? 0 : Math.min(now - last, 100)
  last = now
  if (run?.playing) {
    // The slider is exponential: about 2 to 2000 steps a second.
    carry += (elapsed / 1000) * 2 * 1000 ** ($('speed').value / 100)
    const n = Math.floor(carry)
    if (n > 0) {
      carry -= n
      run.session.stepBatch(n)
      if (run.session.cursor() >= run.total) run.playing = false
      render()
    }
  }
  requestAnimationFrame(tick)
}

async function wasmBytes() {
  // The single-file build inlines the module, because file:// pages cannot fetch.
  if (globalThis.PULSE_WASM_BASE64) {
    return Uint8Array.from(atob(globalThis.PULSE_WASM_BASE64), (c) => c.charCodeAt(0))
  }
  const response = await fetch('pulse.wasm')
  if (!response.ok) throw new Error(`pulse.wasm: HTTP ${response.status}. Run scripts/build-web.sh first.`)
  return response.arrayBuffer()
}

async function main() {
  pulse = await Pulse.load(await wasmBytes())
  for (const radio of document.querySelectorAll('input[type="radio"]')) {
    radio.addEventListener('change', () => go(formSetup()))
  }
  $('seed').addEventListener('change', () => go(formSetup()))
  $('setup').addEventListener('submit', (e) => { e.preventDefault(); go(formSetup()) })
  $('reseed').addEventListener('click', () => {
    const [n] = crypto.getRandomValues(new Uint32Array(1))
    go({ ...formSetup(), seed: BigInt(n) })
  })
  $('play').addEventListener('click', () => setPlaying(!run.playing))
  $('back').addEventListener('click', () => jump(run.session.cursor() - 1))
  $('forward').addEventListener('click', () => jump(run.session.cursor() + 1))
  $('scrub').addEventListener('input', () => jump(Number($('scrub').value)))
  addEventListener('keydown', (e) => {
    // A tab keeps focus after a click; space should still play from there.
    if (e.target.closest('input, button') && !(e.target.type === 'radio' && e.key === ' ')) return
    if (e.key === ' ') { e.preventDefault(); setPlaying(!run.playing) }
    if (e.key === 'ArrowLeft') jump(run.session.cursor() - 1)
    if (e.key === 'ArrowRight') jump(run.session.cursor() + 1)
  })
  addEventListener('hashchange', () => start(readHash()))
  addEventListener('resize', render)
  go(readHash())
  requestAnimationFrame(tick)
}

main().catch((error) => { $('status').textContent = error.message })
