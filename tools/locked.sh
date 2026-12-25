#!/bin/bash
# One queue for the whole machine (2 CPU cores are shared by everyone), with lanes. First come first served; hand-ins (PRIO=0) go first.
#   tools/locked.sh <command...>
#   solo   a test that measures time: waits for an empty machine and runs alone; nothing that came after it goes past it
#   shared a page test that measures no time: one for each core side by side
#   pic    pictures: one at a time, takes one core's place
# The lane comes from LANE=solo|shared|pic, else from the test's line in tools/tests.txt; a command not found there runs solo.
# Old copies of this script (worktrees that have not merged yet) still work: they see $Q/run taken while anything here runs.
Q=${LOCK_Q:-/tmp/testq}; OLDPIC=${LOCK_OLDPIC:-/tmp/renderq}; SLOTS=${LOCK_SLOTS:-$(nproc)}; HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$Q/active" "$OLDPIC"; kind=$LANE
if [ -z "$kind" ]; then
  case "$*" in *shoot.js*|*shots*) kind=pic ;; *)
    t=$(grep -oE 'test/[A-Za-z0-9_-]+\.js' <<<"$*" | head -1); kind=
    [ -n "$t" ] && kind=$(awk -v t="$t" '!/^#/ && index($0, t) { if ($2 == "solo") s = 1; else if ($2 == "shared") h = 1 } END { if (s) print "solo"; else if (h) print "shared" }' "$HERE/tests.txt" 2>/dev/null) ;;
  esac
fi
kind=${kind:-solo}
me="${PRIO:-1}-$(date +%s%N)-$$"; echo "$kind" > "$Q/.new-$$"; mv "$Q/.new-$$" "$Q/$me"; t0=$SECONDS

alive() { [ -n "$1" ] && kill -0 "$1" 2>/dev/null; }
leave() {   # give back the place, and leave $Q/run held by another runner if there is one
  exec 7>"$Q.mutex"; flock 7
  rm -f "${Q:?}/active/$$" "${Q:?}/${me:?}"
  [ "$(cat $OLDPIC/run 2>/dev/null)" = "$$" ] && rm -f "${OLDPIC:?}/run"
  if [ "$(cat $Q/run 2>/dev/null)" = "$$" ]; then
    next=; for f in "$Q"/active/*; do p=${f##*/}; alive "$p" && { next=$p; break; }; done
    if [ -n "$next" ]; then echo "$next" > "$Q/run"; else rm -f "${Q:?}/run"; fi
  fi
  exec 7>&-
}
trap leave EXIT; trap 'exit 130' INT; trap 'exit 143' TERM

while :; do
  exec 7>"$Q.mutex"; flock 7; go=
  for f in "$Q"/active/*; do [ -e "$f" ] && ! alive "${f##*/}" && rm -f "${f:?}"; done
  run=$(cat $Q/run 2>/dev/null); old=
  if [ -n "$run" ]; then if ! alive "$run"; then rm -f "${Q:?}/run"; elif [ ! -e "$Q/active/$run" ]; then old=1; fi; fi
  if [ -z "$old" ]; then
    n=0; solo=0; pic=0
    for f in "$Q"/active/*; do [ -e "$f" ] || continue; n=$((n+1)); case $(cat "$f") in solo) solo=1 ;; pic) pic=1 ;; esac; done
    p=$(cat $OLDPIC/run 2>/dev/null); if alive "$p" && [ ! -e "$Q/active/$p" ]; then pic=1; n=$((n+1)); fi
    for f in $(ls $Q | grep '^[01]-' | sort); do
      alive "${f##*-}" || { rm -f "${Q:?}/${f:?}"; continue; }
      k=$(cat "$Q/$f" 2>/dev/null); can=
      case $k in
        shared) [ $solo = 0 ] && [ $n -lt $SLOTS ] && can=1 ;;
        pic) [ $solo = 0 ] && [ $pic = 0 ] && [ $n -lt $SLOTS ] && can=1 ;;
        *) [ $n = 0 ] && can=1 ;;                    # solo, or an old waiter (an empty file), which wants the machine to itself
      esac
      if [ "$f" = "$me" ]; then [ -n "$can" ] && go=1; break; fi
      if [ -n "$can" ]; then n=$((n+1)); case $k in shared) ;; pic) pic=1 ;; *) break ;; esac    # that one goes first: its place is counted as taken
      elif [ "$k" != shared ] && [ "$k" != pic ]; then break; fi
    done
  fi
  if [ -n "$go" ]; then
    echo "$kind" > "$Q/active/$$"; rm -f "${Q:?}/${me:?}"; alive "$(cat $Q/run 2>/dev/null)" || echo $$ > "$Q/run"
    [ $kind = pic ] && echo $$ > $OLDPIC/run
    exec 7>&-; break
  fi
  exec 7>&-; [ $((SECONDS - t0)) -gt ${LOCK_WAIT:-1500} ] && { echo "render queue timeout"; exit 75; }; sleep 0.4
done
RENDER_LOCKED=1 "$@"
