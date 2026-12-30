//go:build !windows

package core

import (
	"os"
	"os/exec"
	"strconv"
	"syscall"

	"github.com/dhruv4023/ReviewDock/core/update"
)

// relaunchScript waits (at most 60 s) for the old process, which holds the
// single-instance lock, and then becomes the new version. A zombie counts as
// exited: some launchers never collect their children.
const relaunchScript = `i=0
while kill -0 "$1" 2>/dev/null && ! grep -qs '^State:.Z' "/proc/$1/status"; do
  i=$((i+1)); [ "$i" -gt 300 ] && exit 1
  sleep 0.2
done
exec "$2"`

func relaunchAfterExit() error {
	exe, err := update.InstalledExecutable()
	if err != nil {
		return err
	}
	return startAfterExit(os.Getpid(), exe)
}

func startAfterExit(pid int, exe string) error {
	cmd := exec.Command("/bin/sh", "-c", relaunchScript, "relaunch", strconv.Itoa(pid), exe)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	if err := cmd.Start(); err != nil {
		return err
	}
	return cmd.Process.Release()
}
