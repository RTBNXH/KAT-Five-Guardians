#!/bin/sh
# Double-click in Finder to run the logs script.
cd "$(dirname "$0")"
exec ./logs-kat-node.sh "$@"
