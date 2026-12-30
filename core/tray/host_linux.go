package tray

import "github.com/godbus/dbus/v5"

// hostAvailable asks the StatusNotifier watcher whether something displays
// icons. Plain GNOME has no watcher unless the AppIndicator extension is on.
func hostAvailable() bool {
	conn, err := dbus.SessionBus() // shared connection, must not be closed
	if err != nil {
		return false
	}
	v, err := conn.Object("org.kde.StatusNotifierWatcher", "/StatusNotifierWatcher").
		GetProperty("org.kde.StatusNotifierWatcher.IsStatusNotifierHostRegistered")
	if err != nil {
		return false
	}
	registered, _ := v.Value().(bool)
	return registered
}
