#!/bin/sh
# Usage : dev/deploy.sh "message"  — test rapide, cache SW +1, commit, push, copie sans PWA pour l'artifact (../m8)
set -e; cd "$(dirname "$0")/.."
P=8800; (python3 -m http.server $P >/dev/null 2>&1 &); sleep 1
python3 dev/smoke.py $P 2>&1 | grep -v "proxy\|fonts\|llowed\|README\|If a host"
n=$(grep -o "tracker-v[0-9]*" sw.js | head -1 | tr -dc 0-9); sed -i "s/tracker-v$n/tracker-v$((n+1))/" sw.js
git add -A; git commit -qm "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01MAppfJosv7q7o7uxHqsLib"; git -c push.negotiate=true push -q origin main
mkdir -p ../m8; cp *.js ../m8/ 2>/dev/null; rm -f ../m8/sw.js
python3 - <<'PY'
import re;s=open('index.html').read()
s=re.sub(r'<link rel="(manifest|apple-touch-icon|icon)"[^>]*>','',s)
s=re.sub(r"<script>try\{if\('serviceWorker'.*?</script>","",s)
open('../m8/index.html','w').write(s)
PY
echo "v$((n+1)) poussé"; pkill -f "http.server $P" || true
