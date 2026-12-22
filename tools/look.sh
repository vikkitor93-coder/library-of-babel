#!/bin/bash
# build this copy and take pictures:  tools/look.sh view[,view...] [shoot options]   ->  shots/now/<view>.png and a contact sheet shots/now/_sheet.jpg
cd "$(dirname "$0")/.."; python3 build.py build/index.html || exit 1
v=$1; shift; mkdir -p shots/now; rm -f shots/now/*.png
tools/locked.sh timeout 240 node tools/shoot.js build/index.html shots/now "$v" "$@" --dpr 1.5 2>&1 | grep -v "GPU stall" ; python3 tools/sheet.py shots/now/_sheet.jpg 1000 $(for n in ${v//,/ }; do echo shots/now/$n.png; done)
