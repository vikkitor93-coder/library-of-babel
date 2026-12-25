#!/bin/sh
# quick <range> | full | status. See check.py.
exec python3 "$(dirname "$(readlink -f "$0")")/check.py" "$@"
