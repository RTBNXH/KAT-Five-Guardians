#!/bin/sh
# Double-click in Finder to run the status script.
cd "$(dirname "$0")"
exec ./status-kat-node.sh "$@"
