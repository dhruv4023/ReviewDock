package core

import (
	"context"
	"errors"
	"fmt"
	"sync/atomic"
	"time"

	"github.com/dhruv4023/ReviewDock/core/buildinfo"
	"github.com/dhruv4023/ReviewDock/core/logger"
	"github.com/dhruv4023/ReviewDock/core/tray"
	"github.com/dhruv4023/ReviewDock/core/update"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// Events emitted to the frontend.
const (
	EventUpdate   = "core:update"          // payload: update.Info
	EventProgress = "core:update-progress" // payload: update.Progress
)

const (
	firstUpdateCheck = 10 * time.Second
	updateInterval   = 6 * time.Hour
)

// Service is bound to the frontend as window.go.core.Service.
type Service struct {
	ctx      context.Context
	meta     Meta
	opts     Options
	tray     *tray.Tray
	quitting atomic.Bool
	updating atomic.Bool // an interactive update flow is running
}

func (s *Service) start(ctx context.Context) {
	s.ctx = ctx
	logger.Infof("%s %s started", s.meta.Name, buildinfo.Version)

	s.tray = tray.Start(tray.Options{
		ID:       s.meta.ID,
		Title:    s.meta.Name,
		Icon:     s.opts.TrayIcon,
		OnOpen:   s.show,
		Items:    s.opts.TrayItems,
		OnUpdate: s.CheckForUpdateInteractive,
		OnQuit:   s.quit,
	})

	// A "dev" build is older than every release, so it would always nag.
	if !buildinfo.IsDev() {
		go s.watchUpdates()
	}
}

func (s *Service) stop() { s.tray.Stop() }

func (s *Service) quit() {
	s.quitting.Store(true)
	runtime.Quit(s.ctx)
}

// beforeClose keeps the app in the tray when the window is closed. Without a
// working tray the user could not get back or quit, so the app exits.
func (s *Service) beforeClose(context.Context) (prevent bool) {
	if s.quitting.Load() || !s.tray.Available() {
		return false
	}
	runtime.WindowHide(s.ctx)
	return true
}

func (s *Service) watchUpdates() {
	timer := time.NewTimer(firstUpdateCheck)
	defer timer.Stop()
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-timer.C:
			if _, err := s.CheckForUpdate(); err != nil {
				logger.Warnf("Automatic update check: %v", err)
			}
			timer.Reset(updateInterval)
		}
	}
}

// AppInfo is what an "About" screen shows.
type AppInfo struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Version     string `json:"version"`
	URL         string `json:"url"`
}

// AppInfo describes the running application.
func (s *Service) AppInfo() AppInfo {
	return AppInfo{
		Name:        s.meta.Name,
		Description: s.meta.Description,
		Version:     buildinfo.Version,
		URL:         "https://github.com/" + s.meta.Owner + "/" + s.meta.Repo,
	}
}

// UpdateInfo returns the last known update state without network access.
func (s *Service) UpdateInfo() update.Info { return update.GetUpdaterInstance().Info() }

// CheckForUpdate looks for a newer release and notifies the tray and frontend.
func (s *Service) CheckForUpdate() (update.Info, error) {
	// The running version stays old until the restart, so another check would
	// offer the release that has just been installed again.
	if info := s.UpdateInfo(); info.State == update.StateInstalled {
		return info, nil
	}
	info, err := update.Check(s.ctx)
	s.publish(info)
	return info, err
}

func (s *Service) publish(info update.Info) {
	if info.State == update.StateUpdateAvailable {
		s.tray.SetUpdateLabel("Update to " + info.LatestVersion + "…")
	} else {
		s.tray.SetUpdateLabel("")
	}
	runtime.EventsEmit(s.ctx, EventUpdate, info)
}

// CheckForUpdateInteractive runs the whole update flow with native dialogs, so
// it works in every app without any frontend code.
func (s *Service) CheckForUpdateInteractive() {
	if !s.updating.CompareAndSwap(false, true) {
		return
	}
	defer s.updating.Store(false)

	s.show()
	info, err := s.CheckForUpdate()
	switch {
	case errors.Is(err, update.ErrUpdateInProgress):
		return
	case err != nil:
		s.dialog(runtime.ErrorDialog, "Update check failed", err.Error())
	case info.State == update.StateInstalled:
		s.offerRestart()
	case info.State != update.StateUpdateAvailable:
		s.dialog(runtime.InfoDialog, "No update available",
			fmt.Sprintf("%s %s is up to date.", s.meta.Name, info.CurrentVersion))
	case s.confirm("Update available", fmt.Sprintf("Version %s is available (you have %s). Install it now?\n\n%s",
		info.LatestVersion, info.CurrentVersion, info.Notes)):
		s.install()
	}
}

// InstallUpdate installs the release found by CheckForUpdate, for an update
// button in the frontend. Progress is reported through events. Once an update
// is installed, it offers the restart.
func (s *Service) InstallUpdate() {
	if !s.updating.CompareAndSwap(false, true) {
		return
	}
	defer s.updating.Store(false)

	if s.UpdateInfo().State == update.StateInstalled {
		s.offerRestart()
		return
	}
	s.install()
}

func (s *Service) install() {
	u := update.GetUpdaterInstance()
	last := -1
	_, err := update.Download(s.ctx, func(p update.Progress) {
		if p.Percent != last { // one event per percent, not per chunk
			last = p.Percent
			runtime.EventsEmit(s.ctx, EventProgress, p)
		}
	})
	if err == nil {
		installing := u.Info()
		installing.State = update.StateInstalling
		s.publish(installing)
		err = u.Apply()
	}
	s.publish(u.Info())
	if err != nil {
		s.dialog(runtime.ErrorDialog, "Update failed", err.Error())
		return
	}
	if update.PlatformNeedsQuitAfterApply() {
		s.quit() // the installer takes over
		return
	}
	s.offerRestart()
}

func (s *Service) offerRestart() {
	if reason := s.busy(); reason != "" {
		s.dialog(runtime.InfoDialog, "Update installed",
			"The new version is used after the next restart. Not restarting now: "+reason)
		return
	}
	if !s.confirm("Update installed", "Restart now to use the new version?") {
		return
	}
	// Work may have started while the dialog was open.
	if reason := s.busy(); reason != "" {
		s.dialog(runtime.InfoDialog, "Restart postponed", "Not restarting now: "+reason)
		return
	}
	if err := relaunchAfterExit(); err != nil {
		s.dialog(runtime.ErrorDialog, "Restart failed", err.Error())
		return
	}
	s.quit()
}

func (s *Service) busy() string {
	if s.opts.Busy == nil {
		return ""
	}
	return s.opts.Busy()
}

func (s *Service) confirm(title, message string) bool {
	answer, err := runtime.MessageDialog(s.ctx, runtime.MessageDialogOptions{
		Type: runtime.QuestionDialog, Title: title, Message: message,
	})
	return err == nil && answer == "Yes"
}

func (s *Service) dialog(kind runtime.DialogType, title, message string) {
	if _, err := runtime.MessageDialog(s.ctx, runtime.MessageDialogOptions{Type: kind, Title: title, Message: message}); err != nil {
		logger.Errorf("dialog %q: %v", title, err)
	}
}
