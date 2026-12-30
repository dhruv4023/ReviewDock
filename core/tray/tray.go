//go:build linux || windows

package tray

import (
	"sync"

	"fyne.io/systray"
)

// Tray is the running tray icon.
type Tray struct {
	end    func()
	mu     sync.Mutex
	update *systray.MenuItem
	label  string
}

// Start shows the tray icon without blocking.
func Start(o Options) *Tray {
	t := &Tray{label: checkLabel}
	start, end := systray.RunWithExternalLoop(func() { t.build(o) }, nil)
	t.end = end
	start()
	return t
}

func (t *Tray) build(o Options) {
	systray.SetIcon(o.Icon)
	systray.SetTitle(o.Title)
	systray.SetTooltip(o.Title)
	systray.SetOnTapped(func() { go o.OnOpen() })

	add := func(label string, onClick func()) *systray.MenuItem {
		item := systray.AddMenuItem(label, "")
		go func() {
			for range item.ClickedCh {
				go onClick()
			}
		}()
		return item
	}

	add("Open "+o.Title, o.OnOpen)
	if len(o.Items) > 0 {
		systray.AddSeparator()
		for _, i := range o.Items {
			add(i.Label, i.OnClick)
		}
	}
	systray.AddSeparator()
	t.mu.Lock()
	t.update = add(t.label, o.OnUpdate)
	t.mu.Unlock()
	add("Quit", o.OnQuit)
}

// SetUpdateLabel changes the update entry; "" restores the default text.
func (t *Tray) SetUpdateLabel(label string) {
	if label == "" {
		label = checkLabel
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	t.label = label
	if t.update != nil {
		t.update.SetTitle(label)
	}
}

// Stop removes the icon.
func (t *Tray) Stop() {
	if t != nil {
		t.end()
	}
}

// Available reports whether the desktop currently shows tray icons.
func (t *Tray) Available() bool { return t != nil && hostAvailable() }
