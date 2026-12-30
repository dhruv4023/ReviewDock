package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/dhruv4023/ReviewDock/core"
	"github.com/dhruv4023/ReviewDock/core/testutil"
)

func TestGenerate(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "demo")
	d := data{ID: "demo-app", Name: `Demo "App"`, Owner: "me", Repo: "demo"}
	testutil.ExpectedNoError(t, generate(dir, d))

	raw, err := os.ReadFile(filepath.Join(dir, "app.json"))
	testutil.ExpectedNoError(t, err)
	meta, err := core.ParseMeta(raw)
	testutil.ExpectedNoError(t, err)
	testutil.ExpectedEqual(t, meta.Name, d.Name)

	mod, err := os.ReadFile(filepath.Join(dir, "go.mod"))
	testutil.ExpectedNoError(t, err)
	testutil.ExpectedTrue(t, !strings.Contains(string(mod), "replace"))

	testutil.ExpectedErrorContains(t, generate(dir, d), "not empty")
}

func TestGenerate_InvalidWritesNothing(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "demo")
	testutil.ExpectedError(t, generate(dir, data{ID: "Bad ID", Name: "x", Owner: "o", Repo: "r"}))
	_, err := os.Stat(dir)
	testutil.ExpectedTrue(t, os.IsNotExist(err))
}
