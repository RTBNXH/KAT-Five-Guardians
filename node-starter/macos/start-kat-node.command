#!/bin/sh
# Double-click in Finder to run the start script.
cd "$(dirname "$0")"
exec ./start-kat-node.sh "$@"
