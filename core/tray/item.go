// Package tray shows the application's system tray icon and menu.
package tray

// Item is an application-specific menu entry.
type Item struct {
	Label   string
	OnClick func() // runs in its own goroutine
}

// Options configures the tray.
type Options struct {
	ID       string
	Title    string
	Icon     []byte
	Items    []Item
	OnOpen   func()
	OnUpdate func()
	OnQuit   func()
}

const checkLabel = "Check for updates…"
