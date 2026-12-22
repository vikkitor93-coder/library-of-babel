#!/bin/bash
# Bakes the light of the default template into src/art-gi.js.   bake/run.sh [--preview]     (preview: about 15 s, full: a few minutes)
set -e; cd "$(dirname "$0")"; mkdir -p out
node export.js
[ out/bake -nt bake.c ] || gcc -O3 -march=native -ffast-math -o out/bake bake.c -lm
nice -n 10 ./out/bake out "$@"
node pack.js
./out/bake out --view && python3 check.py
