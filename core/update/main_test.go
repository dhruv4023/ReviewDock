package update

import (
	"os"
	"testing"
)

func TestMain(m *testing.M) {
	Configure(Config{AppID: "obox-app", Owner: "djip-odoo", Repo: "obox-app"})
	os.Exit(m.Run())
}
