#!/bin/sh
set -eu
engine=$(mktemp)
trap 'rm -f "$engine"' EXIT
gzip -9 -n < "$1" | base64 | tr -d '\n' > "$engine"
cd "$(dirname "$0")"
printf 'namespace rivet.cli\n\nconst PAGE: str = r###"'
awk -v engine="$engine" '
function paste(file, line) { while ((getline line < file) > 0) print line; close(file) }
function script(file, line) {
    while ((getline line < file) > 0) {
        if (line ~ /^import /) continue
        sub(/^export /, "", line)
        print line
    }
    close(file)
}
$0 == "@STYLE@" { paste("style.css"); next }
$0 == "@ENGINE@" { paste(engine); next }
$0 == "@SCRIPTS@" { n = split("engine assembly page overlay gauge render controls studio", files, " "); for (i = 1; i <= n; i++) script(files[i] ".js"); next }
{ print }
' frame.html
printf '"###\n'
