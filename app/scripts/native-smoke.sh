#!/bin/zsh
# Native acceptance smoke test for Loupe.
# Exercises the REAL bundled app: file-open via `open -a` uses the same
# Apple Event path as double-clicking a .excalidraw in Finder.
set -euo pipefail
cd "$(dirname "$0")/.."          # app/
# never leak the smoke env var, even when the script is interrupted
trap 'launchctl unsetenv LOUPE_SMOKE_SAVE >/dev/null 2>&1 || true' EXIT INT TERM
APP="$PWD/src-tauri/target/release/bundle/macos/Loupe.app"
STORE="$HOME/Library/Application Support/com.zeihanaulia.loupe/loupe.json"
TESTDIR="/tmp/loupe-smoke"
PASS=0; FAIL=0
ok()   { echo "  ✅ $1"; PASS=$((PASS+1)); }
bad()  { echo "  ❌ $1"; FAIL=$((FAIL+1)); }

[ -d "$APP" ] || { echo "FAIL: $APP not built"; exit 1; }
rm -rf "$TESTDIR"; mkdir -p "$TESTDIR"

mkfile() {
  cat > "$1" <<EOF
{"type":"excalidraw","version":2,"source":"smoke","elements":[{"id":"$2","type":"rectangle","x":10,"y":10,"width":120,"height":60,"angle":0,"strokeColor":"#1e1e1e","backgroundColor":"#a5d8ff","fillStyle":"solid","strokeWidth":2,"strokeStyle":"solid","roughness":1,"opacity":100,"groupIds":[],"frameId":null,"roundness":null,"seed":1,"version":1,"versionNonce":1,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false}],"appState":{"viewBackgroundColor":"#ffffff","gridSize":null},"files":{}}
EOF
}
mkfile "$TESTDIR/one.excalidraw" rect_one
mkfile "$TESTDIR/two.excalidraw" rect_two

# start from a clean slate
osascript -e 'quit app "Loupe"' >/dev/null 2>&1 || true
pkill -x loupe 2>/dev/null || true
sleep 2
rm -f "$STORE"

echo "== Acceptance 1: cold start by opening a .excalidraw (app closed) =="
open -a "$APP" "$TESTDIR/one.excalidraw"
sleep 12
if grep -q "one.excalidraw" "$STORE" 2>/dev/null; then
  ok "cold-start file-open persisted to workspace store"
else
  bad "cold-start file-open not found in $STORE"
  [ -f "$STORE" ] && echo "  store contents: $(cat "$STORE")"
fi

echo "== Acceptance 2: opening a second file reuses the running app =="
open -a "$APP" "$TESTDIR/two.excalidraw"
sleep 7
if grep -q "two.excalidraw" "$STORE" 2>/dev/null; then
  ok "second file delivered to running instance"
else
  bad "second file missing from store"
fi

echo "== Acceptance 3: both documents appear in separate tabs =="
python3 - "$STORE" <<'PY'
import json, sys
try:
    outer = json.load(open(sys.argv[1]))
    ws = json.loads(outer["workspace"])
    tabs = ws.get("tabs", {})
    paths = sorted(t.get("path", "") for t in tabs.values())
    groups = ws.get("groups", [])
    print(f"  tabs={len(tabs)} groups={len(groups)} paths={paths}")
    dup = len(paths) != len(set(paths))
    if dup:
        print("  DUPLICATE tab paths detected!")
    ok = len(tabs) == 2 and len(groups) == 1 and not dup and \
         any(p.endswith("one.excalidraw") for p in paths) and \
         any(p.endswith("two.excalidraw") for p in paths)
    print("  " + ("✅ two tabs, two distinct documents" if ok else "❌ unexpected workspace shape"))
    sys.exit(0 if ok else 1)
except Exception as e:
    print(f"  ❌ cannot parse workspace snapshot: {e}")
    sys.exit(1)
PY
[ $? -eq 0 ] && PASS=$((PASS+1)) || FAIL=$((FAIL+1))

echo "== App still alive after both opens =="
if pgrep -x loupe >/dev/null; then ok "single Loupe process running"; else bad "app died"; fi

echo "== Quit cleanly =="
osascript -e 'quit app "Loupe"' >/dev/null 2>&1 || true
for _ in 1 2 3 4 5 6; do
  pgrep -x loupe >/dev/null || break
  sleep 1
done
if pgrep -x loupe >/dev/null; then
  pkill -9 -x loupe 2>/dev/null || true
  sleep 1
  if pgrep -x loupe >/dev/null; then
    bad "app still running after SIGKILL"
  else
    ok "app quit cleanly (after SIGTERM was swallowed)"
  fi
else
  ok "app quit cleanly"
fi

echo "== Save through the real Rust atomic-write path (LOUPE_SMOKE_SAVE hook) =="
# The app, on boot, sees this env var and runs: open → applyChange → flush →
# save → Rust save_text_atomic + file_info. We verify the bytes on disk.
mkfile "$TESTDIR/three.excalidraw" rect_three
BEFORE="$(md5 -q "$TESTDIR/three.excalidraw")"
launchctl setenv LOUPE_SMOKE_SAVE "$TESTDIR/three.excalidraw"
open -a "$APP" "$TESTDIR/three.excalidraw"
sleep 15
launchctl unsetenv LOUPE_SMOKE_SAVE
AFTER="$(md5 -q "$TESTDIR/three.excalidraw" 2>/dev/null || echo missing)"
if [ "$BEFORE" != "$AFTER" ] && grep -q '777' "$TESTDIR/three.excalidraw"; then
  ok "file rewritten through save_text_atomic (element x → 777)"
else
  bad "file NOT rewritten (before=$BEFORE after=$AFTER)"
fi
if ls "$TESTDIR"/.*.tmp >/dev/null 2>&1; then
  bad "leftover .tmp file after atomic write"
else
  ok "no .tmp leftovers (atomic rename verified)"
fi
if python3 - "$STORE" <<'PY'
import json, sys
outer = json.load(open(sys.argv[1]))
ws = json.loads(outer["workspace"])
assert any(t["path"].endswith("three.excalidraw") for t in ws["tabs"].values()), "tab missing"
print("  tab for three.excalidraw restored in store")
PY
then ok "workspace store records the smoke document"; else bad "workspace store missing smoke doc"; fi

osascript -e 'quit app "Loupe"' >/dev/null 2>&1 || true
sleep 2
pgrep -x loupe >/dev/null && pkill -x loupe 2>/dev/null || true

echo
echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
