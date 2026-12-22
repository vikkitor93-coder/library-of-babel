#!/bin/bash
# two queues, one job each (2 CPU cores are shared by everyone): pictures, and long test runs. First come first served; hand-ins (PRIO=0) go first.
#   tools/locked.sh <command...>
Q=/tmp/renderq; case "$*" in *shoot.js*|*shots*) ;; *test/*|*.js*) Q=/tmp/testq;; esac; mkdir -p $Q; me="${PRIO:-1}-$(date +%s%N)-$$"; touch "$Q/$me"; t0=$SECONDS
while :; do
  exec 7>$Q.mutex; flock 7; first=
  run=$(cat $Q/run 2>/dev/null); if [ -n "$run" ] && ! kill -0 "$run" 2>/dev/null; then rm -f $Q/run; run=; fi
  for f in $(ls $Q | grep '^[01]-' | sort); do if kill -0 "${f##*-}" 2>/dev/null; then first=$f; break; else rm -f "$Q/$f"; fi; done
  if [ -z "$run" ] && [ "$first" = "$me" ]; then echo $$ > $Q/run; rm -f "$Q/$me"; exec 7>&-; break; fi
  exec 7>&-; [ $((SECONDS - t0)) -gt 1500 ] && { rm -f "$Q/$me"; echo "render queue timeout"; exit 75; }; sleep 0.4
done
trap '[ "$(cat $Q/run 2>/dev/null)" = "$$" ] && rm -f $Q/run' EXIT
RENDER_LOCKED=1 "$@"
