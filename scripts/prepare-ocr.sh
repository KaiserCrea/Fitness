#!/usr/bin/env bash
# Prepare a self-hosted OCR bundle. Run from repository root in an environment
# with npm registry access. No remote resource is required when using the app.
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
root="$(pwd)"
for spec in 'tesseract.js@6.0.1' 'tesseract.js-core@6.0.0' '@tesseract.js-data/eng@1.0.0'; do
  case "$spec" in
    tesseract.js@*) name=js ;;
    tesseract.js-core@*) name=core ;;
    *) name=lang ;;
  esac
  mkdir -p "$tmp/$name"
  (
    cd "$tmp/$name"
    archive="$(npm pack --ignore-scripts --silent "$spec")"
    tar -xzf "$archive"
  )
done
out="$tmp/vendor/ocr"
mkdir -p "$out/core" "$out/lang" "$out/licenses"
cp "$tmp/js/package/dist/tesseract.min.js" "$tmp/js/package/dist/worker.min.js" "$out/"
for variant in tesseract-core tesseract-core-lstm tesseract-core-simd tesseract-core-simd-lstm; do
  for ext in js wasm wasm.js; do
    cp "$tmp/core/package/$variant.$ext" "$out/core/"
  done
done
cp "$tmp/lang/package/4.0.0_best_int/eng.traineddata.gz" "$out/lang/"
for name in js core lang; do
  for file in "$tmp/$name/package"/LICENSE* "$tmp/$name/package"/NOTICE* "$tmp/$name/package"/README*; do
    if [ -f "$file" ]; then cp "$file" "$out/licenses/$name-$(basename "$file")"; fi
  done
done
for name in js core lang; do
  cp "$tmp/$name/package/package.json" "$out/licenses/$name-package.json"
done
printf '%s\n' 'tesseract.js@6.0.1' 'tesseract.js-core@6.0.0' '@tesseract.js-data/eng@1.0.0' > "$out/versions.txt"
(
  cd "$out"
  find . -type f ! -name sha256.txt -print0 | sort -z | xargs -0 sha256sum > sha256.txt
  sha256sum -c sha256.txt
)
mkdir -p "$root/vendor"
# Refuse to overwrite an existing bundle accidentally.
if [ -e "$root/vendor/ocr" ]; then
  echo 'vendor/ocr already exists; remove or review it before rebuilding.' >&2
  exit 1
fi
mv "$out" "$root/vendor/ocr"
