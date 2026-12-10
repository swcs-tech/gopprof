package main

import (
	"testing"
	"time"

	"github.com/atharvamhaske/gofunc/internal/analysis"
	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/egoist/mygo/ui"
)

func testTrace() *analysis.Trace {
	ms := func(n int64) int64 { return n * int64(time.Millisecond) }
	return &analysis.Trace{
		Duration: ms(60),
		Events: []analysis.Event{
			{ID: 0, Time: 0, Kind: "StateTransition", G: 1, From: "NotExist", To: "Running", Reason: "new", Explanation: "It received execution time."},
			{ID: 1, Time: ms(30), Kind: "StateTransition", G: 1, From: "Running", To: "Waiting", Reason: "chan receive", Explanation: "The runtime reports chan receive.", ResourceStack: []analysis.Frame{{Function: "main.worker", File: "worker.go", Line: 12}}},
			{ID: 2, Time: 0, Kind: "StateTransition", G: 2, To: "Running"},
		},
		Goroutines: []*analysis.Goroutine{
			{ID: 1, Name: "main.worker", Segments: []analysis.Segment{{Start: 0, End: ms(30), State: "Running", Event: 0}, {Start: ms(30), End: ms(60), State: "Waiting", Event: 1}}},
			{ID: 2, Name: "main.main", Segments: []analysis.Segment{{Start: 0, End: ms(60), State: "Running", Event: 2}}},
		},
	}
}

func TestLabWindowShowsTimeline(t *testing.T) {
	l := newLabWindow()
	if err := l.load("worker-pool.json", &experiment.Report{Trace: testTrace()}); err != nil {
		t.Fatal(err)
	}
	tt := ui.NewTester(l.view, 1180, 800)
	if !tt.HasText("G1  main.worker") || !tt.HasText("G2  main.main") {
		t.Fatalf("goroutines missing from %q", tt.Texts())
	}
	if got := l.lane.Peek(); got != 1 {
		t.Errorf("first goroutine %d, want 1", got)
	}
	// The first interval of the chosen goroutine shows without a click.
	if !tt.HasText("Running  ·  30ms  ·  0s → 30ms") {
		t.Errorf("detail %q", tt.Texts())
	}
	// Choosing an interval shows the stack recorded at it.
	if err := tt.Click("interval Waiting 30ms"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("main.worker") || !tt.HasText("worker.go:12") {
		t.Errorf("no stack after choosing an interval: %q", tt.Texts())
	}
	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}

func TestLabWindowRejectsCapturesWithoutTrace(t *testing.T) {
	l := newLabWindow()
	if err := l.load("profile.json", &experiment.Report{Mode: "profile"}); err == nil {
		t.Fatal("a capture without a trace loaded")
	}
}
