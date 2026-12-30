// Command new-app creates a ready-to-build application on top of core.
//
//	go run github.com/dhruv4023/ReviewDock/core/cmd/new-app@latest \
//	    -id my-app -name "My App" -repo owner/my-app
package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"text/template"

	"github.com/dhruv4023/ReviewDock/core"
)

//go:embed all:template
var files embed.FS

type data struct {
	ID, Name, Owner, Repo string
	Core                  string // local path of core, or "" for the published module
}

func main() {
	var d data
	var repo, dir string
	flag.StringVar(&d.ID, "id", "", "app id: binary, package and config directory name")
	flag.StringVar(&d.Name, "name", "", "display name")
	flag.StringVar(&repo, "repo", "", "GitHub repository publishing releases (owner/name)")
	flag.StringVar(&dir, "dir", "", "target directory (default: ./<id>)")
	flag.StringVar(&d.Core, "core", "", "use a local checkout of core instead of the published module")
	flag.Parse()

	d.Owner, d.Repo, _ = strings.Cut(repo, "/")
	if dir == "" {
		dir = d.ID
	}
	if err := generate(dir, d); err != nil {
		fmt.Fprintln(os.Stderr, "new-app:", err)
		os.Exit(1)
	}
	fmt.Printf("Created %s. Next:\n\n  cd %s\n  go mod tidy\n  ./build.sh        # or: wails dev -tags webkit2_41\n", dir, dir)
}

func generate(dir string, d data) error {
	if d.Core != "" {
		abs, err := filepath.Abs(d.Core)
		if err != nil {
			return err
		}
		d.Core = abs
	}
	if entries, err := os.ReadDir(dir); err == nil && len(entries) > 0 {
		return fmt.Errorf("%s already exists and is not empty", dir)
	}

	root, err := fs.Sub(files, "template")
	if err != nil {
		return err
	}
	out := map[string][]byte{}
	err = fs.WalkDir(root, ".", func(path string, e fs.DirEntry, err error) error {
		if err != nil || e.IsDir() {
			return err
		}
		content, err := fs.ReadFile(root, path)
		if err != nil {
			return err
		}
		if name, ok := strings.CutSuffix(path, ".tmpl"); ok {
			path = name
			t, err := template.New(path).Funcs(template.FuncMap{"json": toJSON}).Parse(string(content))
			if err != nil {
				return err
			}
			var b bytes.Buffer
			if err := t.Execute(&b, d); err != nil {
				return err
			}
			content = b.Bytes()
		}
		out[path] = content
		return nil
	})
	if err != nil {
		return err
	}
	// Reject bad input before anything is written.
	if _, err := core.ParseMeta(out["app.json"]); err != nil {
		return err
	}

	for path, content := range out {
		target := filepath.Join(dir, path)
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		mode := os.FileMode(0o644)
		if strings.HasSuffix(path, ".sh") {
			mode = 0o755
		}
		if err := os.WriteFile(target, content, mode); err != nil {
			return err
		}
	}
	return nil
}

func toJSON(v string) (string, error) {
	b, err := json.Marshal(v)
	return string(b), err
}
