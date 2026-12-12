#!/bin/sh
set -eu
case "${1:-}" in ''|*[!0-9]*) echo 'Usage: scripts/bump-release.sh NUMBER' >&2; exit 2;; esac
cd "$(dirname "$0")/.."
current=$(sed -n "s/^const VERSION = 'athan-shell-v\([0-9][0-9]*\)';$/\1/p" sw.js)
[ "$1" -gt "$current" ] || { echo 'Release number must increase' >&2; exit 2; }
sed -i -E "s/athan-shell-v[0-9]+/athan-shell-v$1/g; s/\?v=[0-9]+/?v=$1/g" index.html
sed -i -E "s/athan-shell-v[0-9]+/athan-shell-v$1/g" sw.js
