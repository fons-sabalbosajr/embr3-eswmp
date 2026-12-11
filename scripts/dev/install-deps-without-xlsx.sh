#!/usr/bin/env bash
# Install server/ and front-end/ dependencies where cdn.sheetjs.com (the xlsx package) can't be reached,
# e.g. a cloud session with a restricted network. Everything except xlsx is installed into a folder
# outside the repo and linked as node_modules; package.json and package-lock.json are not touched.
# Code and tests that need xlsx fail the same way before and after a change; GitHub CI runs them in full.
#
#   bash scripts/dev/install-deps-without-xlsx.sh [server|front-end ...]   (default: both)
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cache="${DEPS_CACHE:-${TMPDIR:-/tmp}/eswmp-deps}"
for pkg in "${@:-server front-end}"; do
  for p in $pkg; do
    dir="$root/$p"
    [ -f "$dir/package.json" ] || { echo "no $p/package.json" >&2; exit 1; }
    if [ -e "$dir/node_modules" ] && [ ! -L "$dir/node_modules" ]; then echo "$p/node_modules exists; leaving it"; continue; fi
    out="$cache/$p"
    mkdir -p "$out"
    node -e '
      const p = require(process.argv[1]);
      for (const k of ["dependencies", "devDependencies"]) if (p[k]) delete p[k].xlsx;
      delete p.scripts;
      require("fs").writeFileSync(process.argv[2], JSON.stringify(p, null, 2));
    ' "$dir/package.json" "$out/package.json"
    (cd "$out" && npm install --ignore-scripts --no-audit --no-fund --loglevel=error)
    ln -sfn "$out/node_modules" "$dir/node_modules"
    echo "$p: dependencies installed without xlsx ($out)"
  done
done
