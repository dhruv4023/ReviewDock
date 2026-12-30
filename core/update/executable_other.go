//go:build !linux

package update

import "os"

// InstalledExecutable is the program to start after an update.
func InstalledExecutable() (string, error) { return os.Executable() }
