#!/bin/sh
# ./build.sh [VERSION] → build/release/*.deb
set -e
cd "$(dirname "$0")"
go mod download
exec bash "$(go list -m -f '{{.Dir}}' github.com/dhruv4023/ReviewDock/core)/scripts/build.sh" "$@"
