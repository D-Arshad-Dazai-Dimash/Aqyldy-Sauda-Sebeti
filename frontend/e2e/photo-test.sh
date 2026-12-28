#!/bin/bash
# Runs on a GitHub Mac from frontend/. Usage: photo-test.sh <path to .app> <label>
# Prints the results as annotations, so they are visible on the run page.
APP="$1"; LABEL="$2"
export APP_ID; APP_ID=$(/usr/libexec/PlistBuddy -c "Print CFBundleIdentifier" "$APP/Info.plist")
REPORTS="$HOME/Library/Logs/DiagnosticReports"
failed=0

note() { echo "::$1 title=$LABEL::$(printf '%s' "$2" | cut -c1-900 | head -c 3500 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"; }

npx react-native bundle --platform ios --dev false --entry-file e2e/photo.index.js \
  --bundle-output "$APP/main.jsbundle" --assets-dest "$APP" > bundle.log 2>&1 \
  || { note error "$(tail -20 bundle.log)"; exit 1; }

xcrun simctl uninstall booted "$APP_ID"
xcrun simctl install booted "$APP" || exit 1
xcrun simctl privacy booted grant camera "$APP_ID"

run() { # name, flow, maestro args...
  local name="$1" flow="$2"; shift 2
  rm -f "$REPORTS"/frontend*.ips
  xcrun simctl terminate booted "$APP_ID" 2>/dev/null
  xcrun simctl launch booted "$APP_ID"; sleep 6
  if maestro test -e APP_ID="$APP_ID" "$@" "$flow" > maestro.log 2>&1; then
    note notice "$name: OK"
  else
    failed=1
    xcrun simctl io booted screenshot "e2e-$LABEL-$name.png" >/dev/null 2>&1
    sleep 5
    local crash; crash=$(ls "$REPORTS"/frontend*.ips 2>/dev/null | head -1)
    note error "$name: FAILED, crash report: ${crash:-none}
$(grep -vE '^\s*$' maestro.log | tail -12)
$(maestro hierarchy 2>/dev/null | grep -oE '(JOURNAL|Cancel|Private Access|Photos)[^"]*' | sort -u | head -8)
$(xcrun simctl spawn booted log show --last 90s --style compact --predicate 'process == "frontend" OR process CONTAINS "PhotosPicker" OR process CONTAINS "photospicker"' 2>/dev/null | grep -iE 'attempt to present|present|picker|terminat|crash|interrupt' | cut -c1-260 | tail -14)
$( [ -n "$crash" ] && tail -n +2 "$crash" | python3 -c '
import json,sys
d=json.load(sys.stdin)
print(d.get("exception"), d.get("termination"), d.get("asi"))
img=d["usedImages"]
bt=d.get("lastExceptionBacktrace") or d["threads"][d["faultingThread"]]["frames"]
for f in bt[:18]: print(img[f["imageIndex"]].get("name"), f.get("symbol"))')"
  fi
}

for index in 0 1 3 5 0 1; do run "photo-$index" e2e/pick.yaml -e INDEX=$index; done
[ "$LABEL" = old ] || run cancel-and-camera e2e/cancel.yaml
exit $failed
