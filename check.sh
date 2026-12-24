#!/bin/bash
# Lint, build and unit tests, and a look at what would be published. Publishes nothing and calls no server.
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm ci --no-audit --no-fund || exit 1
bad=0
step() { if out=$("${@:2}" 2>&1); then echo "ok    $1"; else bad=1; echo "FAIL  $1"; echo "$out" | grep -v '^Sourcemap for' | tail -40; fi; }
clean() { ! git grep -InE 'apify_api_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}|npm_[A-Za-z0-9]{16,}'; }
no_dependencies() { node -e 'const p = require("./package.json"); process.exit(p.dependencies || p.optionalDependencies || p.bundledDependencies ? 1 : 0)'; }
contents() {
  local list f; list=$(npm pack --dry-run --json --ignore-scripts) || return 1
  for f in $(node -p 'const n = require("./package.json").n8n; [...n.nodes, ...n.credentials].join(" ")') README.md LICENSE; do
    grep -q "\"$f\"" <<<"$list" || { echo "$f is missing in the package"; return 1; }
  done
}
step lint npm run lint
step build npm run build
step tests npm test
step "package contents" contents
step "no runtime dependencies" no_dependencies
step "no keys in the repository" clean
exit $bad
