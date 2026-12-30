// A thin wrapper over the Blood exports in pulse.wasm. It owns no algorithm logic:
// values, flags and traces all come from the module.
'use strict'

const Pulse = (() => {
  const WORDS = 4 // words per exported event
  const TAGS = ['compare', 'swap', 'set', 'sorted', 'done', 'frontier', 'visit', 'path', 'pathDone']

  async function load(bytes) {
    const { instance } = await WebAssembly.instantiate(bytes, {})
    const x = instance.exports
    x.__wasm_call_ctors?.()

    // Runs `fn` with `n` words of scratch memory and returns a copy of what it wrote.
    function withWords(n, fn) {
      const size = Math.max(n, 1) * 4
      const ptr = x.blood_alloc(size, 4) >>> 0
      if (!ptr) throw new Error('pulse.wasm is out of memory')
      new Uint32Array(x.memory.buffer, ptr, n).fill(0)
      const result = fn(ptr, n)
      // Take the view after the call: growing memory detaches older views.
      const words = new Uint32Array(x.memory.buffer, ptr, n).slice()
      x.blood_free(ptr, size)
      return { words, result }
    }

    function init(seed, algo, preset = 0) {
      const handle = x.init(BigInt.asIntN(64, BigInt(seed)), algo, preset)
      if (handle === 0n) throw new Error(`no session for algo ${algo}, preset ${preset}`)

      const info = () => {
        const [width, height, cursor] = withWords(3, (p, n) => x.info(handle, p, n)).words
        return { width, height, cursor }
      }
      const { width, height } = info()
      const cells = width * height

      return {
        width,
        height,
        cursor: () => info().cursor,
        stepBatch: (n) => x.step_batch(handle, n) >>> 0,
        seek: (k) => x.seek(handle, k),
        exportTrace() {
          const count = withWords(0, (p) => x.export_trace(handle, p, 0)).result >>> 0
          const { words } = withWords(count * WORDS, (p, n) => x.export_trace(handle, p, n))
          return words
        },
        view() {
          const size = cells * 4
          const values = x.blood_alloc(size, 4) >>> 0
          const flags = x.blood_alloc(size, 4) >>> 0
          if (!values || !flags) throw new Error('pulse.wasm is out of memory')
          x.view(handle, values, cells, flags, cells)
          const out = {
            values: new Uint32Array(x.memory.buffer, values, cells).slice(),
            flags: new Uint32Array(x.memory.buffer, flags, cells).slice(),
          }
          x.blood_free(values, size)
          x.blood_free(flags, size)
          return out
        },
        release: () => x.release(handle),
      }
    }

    return { init }
  }

  return { load, WORDS, TAGS }
})()

if (typeof module !== 'undefined') module.exports = Pulse
