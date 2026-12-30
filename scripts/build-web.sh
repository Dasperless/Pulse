#!/bin/sh
# Builds web/pulse.wasm and, when Node is available, the single-file dist/pulse.html.
# Needs Blood 0.0.26, Clang 16+ and wasm-ld (macOS: brew install llvm lld).
set -eu
cd "$(dirname "$0")/.."
blood build pulse --target wasm32 --emit cdylib -o web/pulse.wasm
if command -v node >/dev/null; then node scripts/bundle.mjs; fi
