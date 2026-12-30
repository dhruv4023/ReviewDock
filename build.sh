#!/bin/sh
# ./build.sh [VERSION] → build/release/*.deb
# Install it with: sudo apt install ./build/release/*.deb
set -e
cd "$(dirname "$0")"
exec bash core/scripts/build.sh "$@"
