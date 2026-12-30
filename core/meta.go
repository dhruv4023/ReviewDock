package core

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
)

// Meta is the content of an application's app.json. The same file drives the
// Go runtime, scripts/build.sh and the release workflow.
type Meta struct {
	ID          string `json:"id"`   // binary, package, config dir and asset name
	Name        string `json:"name"` // window title and menu entry
	Description string `json:"description"`
	Owner       string `json:"owner"` // GitHub owner publishing the releases
	Repo        string `json:"repo"`  // GitHub repository publishing the releases
}

// The id is used as a Debian package name, so it follows the same rules.
var validID = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]+$`)

// ParseMeta reads and validates app.json.
func ParseMeta(data []byte) (Meta, error) {
	var m Meta
	if err := json.Unmarshal(data, &m); err != nil {
		return m, fmt.Errorf("app.json: %w", err)
	}
	if !validID.MatchString(m.ID) {
		return m, fmt.Errorf("app.json: invalid id %q (use lowercase letters, digits, '-' and '.')", m.ID)
	}
	if m.Name == "" || m.Owner == "" || m.Repo == "" {
		return m, errors.New("app.json: name, owner and repo are required")
	}
	return m, nil
}
