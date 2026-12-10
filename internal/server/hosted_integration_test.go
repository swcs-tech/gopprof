//go:build hosted

package server

import (
	"github.com/atharvamhaske/gofunc/internal/experiment"
	"testing"
)

func TestIsolatedLab(t *testing.T) {
	r, err := runHosted(t.Context(), Config{Image: "gofunc-sandbox:local"}, RunRequest{Request: experiment.Request{Mode: "trace", GOMAXPROCS: 2}, Lab: "worker-pool", Variant: "minimal"})
	if err != nil {
		t.Fatal(err)
	}
	if r.Error != "" {
		t.Fatalf("%s\n%s", r.Error, r.Output)
	}
	if r.Trace == nil || len(r.Trace.Goroutines) == 0 {
		t.Fatal("missing isolated runtime trace")
	}
}

func TestIsolatedEngineeringTools(t *testing.T) {
	for _, mode := range []string{"metrics", "profile"} {
		t.Run(mode, func(t *testing.T) {
			r, err := runHosted(t.Context(), Config{Image: "gofunc-sandbox:local"}, RunRequest{Request: experiment.Request{Mode: mode, GOMAXPROCS: 2}, Lab: "worker-pool", Variant: "minimal"})
			if err != nil {
				t.Fatal(err)
			}
			if r.Error != "" {
				t.Fatalf("%s\n%s", r.Error, r.Output)
			}
			if mode == "metrics" && len(r.Artifacts["metrics.json"]) == 0 {
				t.Fatal("missing runtime metrics")
			}
			if mode == "profile" && len(r.Profiles) != 7 {
				t.Fatalf("profiles=%d", len(r.Profiles))
			}
		})
	}
}
