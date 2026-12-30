// Playback, scrubbing, URL-hash replay and canvas drawing. All state shown comes from pulse.wasm.
'use strict'

const ALGOS = ['quicksort', 'mergesort', 'heapsort', 'bfs', 'dijkstra', 'astar', 'wastar']
const PRESETS = ['maze', 'rooms', 'random']
const MAX_SEED = (1n << 64n) - 1n
const FLAG = { sorted: 1, frontier: 2, visited: 4, path: 8 }
const COLOR = {
  bar: '#5b8def', sorted: '#3fbf7f', compare: '#f2c14e', swap: '#ef6a5b',
  open: '#232b34', wall: '#07090b', frontier: '#3b6ea8', visited: '#274a73',
  path: '#f2c14e', start: '#3fbf7f', goal: '#ef6a5b', current: '#ffffff',
}

const $ = (id) => document.getElementById(id)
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
  $('algo').value = ALGOS[setup.algo]
  $('preset').value = PRESETS[setup.preset]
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
    algo: ALGOS.indexOf($('algo').value),
    preset: PRESETS.indexOf($('preset').value),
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

function drawBars(values, flags, event) {
  const { width: w, height: h } = canvas
  const slot = w / values.length
  const max = Math.max(1, ...values)
  values.forEach((v, i) => {
    let color = flags[i] & FLAG.sorted ? COLOR.sorted : COLOR.bar
    if (event?.tag === 'compare' && (i === event.a || i === event.b)) color = COLOR.compare
    if (event?.tag === 'swap' && (i === event.a || i === event.b)) color = COLOR.swap
    if (event?.tag === 'set' && i === event.a) color = COLOR.swap
    const bar = Math.max(2, ((v + 1) / (max + 1)) * (h - 12))
    ctx.fillStyle = color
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
    let color = cost === 0 ? COLOR.wall : COLOR.open
    if (flags[i] & FLAG.frontier) color = COLOR.frontier
    if (flags[i] & FLAG.visited) color = COLOR.visited
    if (flags[i] & FLAG.path) color = COLOR.path
    if (i === current) color = COLOR.current
    if (i === cols + 1) color = COLOR.start
    if (i === (rows - 2) * cols + cols - 2) color = COLOR.goal
    ctx.fillStyle = color
    ctx.fillRect(left + (i % cols) * size, top + Math.floor(i / cols) * size, Math.ceil(size) - 1, Math.ceil(size) - 1)
  })
}

function statusText(k, event) {
  const [a, b, c] = run.totals.map((t) => t[k])
  const counts = isSort(run.algo)
    ? `${a} comparisons, ${b} swaps, ${c} writes`
    : `${a} cells visited, ${b} queued, ${c} on the path`
  let end = ''
  if (event?.tag === 'done') end = ' · sorted'
  if (event?.tag === 'pathDone') end = event.a ? ` · path found, cost ${event.b}` : ' · no path to the goal'
  return `Step ${k} of ${run.total} · ${counts}${end}`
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
  $('play').textContent = run.playing ? 'Pause' : 'Play'
  $('status').textContent = statusText(k, event)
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
  $('algo').addEventListener('change', () => go(formSetup()))
  $('preset').addEventListener('change', () => go(formSetup()))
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
    if (e.target.closest('input, select, button')) return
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
