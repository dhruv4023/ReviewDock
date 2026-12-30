// Package core is a small application framework on top of Wails v2. It gives an
// app a window, logging, a system tray, a single-instance lock and
// self-updates from GitHub Releases. Application code only supplies its own
// bindings and options; core never imports application code.
package core

import (
	"context"
	"io/fs"

	"github.com/dhruv4023/ReviewDock/core/logger"
	"github.com/dhruv4023/ReviewDock/core/tray"
	"github.com/dhruv4023/ReviewDock/core/update"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// Options describes an application.
type Options struct {
	AppJSON  []byte // content of app.json
	Icon     []byte // PNG used for the window and, on Linux, the tray
	TrayIcon []byte // optional tray icon; Windows needs an .ico here
	Assets   fs.FS  // built frontend

	Width, Height int
	Background    *options.RGBA

	Bind       []any // structs exposed to the frontend
	OnStartup  func(ctx context.Context)
	OnShutdown func(ctx context.Context)

	// TrayItems are shown between "Open" and the update entry.
	TrayItems []tray.Item

	// Busy returns why the app must not restart right now, or "" if it may.
	// It is consulted before restarting into a new version.
	Busy func() string

	// Customize may adjust the final Wails options.
	Customize func(*options.App)
}

// Run starts the application and blocks until it exits.
func Run(o Options) error {
	meta, err := ParseMeta(o.AppJSON)
	if err != nil {
		return err
	}
	logger.Init(meta.ID)
	update.Configure(update.Config{AppID: meta.ID, Owner: meta.Owner, Repo: meta.Repo})

	if o.TrayIcon == nil {
		o.TrayIcon = o.Icon
	}
	s := &Service{meta: meta, opts: o}

	app := &options.App{
		Title:            meta.Name,
		Width:            o.Width,
		Height:           o.Height,
		AssetServer:      &assetserver.Options{Assets: o.Assets},
		BackgroundColour: o.Background,
		OnStartup: func(ctx context.Context) {
			s.start(ctx)
			if o.OnStartup != nil {
				o.OnStartup(ctx)
			}
		},
		OnBeforeClose: s.beforeClose,
		OnShutdown: func(ctx context.Context) {
			s.stop()
			if o.OnShutdown != nil {
				o.OnShutdown(ctx)
			}
		},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId:               meta.ID,
			OnSecondInstanceLaunch: func(options.SecondInstanceData) { s.show() },
		},
		Linux: &linux.Options{
			Icon:             o.Icon,
			ProgramName:      meta.ID,
			WebviewGpuPolicy: linux.WebviewGpuPolicyNever, // Wails' default when Linux is nil
		},
		Bind: append([]any{s}, o.Bind...),
	}
	if o.Customize != nil {
		o.Customize(app)
	}
	return wails.Run(app)
}

func (s *Service) show() {
	runtime.WindowUnminimise(s.ctx)
	runtime.WindowShow(s.ctx)
}
