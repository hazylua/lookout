#!/bin/sh
# Copies SELF Web into vendor/self-web/ and records its version in DESIGN_SYSTEM_VERSION.
# See "Update SELF" in README.md.
set -eu

if [ "$#" -ne 1 ]; then
  echo "usage: $0 <path to a designs checkout>" >&2
  exit 2
fi

source_dir="$1/systems/self/impl/html-css-js"
target_dir="$(dirname "$0")/../vendor/self-web"
root_dir="$(dirname "$0")/.."

if [ ! -f "$source_dir/self-web.css" ]; then
  echo "no SELF Web in $source_dir" >&2
  exit 1
fi

rm -rf "$target_dir"
mkdir -p "$target_dir/fonts"
cp "$source_dir"/self-web.css "$source_dir"/tokens.css "$source_dir"/fonts.css \
  "$source_dir"/base.css "$source_dir"/components.css \
  "$source_dir"/utilities.css "$source_dir"/wordmark.js "$source_dir"/wordmark.d.ts \
  "$source_dir"/wordmark-LICENSE.txt "$target_dir/"
cp "$source_dir"/fonts/* "$target_dir/fonts/"
cp "$1/systems/self/brand/hazylua-icon.svg" "$target_dir/"
cp "$1/LICENSE" "$1/LICENSE-CONTENT" "$target_dir/"
cp "$source_dir/DESIGN_SYSTEM_VERSION" "$root_dir/DESIGN_SYSTEM_VERSION"

echo "SELF Web $(cat "$root_dir/DESIGN_SYSTEM_VERSION") copied to vendor/self-web/"
