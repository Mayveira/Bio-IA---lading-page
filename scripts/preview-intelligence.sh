#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${BIO_PREVIEW_PASSWORD:?Defina uma senha local de teste com pelo menos 12 caracteres}"
bundle_dir=$(mktemp -d)
trap 'rm -rf "$bundle_dir"' EXIT HUP INT TERM
ASTRO_TELEMETRY_DISABLED=1 npm run build
node_modules/.bin/esbuild worker/accounts.ts --bundle --platform=node --format=esm --outfile="$bundle_dir/worker.mjs" --log-level=error
node_modules/.bin/esbuild functions/conta/discovery-intelligence/_middleware.ts --bundle --platform=node --format=esm --outfile="$bundle_dir/middleware.mjs" --log-level=error
BIO_INTELLIGENCE_BUNDLE="$bundle_dir" node scripts/preview-intelligence.mjs
