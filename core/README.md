# core: a small app framework on Wails v2

Everything a desktop app needs besides its own features. `core` is a separate
Go module and never imports application code.

| Part | What it does |
|---|---|
| `core.Run` | Window, logging, single-instance lock, lifecycle |
| `tray/` | Tray icon: Open, app items, updates, Quit (Linux, Windows) |
| `update/` | Checks GitHub Releases, verifies SHA-256, installs, restarts |
| `logger/` | Rotated logs in `~/.config/<id>/logs/` |
| `ui/` | Design system: theme, fonts and React components |
| `scripts/build.sh` | Builds the app as a single `.deb` in `build/release/` |
| `cmd/new-app` | Generates a new app |
| `../.github/workflows/wails-release.yaml` | Reusable release workflow |

## New app

```bash
go run github.com/dhruv4023/ReviewDock/core/cmd/new-app@latest \
    -id my-app -name "My App" -repo owner/my-app
cd my-app && go mod tidy && ./build.sh
```

This needs a pushed `core/vX.Y.Z` tag. To use a local checkout instead, run
`go run ./cmd/new-app -core . -dir ../../my-app -id …` inside `core/`.

An app consists of `app.json` (identity, used by Go, the build script and the
workflow), `icon.png` (256×256), `main.go` calling `core.Run`, and its frontend.

## Behaviour

* **Closing the window** hides it in the tray. If the desktop shows no tray
  icons (plain GNOME without the AppIndicator extension), the app exits.
* **Updates** are checked 10 s after start and every 6 hours, but never in
  `dev` builds. Nothing is installed without confirmation.
  The new `.deb` is installed with `apt-get` through `pkexec` (password prompt).
* **Restart** is refused while `Options.Busy` returns a reason.
* The checksum comes from GitHub's release API. It protects against broken downloads, not against a compromised
  GitHub account. That would need signed releases.

## UI library

`ui/` holds the look and the components shared by all apps: `AppShell`,
`Button`, `IconButton`, `Tabs`, `Segmented`, `Panel`, `Stat`, `Dialog`,
`Field`, `Input`, `Select`, `SearchInput`, `SwitchRow`, `Badge`, `FilterChip`,
`Notice`, `Empty`, `BarList`, `SegmentBar`, `AreaChart`, `DiffView`, …

```tsx
import { AboutButton, AppShell, Button } from '@core/ui';
```

* `AboutButton` is the complete About and update dialog, with the dot for new
  releases. Use it once per app.
* Colors are Tailwind names such as `bg-surface`, `text-muted`, `text-accent`.
  To restyle an app, override the `--c-*` variables of `ui/theme.css`.
* `npm run dev` and `npm run build` first link `frontend/core-ui` to the `ui/`
  folder of the `core` version in `go.mod`, so both sides always match. This
  needs `go` on the PATH.
* The app's `package.json` provides the npm packages the library uses; see
  `cmd/new-app/template/frontend/`.

## Frontend API

`AboutButton` covers this. For your own UI:

* `window.go.core.Service`: `AppInfo()`, `UpdateInfo()`, `CheckForUpdate()`,
  `InstallUpdate()`, `CheckForUpdateInteractive()`
* Events: `core:update` (state), `core:update-progress` (`{percent, …}`)

## Releasing

* **An app:** push a tag `vX.Y.Z`; the workflow builds and publishes it.
* **core itself:** push a tag `core/vX.Y.Z` (the prefix is required by Go for
  modules in a subdirectory).
