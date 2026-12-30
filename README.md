# Pulse

A deterministic, seed-replayable pathfinding and sorting visualizer written in
[Blood](https://github.com/anomalyco/blood): the algorithms and the browser app.
Every run is fixed by its link, for example `#seed=42&algo=astar&preset=maze`.

## Run it locally

You need Blood 0.0.26, Clang 16+, `wasm-ld` (on macOS: `brew install llvm lld`) and git.

```sh
blood pkg fetch        # first time only
scripts/build-web.sh   # builds dist/pulse.html
```

Then open `dist/pulse.html` in your browser.

## What is not Blood

- `web/style.css` and the fonts in `web/fonts/` (SIL Open Font License, included beside them).
  The look follows [blood-lang.org](https://blood-lang.org/).
- `scripts/build-web.sh`, which runs the build.
- JavaScript in the built page. A browser needs it to start WebAssembly and touch the page. It is
  the runtime of [`blood-web`](https://github.com/anomalyco/blood-web) (MIT), fetched at build
  time and not kept here, plus a few lines in `src/ui/site.blood` that pass the link's `#...` part
  to the app and reload when it is edited. The build also edits a few spots in that runtime and
  inlines the WebAssembly, so the file works in previews that block `data:` requests or history
  changes.

`blood-web` calls itself experimental and very early.

## Test

```sh
blood test
```

See [`spec/invariants.md`](spec/invariants.md).

To see a shrunk counterexample, remove the `@skip` line in `tests/prop_sort_tests.blood` and run
`blood test -k demo --show-output`.
