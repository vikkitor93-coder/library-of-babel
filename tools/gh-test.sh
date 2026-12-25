#!/bin/sh
# the full tests on GitHub for one commit: see gh-test.py
exec python3 "$(dirname "$(readlink -f "$0")")/gh-test.py" "$@"
