package skillgen

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// Layout of the published skill store (under the app data dir):
//
//	<base>/versions/<version>/<skill-name>/SKILL.md ...
//	<base>/current -> versions/<version>/<skill-name>   (symlink, swapped atomically)
//
// Agent-facing targets (e.g. ~/.claude/skills/<skill-name>) are real
// directories holding a copy of the current version, not symlinks into
// <base>. Agents often run sandboxed with access to ~/.claude but not to the
// app data dir (~/.config), where a symlink would dangle. A copy is marked
// with ManagedMarker so review-dock only ever replaces directories it owns.

// PublishResult describes what Publish did.
type PublishResult struct {
	VersionDir string   `json:"version_dir"`
	Current    string   `json:"current"`
	Changed    bool     `json:"changed"` // false = this version was already current
	Targets    []string `json:"targets"` // agent-facing links in place
	Warnings   []string `json:"warnings"`
	Pruned     []string `json:"pruned"`
}

// CurrentVersion returns the version that <base>/current points to ("" if none).
func CurrentVersion(base string) string {
	b, err := os.ReadFile(filepath.Join(base, "current", "metadata.json"))
	if err != nil {
		return ""
	}
	var m metaDoc
	if json.Unmarshal(b, &m) != nil {
		return ""
	}
	return m.Version
}

// CurrentDir returns the resolved directory of the current version.
func CurrentDir(base string) string {
	p, err := filepath.EvalSymlinks(filepath.Join(base, "current"))
	if err != nil {
		return ""
	}
	return p
}

// Publish writes out (already validated) as a new immutable version and
// atomically points <base>/current at it. If anything fails before the swap,
// the previous version stays current.
func Publish(base, skillName string, out Output, targets []string, keep int) (PublishResult, error) {
	res := PublishResult{Current: filepath.Join(base, "current")}
	if errs := Validate(out); len(errs) > 0 {
		return res, fmt.Errorf("refusing to publish invalid skill: %s", strings.Join(errs, "; "))
	}
	versions := filepath.Join(base, "versions")
	if err := os.MkdirAll(versions, 0o755); err != nil {
		return res, err
	}
	finalVersion := filepath.Join(versions, out.Version)
	res.VersionDir = filepath.Join(finalVersion, skillName)

	if !sameContent(res.VersionDir, out) {
		tmp, err := os.MkdirTemp(versions, ".tmp-"+out.Version+"-")
		if err != nil {
			return res, err
		}
		cleanup := true
		defer func() {
			if cleanup {
				os.RemoveAll(tmp)
			}
		}()
		for _, f := range out.Files {
			if err := writeFileSync(filepath.Join(tmp, skillName, filepath.FromSlash(f.Path)), f.Content); err != nil {
				return res, err
			}
		}
		// A stale/corrupt dir with the same version name is replaced.
		if err := os.RemoveAll(finalVersion); err != nil {
			return res, err
		}
		if err := os.Rename(tmp, finalVersion); err != nil {
			return res, err
		}
		cleanup = false
		syncDir(versions)
	}

	rel := filepath.Join("versions", out.Version, skillName)
	if old, _ := os.Readlink(res.Current); old != rel {
		if err := atomicSymlink(rel, res.Current); err != nil {
			return res, fmt.Errorf("switch current version: %w", err)
		}
		res.Changed = true
	}

	for _, t := range targets {
		link, warn, err := installTarget(t, skillName, base, out)
		if err != nil {
			res.Warnings = append(res.Warnings, err.Error())
			continue
		}
		if warn != "" {
			res.Warnings = append(res.Warnings, warn)
		}
		if link != "" {
			res.Targets = append(res.Targets, link)
		}
	}
	res.Pruned = prune(versions, out.Version, keep)
	return res, nil
}

func sameContent(dir string, out Output) bool {
	for _, f := range out.Files {
		b, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(f.Path)))
		if err != nil || string(b) != string(f.Content) {
			return false
		}
	}
	return true
}

func writeFileSync(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	if _, err := f.Write(data); err != nil {
		f.Close()
		return err
	}
	if err := f.Sync(); err != nil {
		f.Close()
		return err
	}
	return f.Close()
}

func syncDir(dir string) {
	if d, err := os.Open(dir); err == nil {
		d.Sync()
		d.Close()
	}
}

// atomicSymlink creates/replaces link -> target via rename (atomic on POSIX).
func atomicSymlink(target, link string) error {
	tmp := link + ".tmp"
	os.Remove(tmp)
	if err := os.Symlink(target, tmp); err != nil {
		return err
	}
	if err := os.Rename(tmp, link); err != nil {
		os.Remove(tmp)
		return err
	}
	syncDir(filepath.Dir(link))
	return nil
}

