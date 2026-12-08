#!/usr/bin/env bash
# PostToolUse hook: po Edit/Write na .js/.jsx v backend/ ali frontend/ požene Prettier in
# ESLint --fix na tej datoteki. Preostale napake ESLint vrne agentu (izhod 2 → stderr gre
# agentu kot povratna informacija), da jih popravi.
set -u

koren="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# Pot do datoteke iz JSON na stdin (tool_input.file_path). node je v projektu vedno na voljo.
datoteka="$(node -e '
  let s = "";
  process.stdin.on("data", (d) => (s += d)).on("end", () => {
    try { process.stdout.write(JSON.parse(s).tool_input?.file_path ?? ""); } catch {}
  });
')"

case "$datoteka" in
  *.js | *.jsx | *.mjs) ;;
  *) exit 0 ;;
esac

case "$datoteka" in
  "$koren"/backend/*) del="backend" ;;
  "$koren"/frontend/*) del="frontend" ;;
  *) exit 0 ;;
esac

# Generirana koda se ne oblikuje.
case "$datoteka" in
  */node_modules/* | */src/generated/* | */dist/* | */coverage/*) exit 0 ;;
esac

[ -f "$datoteka" ] || exit 0
cd "$koren/$del" || exit 0

npx --no-install prettier --write --log-level warn --ignore-path ../.prettierignore "$datoteka" >/dev/null 2>&1

if ! izpis="$(npx --no-install eslint --fix "$datoteka" 2>&1)"; then
  echo "ESLint je našel napake v $datoteka – popravi jih:" >&2
  echo "$izpis" >&2
  exit 2
fi
exit 0
