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
			{ID: 0, Time: 0, Kind: "StateTransition", G: 1, P: 0, M: 0, From: "NotExist", To: "Running", Reason: "new", Explanation: "It received execution time."},
			{ID: 1, Time: ms(30), Kind: "StateTransition", G: 1, P: 0, M: 0, From: "Running", To: "Waiting", Reason: "chan receive", Explanation: "The runtime reports chan receive.", ResourceStack: []analysis.Frame{{Function: "main.worker", File: "worker.go", Line: 12}}},
			{ID: 2, Time: 0, Kind: "StateTransition", G: 2, P: 1, M: 1, To: "Running"},
		},
		Goroutines: []*analysis.Goroutine{
			{ID: 1, Parent: 0, Name: "main.worker", Segments: []analysis.Segment{{Start: 0, End: ms(30), State: "Running", Event: 0, P: 0, M: 0}, {Start: ms(30), End: ms(60), State: "Waiting", Event: 1, P: 0, M: 0}}},
			{ID: 2, Parent: 1, Name: "main.main", Segments: []analysis.Segment{{Start: 0, End: ms(60), State: "Running", Event: 2, P: 1, M: 1}}},
		},
	}
}

func TestLabWindowShowsTimeline(t *testing.T) {
	l := newLabWindow()
	if err := l.load("worker-pool.json", &experiment.Report{Schema: 1, Mode: "trace", Output: "ok\n", Trace: testTrace()}); err != nil {
		t.Fatal(err)
	}
	tt := ui.NewTester(l.view, 1360, 840)
	for _, want := range []string{"Goroutine activity", "G1", "worker", "G2", "main", "2 of 2 goroutines", "OUTPUT"} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q from %q", want, tt.Texts())
		}
	}
	// Clicking G1 selects its first interval and shows Event details.
	if err := tt.Click("Inspect intervals for G1"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("Interval 1 of 2 · G1") {
		t.Fatalf("missing interval navigation: %q", tt.Texts())
	}
	// Stepping to the second interval reveals the Waiting stack frame.
	if err := tt.Click("Next interval"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("main.worker") || !tt.HasText("worker.go:12") {
		t.Errorf("no stack after stepping interval: %q", tt.Texts())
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

func TestLabWindowSidebarAndHome(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	for _, want := range []string{
		"Home",
		"Workspace",
		"Scratch experiment",
		"Import artifact",
		"Challenges",
		"Patterns",
		"46",
		"Foundations",
		"Local runtime connected",
		"Understand how your Go code runs.",
		"Local runner connected. Your code runs on this machine.",
		"Recent experiments",
		"Explore a pattern",
		"Use your own code",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q on initial Home screen: %q", want, tt.Texts())
		}
	}

	if err := tt.Click("Collapse sidebar"); err != nil {
		t.Fatal(err)
	}
	tt.Advance(250 * time.Millisecond)
	if !l.collapsed.Peek() {
		t.Fatal("expected sidebar to be collapsed")
	}
	if tt.HasText("Local runtime connected") {
		t.Fatal("expected sidebar status label to hide when collapsed")
	}

	if err := tt.Click("Concurrency patterns"); err != nil {
		t.Fatal(err)
	}
	tt.Advance(250 * time.Millisecond)
	if l.collapsed.Peek() {
		t.Fatal("expected sidebar to expand when clicking Concurrency patterns")
	}
	if !tt.HasText("Local runtime connected") {
		t.Fatal("expected sidebar status label after re-expanding")
	}

	if err := tt.Click("Core Patterns"); err != nil {
		t.Fatal(err)
	}
	tt.Advance(220 * time.Millisecond)
	if !tt.HasText("Worker Pool") {
		t.Fatalf("expected Worker Pool in Core Patterns: %q", tt.Texts())
	}
	if err := tt.Click("Worker Pool"); err != nil {
		t.Fatal(err)
	}
	if l.page.Peek() != pageWorkspace || l.selectedLab.Peek() != "worker-pool" {
		t.Fatalf("expected workspace with worker-pool, got page=%q lab=%q", l.page.Peek(), l.selectedLab.Peek())
	}

	if err := tt.Click("Challenges"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("Open Repository runner") {
		t.Fatalf("expected Challenges view: %q", tt.Texts())
	}
	if err := tt.Click("Scratch experiment"); err != nil {
		t.Fatal(err)
	}
	if l.page.Peek() != pageWorkspace || l.selectedLab.Peek() != "" {
		t.Fatalf("expected scratch workspace, got page=%q lab=%q", l.page.Peek(), l.selectedLab.Peek())
	}

	if err := tt.Click("Runner settings"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("Already connected to this computer.") {
		t.Fatalf("expected runner settings dialog: %q", tt.Texts())
	}
	if err := tt.Click("Close"); err != nil {
		t.Fatal(err)
	}
	if tt.HasText("Already connected to this computer.") {
		t.Fatal("expected runner settings dialog to close")
	}

	if err := tt.Click("Toggle theme"); err != nil {
		t.Fatal(err)
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}

func TestLabWindowScratchExperimentControlsAndTabs(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	if err := tt.Click("Scratch experiment"); err != nil {
		t.Fatal(err)
	}

	for _, want := range []string{
		"Tool",
		"Run + trace",
		"P",
		"2",
		"GOGC",
		"100",
		"Run experiment",
		"main.go",
		"Predict the outcome",
		"Timeline",
		"G-M-P",
		"Memory & GC",
		"Profiles",
		"More views",
		"No execution captured",
		"Capture a trace",
		"OUTPUT",
		"READY",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Scratch experiment view: %q", want, tt.Texts())
		}
	}

	// Switch across the four primary right-side tabs.
	if err := tt.Click("G-M-P"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("See how Go schedules goroutines") {
		t.Fatalf("expected G-M-P empty state: %q", tt.Texts())
	}

	if err := tt.Click("Memory & GC"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("Memory & garbage collection") || !tt.HasText("Collect memory profiles") {
		t.Fatalf("expected Memory & GC view: %q", tt.Texts())
	}

	if err := tt.Click("Profiles"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("No profiles collected") {
		t.Fatalf("expected Profiles empty state: %q", tt.Texts())
	}

	if err := tt.Click("Timeline"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("No execution captured") {
		t.Fatalf("expected Timeline empty state: %q", tt.Texts())
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}
