package main

import (
	"embed"
	"fmt"
	"os"

	"github.com/dhruv4023/ReviewDock/core"
	"github.com/dhruv4023/ReviewDock/core/tray"

	"github.com/wailsapp/wails/v2/pkg/options"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed app.json
var appJSON []byte

//go:embed icon.png
var icon []byte

func main() {
	app := NewApp()

	err := core.Run(core.Options{
		AppJSON:    appJSON,
		Icon:       icon,
		Assets:     assets,
		Width:      1280,
		Height:     800,
		Background: &options.RGBA{R: 27, G: 38, B: 59, A: 255},
		Bind:       []any{app},
		OnStartup:  app.startup,
		OnShutdown: app.shutdown,
		Busy:       app.busyReason,
		TrayItems: []tray.Item{
			{Label: "Sync review knowledge now", OnClick: app.syncKnowledgeFromTray},
		},
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, "Error starting Review Dock:", err)
		os.Exit(1)
	}
}
