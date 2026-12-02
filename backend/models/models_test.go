package models

import (
	"encoding/json"
	"testing"
)

func TestCronMinBehindDefaultsTo100(t *testing.T) {
	// settings.json written before the field existed.
	var s Settings
	if err := json.Unmarshal([]byte(`{"concurrency_limit":2,"cron_enabled":true}`), &s); err != nil {
		t.Fatal(err)
	}
	s.Normalize()
	if s.CronMinBehind != 100 {
		t.Fatalf("CronMinBehind = %d, want 100", s.CronMinBehind)
	}
	s.CronMinBehind = 40
	s.Normalize()
	if s.CronMinBehind != 40 {
		t.Fatalf("explicit value overwritten: %d", s.CronMinBehind)
	}
}
