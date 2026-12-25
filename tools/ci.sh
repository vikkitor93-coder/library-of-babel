#!/bin/bash
# The GitHub test runs, read through the public API (no sign-in): tools/ci.sh [run number]; without one, the newest run on test-fast.
R=https://api.github.com/repos/vikkitor93-coder/library-of-babel
J=$(mktemp) && trap 'rm -f "${J:?}"' EXIT
run=${1:-$(curl -s "$R/actions/runs?branch=test-fast&per_page=1" | python3 -I -c 'import json,sys; r=json.load(sys.stdin)["workflow_runs"]; print(r[0]["id"] if r else "")')}
[ -n "$run" ] || { echo "no run found"; exit 1; }
echo "https://github.com/vikkitor93-coder/library-of-babel/actions/runs/$run"
curl -s "$R/actions/runs/$run/jobs?per_page=30" > "$J"
python3 -I - "$R" "$J" <<'P'
import json,sys,urllib.request,datetime as D
J=json.load(open(sys.argv[2]))['jobs']
t=lambda s:D.datetime.fromisoformat(s.replace('Z','+00:00'))
for j in sorted(J,key=lambda j:int(j['name'].split('(')[1][:-1])):
    print(j['name'],j['status'],j['conclusion'],'%ds'%(t(j['completed_at'])-t(j['started_at'])).total_seconds() if j['completed_at'] else '')
    if j['status']=='completed':
        for a in json.load(urllib.request.urlopen(sys.argv[1]+'/check-runs/%d/annotations'%j['id'])):
            if a.get('title')=='' or a['annotation_level']=='warning': continue
            print('   [%s] %s: %s'%(a['annotation_level'],a['title'],a['message'].replace('\n','\n       ')[:900]))
P
