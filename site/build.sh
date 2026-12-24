#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=build/site
rm -rf "$out"
mkdir -p "$out/viewer" "$out/models" "$out/studio" "$out/fonts" "$out/sheets"
cp build/rivet.wasm site/*.js site/*.css site/*.svg site/*.png site/*.webp site/sitemap.xml "$out/"
cp site/fonts/*.woff2 "$out/fonts/"
cp viewer/*.js viewer/style.css "$out/viewer/"
cp examples/*.riv "$out/models/"
cp site/studio/*.js site/studio/*.css "$out/studio/"

build/rivet plate examples/arm.riv "$out/sheets/arm.svg" y 0 >/dev/null
build/rivet draw examples/flange.riv "$out/sheets/flange.svg" >/dev/null
build/rivet diagram examples/ram.riv "$out/sheets/stroke.svg" turn 90 carriage >/dev/null
build/rivet map examples/reducer.riv "$out/sheets/board.svg" 1 270 145 2 4 --sets 3 >/dev/null

sed -n '/^<header>/,/^<\/footer>/p' viewer/frame.html > "$out/frame.part"
sed -e "/@FRAME@/ { s///; r $out/frame.part" -e "}" site/studio/index.html > "$out/studio/index.html"
awk '
$0 ~ "@GEARS@" {
    split($0, around, "@GEARS@")
    printf "%s", around[1]
    while ((getline line < "examples/gears.riv") > 0) { gsub(/&/, "\\&amp;", line); gsub(/</, "\\&lt;", line); print line }
    print around[2]
    next
}
{ print }' site/index.html > "$out/index.html"
rm "$out/frame.part"
chmod -R a+rX "$out"
