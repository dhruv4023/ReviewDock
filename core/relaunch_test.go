//go:build !windows

package core

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/dhruv4023/ReviewDock/core/testutil"
)

func TestStartAfterExit_WaitsForOldProcess(t *testing.T) {
	dir := t.TempDir()
	marker := filepath.Join(dir, "started")
	exe := filepath.Join(dir, "new version") // space must survive quoting
	testutil.ExpectedNoError(t, os.WriteFile(exe, []byte("#!/bin/sh\ntouch '"+marker+"'\n"), 0o755))

	old := exec.Command("sleep", "0.8")
	testutil.ExpectedNoError(t, old.Start())
	testutil.ExpectedNoError(t, startAfterExit(old.Process.Pid, exe))

	time.Sleep(400 * time.Millisecond)
	_, err := os.Stat(marker)
	testutil.ExpectedTrue(t, os.IsNotExist(err), "new version started before the old one exited")

	// old is deliberately not waited for yet, so it stays a zombie.
	defer func() { _ = old.Wait() }()
	for range 50 {
		if _, err = os.Stat(marker); err == nil {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatal("new version was not started")
}

func TestParseMeta(t *testing.T) {
	_, err := ParseMeta([]byte(`{"id":"my-app","name":"My App","owner":"o","repo":"r"}`))
	testutil.ExpectedNoError(t, err)
	for _, bad := range []string{`{`, `{"id":"My App","name":"x","owner":"o","repo":"r"}`, `{"id":"my-app"}`} {
		_, err := ParseMeta([]byte(bad))
		testutil.ExpectedError(t, err, bad)
	}
}
