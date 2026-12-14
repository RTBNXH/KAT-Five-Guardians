#!/bin/sh
# Double-click in Finder to run the stop script.
cd "$(dirname "$0")"
exec ./stop-kat-node.sh "$@"
