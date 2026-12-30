//go:build !linux && !windows

package tray

// Tray is a no-op here: systray and Wails v2 clash on macOS.
type Tray struct{}

func Start(Options) *Tray           { return &Tray{} }
func (*Tray) SetUpdateLabel(string) {}
func (*Tray) Stop()                 {}
func (*Tray) Available() bool       { return false }