// ExpandHome resolves a publish target for the machine the app runs on,
// so stored settings stay portable (the default is "~/.claude/skills"):
//
//   - "~/.claude/..." uses $CLAUDE_CONFIG_DIR when it is set, which is where
//     Claude Code then reads skills from;
//   - $VAR / ${VAR} are expanded from the environment;
//   - a leading "~" becomes the current user's home directory.
func ExpandHome(p string) string {
	p = strings.TrimSpace(p)
	if dir := os.Getenv("CLAUDE_CONFIG_DIR"); dir != "" {
		for _, pre := range []string{"~/.claude", "~\\.claude"} {
			if p == pre || strings.HasPrefix(p, pre+"/") || strings.HasPrefix(p, pre+"\\") {
				return filepath.Join(dir, filepath.FromSlash(strings.TrimPrefix(p, pre)))
			}
		}
	}
	p = os.ExpandEnv(p)
	if p == "~" || strings.HasPrefix(p, "~/") || strings.HasPrefix(p, "~\\") {
		if home, err := os.UserHomeDir(); err == nil {
			return filepath.Join(home, filepath.FromSlash(p[1:]))
		}
	}
	return p
}

// ManagedMarker is written into every agent-facing copy. Its presence is what
// allows review-dock to replace that directory on the next publish.
const ManagedMarker = ".review-dock-managed"

// installTarget makes <parent>/<skillName> a real directory with the files of
// out. Never overwritten: a directory without ManagedMarker, a regular file,
// or a symlink that does not point into base (all left for the user).
//
// The new copy is fully written and fsynced in a staging directory next to
// the target, then swapped in with two renames. A reader sees either the old
// or the new complete skill (or, for an instant between the renames, none),
// never a mix of both.
func installTarget(parent, skillName, base string, out Output) (string, string, error) {
	parent = ExpandHome(strings.TrimSpace(parent))
	if parent == "" {
		return "", "", nil
	}
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return "", "", fmt.Errorf("publish target %s: %w", parent, err)
	}
	dst := filepath.Join(parent, skillName)
	staging := filepath.Join(parent, "."+skillName+".review-dock-staging")
	old := filepath.Join(parent, "."+skillName+".review-dock-old")
	os.RemoveAll(staging) // leftovers of an interrupted publish
	os.RemoveAll(old)

	fi, err := os.Lstat(dst)
	exists := err == nil
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return "", "", fmt.Errorf("publish target %s: %w", dst, err)
	case fi.Mode()&os.ModeSymlink != 0:
		// Earlier versions linked here; replace only our own link.
		target, _ := os.Readlink(dst)
		absBase, _ := filepath.Abs(base)
		if !strings.HasPrefix(filepath.Clean(target)+string(filepath.Separator), absBase+string(filepath.Separator)) {
			return "", foreign(dst), nil
		}
	case fi.IsDir():
		if _, err := os.Stat(filepath.Join(dst, ManagedMarker)); err != nil {
			return "", foreign(dst), nil
		}
		if sameContent(dst, out) && markerVersion(dst) == out.Version {
			return dst, "", nil // already up to date
		}
	default:
		return "", foreign(dst), nil
	}

	cleanup := func() { os.RemoveAll(staging) }
	for _, f := range out.Files {
		if err := writeFileSync(filepath.Join(staging, filepath.FromSlash(f.Path)), f.Content); err != nil {
			cleanup()
			return "", "", fmt.Errorf("publish target %s: %w", dst, err)
		}
	}
	marker := "Managed by review-dock: replaced on every publish. Do not edit; remove this file to take over the directory.\nversion " + out.Version + "\n"
	if err := writeFileSync(filepath.Join(staging, ManagedMarker), []byte(marker)); err != nil {
		cleanup()
		return "", "", fmt.Errorf("publish target %s: %w", dst, err)
	}
	if exists {
		if err := os.Rename(dst, old); err != nil {
			cleanup()
			return "", "", fmt.Errorf("publish target %s: %w", dst, err)
		}
	}
	if err := os.Rename(staging, dst); err != nil {
		if exists {
			os.Rename(old, dst) // put the previous version back
		}
		cleanup()
		return "", "", fmt.Errorf("publish target %s: %w", dst, err)
	}
	syncDir(parent)
	os.RemoveAll(old)
	return dst, "", nil
}

func foreign(dst string) string {
	return fmt.Sprintf("publish target %s exists and is not managed by review-dock; left untouched (remove it to let review-dock manage it)", dst)
}

func markerVersion(dir string) string {
	b, err := os.ReadFile(filepath.Join(dir, ManagedMarker))
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(b), "\n") {
		if v, ok := strings.CutPrefix(line, "version "); ok {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

// prune keeps the newest `keep` version directories (by mtime) and always
// keeps the current one.
func prune(versions, current string, keep int) []string {
	if keep < 2 {
		keep = 2
	}
	entries, err := os.ReadDir(versions)
	if err != nil {
		return nil
	}
	type v struct {
		name string
		mod  int64
	}
	var all []v
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		all = append(all, v{e.Name(), info.ModTime().UnixNano()})
	}
	sort.Slice(all, func(i, j int) bool {
		if all[i].mod != all[j].mod {
			return all[i].mod > all[j].mod
		}
		return all[i].name < all[j].name
	})
	var pruned []string
	kept := 0
	for _, x := range all {
		if x.name == current || kept < keep {
			kept++
			continue
		}
		if os.RemoveAll(filepath.Join(versions, x.name)) == nil {
			pruned = append(pruned, x.name)
		}
	}
	return pruned
}
