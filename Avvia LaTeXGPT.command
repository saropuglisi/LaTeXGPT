#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
url=http://127.0.0.1:3210
if curl -fsS "$url" 2>/dev/null | grep -q '<title>LaTeXGPT</title>'; then
  open "$url"
  exit
fi
[[ -d node_modules ]] || npm ci || exit 1
[[ -x .venv/bin/python ]] || python3 -m venv .venv || exit 1
.venv/bin/python -m pip install -q -r requirements.txt || exit 1
node server.js &
pid=$!
trap 'kill "$pid" 2>/dev/null' EXIT
for i in {1..50}; do
  if curl -fsS "$url" 2>/dev/null | grep -q '<title>LaTeXGPT</title>'; then
    open "$url"
    break
  fi
  sleep 0.2
done
wait "$pid"
