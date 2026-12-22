#!/bin/bash
# run in your own copy: commit, take in everyone else's finished work, check it loads and draws, then hand yours in to main.
#   tools/deliver.sh "what changed"
set -e; cd "$(dirname "$0")/.."; b=$(git rev-parse --abbrev-ref HEAD); [ "$b" != main ] || { echo "run this in your own copy"; exit 1; }
git add -A; git commit -qm "${1:-work}" || true
exec 8>/tmp/deliver.lock; flock -w 900 8
git merge -q --no-edit main || { echo "CONFLICT with main: fix the files listed by 'git status', git add, git commit, then run this again"; exit 2; }
python3 build.py build/index.html
PRIO=0 tools/locked.sh timeout 200 node tools/shoot.js build/index.html shots/smoke start,rest --dpr 0.75 --wait 200 > /tmp/smoke-$b.txt 2>&1 || { cat /tmp/smoke-$b.txt; echo "SMOKE FAILED: not handed in"; exit 3; }
grep -v "GPU stall" /tmp/smoke-$b.txt | grep -i -E "pageerror|SHADER|ERROR:|THREE\.WebGLProgram|TypeError|ReferenceError" && { echo "SMOKE FOUND ERRORS: not handed in"; exit 4; }
main=$(git worktree list | head -1 | awk '{print $1}'); cd "$main"; git merge -q --no-edit "$b"; python3 build.py > /dev/null; echo "handed in to main: $(git log --oneline -1)"
