# Pulse

A deterministic, seed-replayable pathfinding and sorting visualizer written in
[Blood](https://github.com/anomalyco/blood), compiled to WebAssembly with a thin browser UI.
Every run is fixed by its URL, for example `#seed=42&algo=astar&preset=maze`.
Pathfinding offers BFS, Dijkstra, A* and weighted A* (`wastar`: faster to aim at the goal, at most twice the optimal cost).

## Run it locally

You need Blood 0.0.26, Clang 16+ and `wasm-ld` (on macOS: `brew install llvm lld`), plus Node
and Python 3 for the helper steps.

```sh
blood pkg fetch              # first time only: the `verify` test dependency
scripts/build-web.sh         # builds web/pulse.wasm and dist/pulse.html
```

Then open `dist/pulse.html` directly, or serve the source files:

```sh
python3 -m http.server -d web 8000   # http://localhost:8000
```

The look follows [blood-lang.org](https://blood-lang.org/). The OpenMono and Anton fonts in
`web/fonts/` are under the SIL Open Font License, included beside them.

## Test

```sh
blood test                   # native invariant and property tests
node scripts/test-wasm.mjs   # the built Wasm against the native traces (build first)
```

See [`spec/invariants.md`](spec/invariants.md).

To see a shrunk counterexample, remove the `@skip` line in `tests/prop_sort_tests.blood` and run
`blood test -k demo --show-output`.
