#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
bundle_dir=$(mktemp -d)
trap 'rm -rf "$bundle_dir"' EXIT HUP INT TERM
node_modules/.bin/esbuild worker/accounts.ts --bundle --platform=node --format=esm --outfile="$bundle_dir/accounts.mjs" --log-level=error
node_modules/.bin/esbuild functions/conta/discovery-intelligence/_middleware.ts --bundle --platform=node --format=esm --outfile="$bundle_dir/middleware.mjs" --log-level=error
BIO_INTELLIGENCE_TEST_BUNDLE="$bundle_dir" node --test tests/intelligence.mjs
