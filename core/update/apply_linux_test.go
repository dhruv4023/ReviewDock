//go:build linux

package update

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"testing"

	"github.com/dhruv4023/ReviewDock/core/testutil"
)

func stageDeb(t *testing.T, content string) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "staged dir")
	testutil.ExpectedNoError(t, os.Mkdir(dir, 0o755))
	deb := filepath.Join(dir, "app.deb")
	testutil.ExpectedNoError(t, os.WriteFile(deb, []byte(content), 0o644))
	return deb
}

func stubCommand(t *testing.T, f func(name string, args ...string) ([]byte, error)) {
	t.Helper()
	old := runCommand
	t.Cleanup(func() { runCommand = old })
	runCommand = f
}

func TestApply_InstallsWithApt(t *testing.T) {
	var got []string
	stubCommand(t, func(name string, args ...string) ([]byte, error) {
		got = append([]string{name}, args...)
		return nil, nil
	})
	deb := stageDeb(t, "x")

	testutil.ExpectedNoError(t, Apply(deb))
	testutil.ExpectedTrue(t, slices.Equal(got, []string{"pkexec", "apt-get", "install", "-y", deb}))
	_, err := os.Stat(filepath.Dir(deb))
	testutil.ExpectedTrue(t, os.IsNotExist(err), "staged directory must be removed")
}

func TestApply_NotAuthorized(t *testing.T) {
	stubCommand(t, func(string, ...string) ([]byte, error) {
		return exec.Command("sh", "-c", "exit 126").CombinedOutput()
	})
	testutil.ExpectedErrorContains(t, Apply(stageDeb(t, "x")), "not authorized")
}

func TestApply_MissingOrEmpty(t *testing.T) {
	testutil.ExpectedTrue(t, errors.Is(Apply(filepath.Join(t.TempDir(), "missing.deb")), ErrUpdateNotReady))
	testutil.ExpectedTrue(t, errors.Is(Apply(stageDeb(t, "")), ErrUpdateNotReady))
}
