#!/bin/sh
# Builds dist/pulse.html. Needs Blood 0.0.26, Clang 16+, wasm-ld (macOS: brew install llvm lld)
# and git. The browser runtime comes from blood-web, at the commit package.blood pins.
set -eu
cd "$(dirname "$0")/.."

rev=$(sed -n 's/.*blood-web\.git", rev: "\([0-9a-f]*\)".*/\1/p' package.blood)
if [ "$(git -C .blood-web rev-parse HEAD 2>/dev/null || true)" != "$rev" ]; then
  rm -rf .blood-web
  git init -q .blood-web
  git -C .blood-web fetch -q --depth 1 https://github.com/anomalyco/blood-web.git "$rev"
  git -C .blood-web checkout -q FETCH_HEAD
fi

blood build pulse --target wasm32 --emit cdylib --opt z -o web/pulse.wasm
blood run pulse.site.main
echo "wrote dist/pulse.html"
