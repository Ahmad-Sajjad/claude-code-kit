#!/usr/bin/env sh
# Claude Code Kit installer for macOS and Linux. Needs Node.js 18 or newer.
# Usage: ./install.sh [options]   (run ./install.sh --help for the list)
set -e

if ! command -v node >/dev/null 2>&1; then
  echo "Claude Code Kit needs Node.js 18 or newer, and Node.js was not found." >&2
  echo "Install it from https://nodejs.org and run this again." >&2
  exit 1
fi

major=$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)
if [ "$major" -lt 18 ] 2>/dev/null; then
  echo "Claude Code Kit needs Node.js 18 or newer. You have $(node --version)." >&2
  echo "Update it from https://nodejs.org and run this again." >&2
  exit 1
fi

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$script_dir/src/cli.js" "$@"
