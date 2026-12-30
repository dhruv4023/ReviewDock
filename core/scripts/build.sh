#!/usr/bin/env bash
# Builds a core-based Wails app and packages it for Linux.
#
#   build.sh [VERSION]      run from the app's root (app.json, icon.png)
#
# VERSION is X.Y.Z, optionally with a "v" prefix; without it a "dev" build is
# made. The result is a single .deb in build/release/.
set -euo pipefail
umask 022 # package files must not be group-writable

version="${1:-dev}"; version="${version#v}"
if [[ "$version" != dev && ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Version must be X.Y.Z (or vX.Y.Z), got '$1'" >&2; exit 1
fi
[[ -f app.json && -f icon.png ]] || { echo "Run this from the app's root (app.json and icon.png needed)" >&2; exit 1; }

meta() { node -p "const v = require('$PWD/app.json')['$1'] ?? ''; Array.isArray(v) ? v.map(d => ', ' + d).join('') : v"; }
id="$(meta id)"; name="$(meta name)"; description="$(meta description)"
arch="$(go env GOARCH)"
buildinfo="github.com/dhruv4023/ReviewDock/core/buildinfo"

mkdir -p build && cp icon.png build/appicon.png
wails build -tags webkit2_41 -o "$id" -ldflags "-X $buildinfo.Version=$version"

out="build/release"; rm -rf "$out"; mkdir -p "$out"
deb="$out/$id-linux-$arch-$version.deb"

root="$(mktemp -d)"; trap 'rm -rf "$root"' EXIT; chmod 755 "$root"
install -Dm 755 "build/bin/$id" "$root/usr/bin/$id"
install -Dm 644 icon.png "$root/usr/share/icons/hicolor/256x256/apps/$id.png"
mkdir -p "$root/usr/share/applications" "$root/DEBIAN"
cat > "$root/usr/share/applications/$id.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=$name
Comment=$description
Exec=/usr/bin/$id
Icon=$id
Categories=$(meta categories)
StartupWMClass=$id
EOF
deb_version="$version"; [[ "$version" == dev ]] && deb_version="0.0.0~dev"
recommends="$(meta recommends)"
cat > "$root/DEBIAN/control" <<EOF
Package: $id
Version: $deb_version
Architecture: $arch
Maintainer: $(meta maintainer)
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Depends: libgtk-3-0, libwebkit2gtk-4.1-0, pkexec | policykit-1$(meta depends)
${recommends:+Recommends: ${recommends#, }
}Section: utils
Priority: optional
Description: $description
EOF
dpkg-deb --root-owner-group --build "$root" "$deb" >/dev/null
rm "build/bin/$id" # only the package is a deliverable
echo "Built $deb"
