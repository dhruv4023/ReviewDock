//go:build windows

package core

import "errors"

// On Windows the installer restarts the app; see PlatformNeedsQuitAfterApply.
func relaunchAfterExit() error { return errors.New("please start the application again") }
