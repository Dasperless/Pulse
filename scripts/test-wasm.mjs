// Checks the built web/pulse.wasm against the native golden traces and replay invariants.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const Pulse = createRequire(import.meta.url)('../web/pulse.js')
const pulse = await Pulse.load(readFileSync(new URL('../web/pulse.wasm', import.meta.url)))

// Same numbers as "golden traces for seed 42" in tests/session_tests.blood.
const GOLDEN = [
  9842123909698236158n, 16306973047343536616n, 17007552918030838270n,
  4352851381619148502n, 15259997155415648109n, 13288675119341848158n,
  5124546284468293701n,
]
const digest = (words) =>
  words.reduce((h, w) => BigInt.asUintN(64, (h ^ BigInt(w)) * 0x100000001b3n), 0xcbf29ce484222325n)

GOLDEN.forEach((expected, algo) => {
  const a = pulse.init(42n, algo, 0)
  const b = pulse.init(42n, algo, 0)
  const trace = a.exportTrace()
  const total = trace.length / Pulse.WORDS
  assert.equal(digest(trace), expected, `golden trace, algo ${algo}`)

  // Uneven batches end in the same state as one big step.
  for (let n = 1; a.cursor() < total; n = (n * 7) % 101 + 1) a.stepBatch(n)
  assert.equal(b.stepBatch(0xffffffff), total)
  assert.deepEqual(a.view(), b.view())
  assert.equal(a.stepBatch(5), 0)

  // Seeking back and forth matches a fresh session stepped to the same point.
  const k = Math.floor(total / 3)
  a.seek(k)
  const c = pulse.init(42n, algo, 0)
  c.stepBatch(k)
  assert.deepEqual(a.view(), c.view())
  a.release(); b.release(); c.release()
})

// The full u64 seed range and many sessions in a row.
for (let i = 0; i < 300; i++) {
  const s = pulse.init(2n ** 64n - 1n - BigInt(i), i % 7, i % 3)
  s.stepBatch(100)
  s.release()
}
assert.throws(() => pulse.init(1n, 9, 0))
console.log('ok: web/pulse.wasm matches the native traces')
