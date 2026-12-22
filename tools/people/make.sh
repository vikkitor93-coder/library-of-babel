#!/bin/bash
# sculpt, drape and pack the people:  tools/people/make.sh   ->  src/people-mesh.js   (about a minute, one process)
set -e; cd "$(dirname "$0")"; gcc -O3 -march=native -ffast-math -w -o /tmp/forge forge.c -lm
nice -n 10 /tmp/forge /tmp/people.bin /tmp/forge.ppm; python3 pack.py /tmp/people.bin ../../src/people-mesh.js
