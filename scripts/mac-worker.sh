#!/bin/bash
set -eu
label=com.xhandler.render-worker
domain="gui/$(id -u)"
plist="$HOME/Library/LaunchAgents/$label.plist"
if [ "$1" = stop ]; then
  launchctl bootout "$domain/$label" 2>/dev/null || true
  rm -f "$plist" "$plist.disabled"
  exit 0
fi
test -f "$HOME/.x-handler-worker/device.json" || { echo "Run npm run pair first."; exit 1; }
mkdir -p "$HOME/Library/LaunchAgents"
node - "$plist" "$label" <<'JS'
const fs = require("node:fs");
const path = require("node:path");
const escape = s => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const [file, label] = process.argv.slice(2);
fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>${escape(process.execPath)}</string><string>${escape(path.resolve("worker.cjs"))}</string></array>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
<key>ThrottleInterval</key><integer>60</integer>
</dict></plist>`);
JS
launchctl bootout "$domain/$label" 2>/dev/null || true
launchctl bootstrap "$domain" "$plist"
