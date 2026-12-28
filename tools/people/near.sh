#!/bin/bash
# the near pass over the shapes of make.sh: hands, heads, hair and collars for people one stands next to   ->   src/people-mesh.js   (about a minute, one process)
set -e; cd "$(dirname "$0")"; gcc -O3 -ffast-math -w -o /tmp/forge-near forge.c -lm
nice -n 10 /tmp/forge-near /tmp/people-near.bin x near; nice -n 10 node near.js /tmp/people-near.bin ../../src/people-mesh.js
