//go:build linux

package update

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/dhruv4023/ReviewDock/core/logger"
)

// runCommand is replaced in tests.
var runCommand = func(name string, args ...string) ([]byte, error) {
	return exec.Command(name, args...).CombinedOutput()
}

// Apply installs the staged .deb with apt. pkexec shows the desktop's own
// password prompt, so the app never handles credentials. It blocks until the
// installation has finished.
func Apply(stagedPath string) error {
	info, err := os.Stat(stagedPath)
	if err != nil {
		return fmt.Errorf("%w: cannot access staged package %s: %v", ErrUpdateNotReady, stagedPath, err)
	}
	if !info.Mode().IsRegular() || info.Size() == 0 {
		return fmt.Errorf("%w: staged package must be a non-empty regular file", ErrUpdateNotReady)
	}

	logger.Infof("Installing package %s", stagedPath)
	out, err := runCommand("pkexec", "apt-get", "install", "-y", stagedPath)
	if err == nil {
		_ = os.RemoveAll(filepath.Dir(stagedPath))
		return nil
	}

	var exit *exec.ExitError
	if errors.As(err, &exit) && (exit.ExitCode() == 126 || exit.ExitCode() == 127) {
		return errors.New("installation was not authorized")
	}
	logger.Errorf("apt-get failed: %v\n%s", err, out)
	return fmt.Errorf("package installation failed: %w", err)
}

// PlatformNeedsQuitAfterApply reports whether the application must quit
// immediately after Apply. dpkg replaces the file while the running process
// keeps the old one, so the user may restart at their convenience.
func PlatformNeedsQuitAfterApply() bool { return false }

// InstalledExecutable is the program to start after an update. It can differ
// from the running one, e.g. when a local build updated to the package.
func InstalledExecutable() (string, error) { return "/usr/bin/" + cfg.AppID, nil }
