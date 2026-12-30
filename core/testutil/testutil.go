// Package testutil contains small assertion helpers for tests.
package testutil

import (
	"bytes"
	"strings"
	"testing"
)

func fail(t *testing.T, msg []string, format string, args ...any) {
	t.Helper()
	if len(msg) > 0 {
		t.Log(strings.Join(msg, " "))
	}
	t.Fatalf(format, args...)
}

func ExpectedEqual[T comparable](t *testing.T, got, want T, msg ...string) {
	t.Helper()
	if got != want {
		fail(t, msg, "got %v, want %v", got, want)
	}
}

func ExpectedNotEqual[T comparable](t *testing.T, got, notWant T, msg ...string) {
	t.Helper()
	if got == notWant {
		fail(t, msg, "got unexpected value %v", got)
	}
}

func ExpectedTrue(t *testing.T, ok bool, msg ...string) {
	t.Helper()
	if !ok {
		fail(t, msg, "expected condition to be true")
	}
}

func ExpectedNoError(t *testing.T, err error, msg ...string) {
	t.Helper()
	if err != nil {
		fail(t, msg, "unexpected error: %v", err)
	}
}

func ExpectedError(t *testing.T, err error, msg ...string) {
	t.Helper()
	if err == nil {
		fail(t, msg, "expected an error")
	}
}

func ExpectedErrorContains(t *testing.T, err error, want string) {
	t.Helper()
	if err == nil || !strings.Contains(err.Error(), want) {
		t.Fatalf("got error %v, want it to contain %q", err, want)
	}
}

func ExpectedLen[T any](t *testing.T, got []T, want int) {
	t.Helper()
	if len(got) != want {
		t.Fatalf("got length %d, want %d", len(got), want)
	}
}

func ExpectedBytesEqual(t *testing.T, got, want []byte) {
	t.Helper()
	if !bytes.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}
