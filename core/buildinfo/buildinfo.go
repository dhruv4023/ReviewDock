// Package buildinfo holds values injected at build time by scripts/build.sh.
package buildinfo

// Version is the release version without a "v" prefix, or "dev" for local builds.
var Version = "dev"

// IsDev reports whether this is a local, unversioned build.
func IsDev() bool { return Version == "dev" }
