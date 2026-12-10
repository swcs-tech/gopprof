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
	for _, want := range []string{
		"Practice with Go challenges",
		"Fly.io",
		"go-kata",
		"Find an exercise",
		"Echo",
		"Build and validate locally",
		"Open the Go and Maelstrom setup guide",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Challenges view: %q", want, tt.Texts())
		}
	}
	// Source editor must hide in Challenges view so Challenges gets full width.
	if tt.HasText("main.go") {
		t.Fatalf("expected source editor to hide in Challenges view")
	}

	if err := tt.Click("Read the original challenge"); err != nil {
		t.Fatal(err)
	}
	if urls := tt.OpenedURLs(); len(urls) == 0 || urls[0] != "https://fly.io/dist-sys/1/" {
		t.Fatalf("expected original challenge URL to open, got %v", urls)
	}

	if err := tt.Click("Find an exercise"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("The Fail-Fast Data Aggregator") {
		t.Fatalf("expected exercises in search dialog: %q", tt.Texts())
	}
	if err := tt.Click("Close exercise search"); err != nil {
		t.Fatal(err)
	}

	if err := tt.Click("go-kata"); err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"The Fail-Fast Data Aggregator",
		"Work on the exercise",
		"Local go-kata repository root",
		"Prepare race check",
		"Prepare test trace",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in go-kata Challenges view: %q", want, tt.Texts())
		}
	}
	l.repoDir.Set(`D:\tmp\go-kata`)
	tt.Scroll(ui.Point{X: 700, Y: 400}, 0, 500)
	if err := tt.Click("Prepare race check"); err != nil {
		t.Fatal(err)
	}
	if l.activeView.Peek() != viewRepository {
		t.Fatalf("expected Prepare race check to open Repository view, got %q", l.activeView.Peek())
	}
	if err := tt.Click("Scratch experiment"); err != nil {
		t.Fatal(err)
	}
	if l.page.Peek() != pageWorkspace || l.selectedLab.Peek() != "" {
		t.Fatalf("expected scratch workspace, got page=%q lab=%q", l.page.Peek(), l.selectedLab.Peek())
	}
	if !tt.HasText("gopprof") {
		t.Fatalf("expected custom titlebar title gopprof: %q", tt.Texts())
	}
	logoRect, ok := tt.Find("gopprof home")
	if !ok || logoRect.X > 40 || logoRect.Y > 36 {
		t.Fatalf("expected top-left logo in custom titlebar, got ok=%v rect=%+v", ok, logoRect)
	}
	if err := tt.Click("gopprof home"); err != nil {
		t.Fatal(err)
	}
	if l.page.Peek() != pageHome {
		t.Fatalf("expected clicking top-left logo to navigate Home, got %q", l.page.Peek())
	}
	if err := tt.Click("Scratch experiment"); err != nil {
		t.Fatal(err)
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

func TestLabWindowToolsTabAndEvidence(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	if err := tt.Click("Scratch experiment"); err != nil {
		t.Fatal(err)
	}
	l.activeView.Set(viewTools)
	l.setMode("tool")

	for _, want := range []string{
		"Go engineering tools",
		"Repository directory · leave empty to use the editor",
		"Package entry",
		"Explicit go tool command · JSON argument array",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Tools tab: %q", want, tt.Texts())
		}
	}

	l.setMode("metrics")
	l.report.Set(&experiment.Report{
		Schema:  1,
		Mode:    "metrics",
		Command: []string{"go", "run", "."},
		Output:  "metric run complete",
		Artifacts: map[string][]byte{
			"metrics.json": []byte(`[{"name":"/gc/cycles/total:gc-cycles","kind":"uint64","value":3,"description":"Count of completed GC cycles."}]`),
		},
	})

	for _, want := range []string{
		"Runtime metric snapshot · 1 metrics",
		"/gc/cycles/total:gc-cycles",
		"Executed command",
		"Tool output",
		"metric run complete",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in ToolEvidence: %q", want, tt.Texts())
		}
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}

func TestLabWindowCompilerCompareAndDistributed(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	// Load two reports so Compare and Session captures populate.
	r1 := &experiment.Report{
		Schema:     1,
		Mode:       "trace",
		DurationMS: 42.5,
		Trace:      testTrace(),
		Stats:      map[string]any{"allocObjects": 120, "gcCycles": 2},
		Artifacts:  map[string][]byte{"ssa.html": []byte("<html>ssa</html>")},
	}
	r2 := &experiment.Report{
		Schema:     1,
		Mode:       "trace",
		DurationMS: 21.0,
		Trace:      testTrace(),
		Stats:      map[string]any{"allocObjects": 64, "gcCycles": 1},
	}
	if err := l.load("run-1", r1); err != nil {
		t.Fatal(err)
	}
	if err := l.load("run-2", r2); err != nil {
		t.Fatal(err)
	}

	// 1. Compare tab
	l.activeView.Set(viewCompare)
	for _, want := range []string{
		"Compare experiment results",
		"Allocations",
		"120",
		"64",
		"GC cycles",
		"Session captures",
		"#1 · trace",
		"#2 · trace",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Compare view: %q", want, tt.Texts())
		}
	}
	tt.Frame()
	if r, ok := tt.Find("#1 · trace"); ok {
		tt.Scroll(ui.Point{X: r.X + 40, Y: 350}, 0, 500)
	}
	if err := tt.Click("#1 · trace"); err != nil {
		t.Fatal(err)
	}
	if l.report.Peek() != r1 || l.previousReport.Peek() != r2 {
		t.Fatalf("expected clicking Session captures entry to switch report cleanly")
	}

	// 2. Compiler tab with ssa.html artifact
	l.activeView.Set(viewCompiler)
	if !tt.HasText("Download compiler SSA document") {
		t.Fatalf("expected Download compiler SSA document button: %q", tt.Texts())
	}

	// 3. Distributed tab with request correlation annotations
	l.activeView.Set(viewDistributed)
	trA := &analysis.Trace{
		Duration: 50000,
		Events: []analysis.Event{
			{ID: 0, Time: 5000, Kind: "Log", G: 3, P: 0, M: 0, Category: "request", Message: "req-42", Detail: "request=req-42"},
		},
		Goroutines: []*analysis.Goroutine{
			{ID: 3, Name: "main.handler", Segments: []analysis.Segment{{Start: 0, End: 50000, State: "Running", Event: 0, P: 0, M: 0}}},
		},
	}
	trB := &analysis.Trace{
		Duration: 50000,
		Events: []analysis.Event{
			{ID: 0, Time: 15000, Kind: "Log", G: 7, P: 1, M: 1, Category: "request", Message: "req-42", Explanation: "Node B handling req-42", Detail: "node-b request=req-42"},
		},
		Goroutines: []*analysis.Goroutine{
			{ID: 7, Name: "main.rpc", Segments: []analysis.Segment{{Start: 0, End: 50000, State: "Running", Event: 0, P: 1, M: 1}}},
		},
	}
	repA := &experiment.Report{Schema: 1, Mode: "trace", Trace: trA}
	repB := &experiment.Report{Schema: 1, Mode: "trace", Trace: trB}
	l.distributed.Set([]distributedCapture{
		{id: 1, name: "node-a.trace", report: repA},
		{id: 2, name: "node-b.trace", report: repB},
	})

	for _, want := range []string{
		"node-a.trace",
		"node-b.trace",
		"Request req-42",
		"G3 at 5.0 µs",
		"G7 at 15.0 µs",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Distributed view: %q", want, tt.Texts())
		}
	}
	tt.Frame()
	if r, ok := tt.Find("node-b.trace G7 at 15.0 µs"); ok {
		tt.Scroll(ui.Point{X: r.X + 40, Y: 350}, 0, 500)
	}
	if err := tt.Click("node-b.trace G7 at 15.0 µs"); err != nil {
		t.Fatal(err)
	}
	if l.report.Peek() != repB || l.chosenEvent.Peek() == nil || l.chosenEvent.Peek().G != 7 {
		t.Fatalf("expected clicking request annotation to select node-b event G7")
	}
	if !tt.HasText("Event details") || !tt.HasText("Node B handling req-42") {
		t.Fatalf("expected Event details inspector for selected annotation: %q", tt.Texts())
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}

func TestLabWindowLearnAndInterview(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	if err := tt.Click("Scratch experiment"); err != nil {
		t.Fatal(err)
	}
	l.activeView.Set(viewLearn)
	if !tt.HasText("Try a concurrency pattern") || !tt.HasText("Open the first example") {
		t.Fatalf("expected Learn empty state: %q", tt.Texts())
	}
	tt.Frame()
	if r, ok := tt.Find("Open the first example"); ok {
		tt.Scroll(ui.Point{X: r.X + 20, Y: 350}, 0, 400)
	}
	if err := tt.Click("Open the first example"); err != nil {
		t.Fatal(err)
	}
	if l.selectedLab.Peek() == "" {
		t.Fatal("expected Open the first example to select catalog[0]")
	}

	// Pick a pattern that has diagram, prerequisites, productionNote, question, and references.
	var targetIdx = -1
	for i, item := range l.catalog {
		if item.ProductionNote != "" && item.Question != "" && len(item.Prerequisites) > 0 && len(item.References) > 0 {
			targetIdx = i
			break
		}
	}
	if targetIdx < 0 {
		t.Fatal("expected at least one catalog item with full Learn/Interview metadata")
	}
	item := l.catalog[targetIdx]
	l.chooseLab(item)
	l.switchVariant("production")
	l.activeView.Set(viewInterview)

	for _, want := range []string{
		item.Category,
		item.Question,
		item.ProductionNote,
		"Conceptual structure, not a runtime observation",
		"Prerequisites",
		"Primary references",
		"Reveal explanation",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Interview view: %q", want, tt.Texts())
		}
	}

	tt.Frame()
	if r, ok := tt.Find("Reveal explanation"); ok {
		tt.Scroll(ui.Point{X: r.X + 20, Y: 350}, 0, 500)
	}
	if err := tt.Click("Reveal explanation"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("Hide explanation") || !tt.HasText(item.Answer) {
		t.Fatalf("expected revealed explanation: %q", tt.Texts())
	}

	prereq, ok := l.findLab(item.Prerequisites[0])
	if !ok {
		t.Fatalf("expected prerequisite lab %q", item.Prerequisites[0])
	}
	tt.Frame()
	if r, ok := tt.Find(prereq.Title); ok {
		tt.Scroll(ui.Point{X: r.X + 20, Y: 350}, 0, 500)
	}
	if err := tt.Click(prereq.Title); err != nil {
		t.Fatal(err)
	}
	if l.selectedLab.Peek() != prereq.ID {
		t.Fatalf("expected prerequisite click to load %q, got %q", prereq.ID, l.selectedLab.Peek())
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}

func TestFindClosestHitSegment(t *testing.T) {
	segs := []paintedSeg{
		{x0: 100, x1: 102, eventID: 10},
		{x0: 250, x1: 280, eventID: 20},
	}
	// Clicking within 5px of a narrow 2px sliver still hits it.
	if got := findClosestHitSegment(segs, 104); got != 10 {
		t.Fatalf("near narrow sliver got %d, want 10", got)
	}
	if got := findClosestHitSegment(segs, 260); got != 20 {
		t.Fatalf("inside wide bar got %d, want 20", got)
	}
	if got := findClosestHitSegment(segs, 180); got != -1 {
		t.Fatalf("empty gap got %d, want -1", got)
	}
}

func TestLabWindowResponsiveInspectorAndMemoryGC(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	tr := &analysis.Trace{
		Duration: 1_000_000_000,
		Events: []analysis.Event{
			{ID: 0, Time: 0, Kind: "StateTransition", G: 1, P: 0, M: 0, From: "NotExist", To: "Running"},
			{ID: 1, Time: 250_000_000, Kind: "Metric", G: 1, P: 0, M: 0, Category: "/memory/classes/heap/objects:bytes", Value: 10 << 20},
			{ID: 2, Time: 250_000_000, Kind: "Metric", G: 1, P: 0, M: 0, Category: "/gc/heap/goal:bytes", Value: 16 << 20},
			{ID: 3, Time: 500_000_000, Kind: "RangeBegin", G: 60, P: 1, M: 2, Detail: "GC incremental mark"},
		},
		Goroutines: []*analysis.Goroutine{
			{ID: 1, Name: "main.main", Segments: []analysis.Segment{{Start: 0, End: 1_000_000_000, State: "Running", Event: 0, P: 0, M: 0}}},
		},
	}
	if err := l.load("mem.trace", &experiment.Report{Schema: 1, Mode: "trace", Trace: tr}); err != nil {
		t.Fatal(err)
	}

	// Open Memory & GC and check chart axis + GC Range list + reading bar
	l.activeView.Set(viewMemory)
	for _, want := range []string{
		"Heap in use",
		"GC target",
		"0 MiB",
		"Select a sample to inspect its value and time.",
		"RangeBegin",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Memory & GC view: %q", want, tt.Texts())
		}
	}

	// Clicking RangeBegin opens Event details
	tt.Frame()
	if r, ok := tt.Find("500.00 ms G60 RangeBegin"); ok {
		tt.Scroll(ui.Point{X: r.X + 20, Y: 350}, 0, 500)
	}
	if err := tt.Click("500.00 ms G60 RangeBegin"); err != nil {
		t.Fatal(err)
	}
	if !tt.HasText("Event details") {
		t.Fatal("expected Event details after clicking GC RangeBegin row")
	}

	// Select Heap metric event -> reading updates
	l.selectEvent(&tr.Events[1])
	if !tt.HasText("Heap in use: 10.00 MiB at 250.00 ms") {
		t.Fatalf("expected active heap reading text: %q", tt.Texts())
	}

	// Widen right pane (<30% editor) so observationPane >= 700px -> Event details docks on the right column
	l.editorShare.Set(25)
	tt.Frame()
	tt.Frame()
	inspRect, ok := tt.Find("Event details")
	if !ok {
		t.Fatal("expected Event details rect")
	}
	if inspRect.X < 1000 || inspRect.W > 260 {
		t.Fatalf("expected Event details docked on right column when pane >= 700px, got %+v", inspRect)
	}

	// Narrow right pane (65% editor) -> Event details stacks back underneath
	l.editorShare.Set(65)
	tt.Frame()
	tt.Frame()
	stackedRect, ok := tt.Find("Event details")
	if !ok {
		t.Fatal("expected Event details rect when stacked")
	}
	if stackedRect.W <= 260 {
		t.Fatalf("expected Event details wide/stacked underneath when pane < 700px, got %+v", stackedRect)
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}

func TestLabWindowProfilesFlamegraphAndStacks(t *testing.T) {
	l := newLabWindow()
	tt := ui.NewTester(l.view, 1360, 840)

	prof := &analysis.Profile{
		Types: []string{"goroutine"},
		Units: []string{"count"},
		Total: []int64{5},
		Functions: []*analysis.Function{
			{Name: "runtime.gopark", Flat: []int64{3}, Cumulative: []int64{3}},
			{Name: "net/http.(*Server).Serve", Flat: []int64{0}, Cumulative: []int64{3}},
			{Name: "main.serveLoop", Flat: []int64{2}, Cumulative: []int64{5}},
		},
		Samples: []analysis.Sample{
			{Stack: []string{"runtime.gopark", "net/http.(*Server).Serve", "main.serveLoop"}, Values: []int64{3}},
			{Stack: []string{"main.serveLoop"}, Values: []int64{2}},
		},
	}
	if err := l.load("goroutine.pprof", &experiment.Report{
		Schema:   1,
		Mode:     "profile",
		Profiles: map[string]*analysis.Profile{"goroutine": prof},
	}); err != nil {
		t.Fatal(err)
	}

	for _, want := range []string{
		"Inspect function samples",
		"Sampled flamegraph",
		"goroutine · 5 count",
		"Colour shows the package:",
		"runtime",
		"Frame details",
		"Select a function to inspect its samples",
		"Sampled call stacks",
		"3 count · runtime.gopark",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in Profiles view: %q", want, tt.Texts())
		}
	}

	// Clicking a function row selects it in Frame details without zooming.
	tt.Frame()
	if r, ok := tt.Find("net/http.(*Server).Serve"); ok {
		tt.Scroll(ui.Point{X: r.X + 20, Y: 350}, 0, 500)
	}
	if err := tt.Click("net/http.(*Server).Serve"); err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"Selected frame",
		"Including callees",
		"3 count · 60.0%",
		"Zoom to this frame",
		"Called from",
		"Calls",
	} {
		if !tt.HasText(want) {
			t.Fatalf("missing %q in selected Frame details: %q", want, tt.Texts())
		}
	}

	// Zooming into the frame shows Reset zoom.
	tt.Frame()
	if r, ok := tt.Find("Zoom to this frame"); ok {
		if r.Y > 560 {
			tt.Scroll(ui.Point{X: 1000, Y: 350}, 0, r.Y-450)
		} else if r.Y < 200 {
			tt.Scroll(ui.Point{X: 1000, Y: 350}, 0, r.Y-240)
		}
	}
	if err := tt.Click("Zoom to this frame"); err != nil {
		t.Fatal(err)
	}
	if l.flameZoomPath.Peek() != "net/http.(*Server).Serve" || !tt.HasText("Reset zoom") {
		t.Fatalf("expected flamegraph zoom to net/http.(*Server).Serve: %q", tt.Texts())
	}

	// Searching updates sample percentage summary.
	l.profileSearch.Set("gopark")
	if !tt.HasText(`Frames matching "gopark" appear in 60.0% of samples.`) {
		t.Fatalf("expected filter match summary: %q", tt.Texts())
	}

	if u := tt.Untracked(); len(u) > 0 {
		t.Errorf("signals read once outside a binding at %v", u)
	}
	if e := tt.StaticEffects(); len(e) > 0 {
		t.Errorf("effects that read no signal: %v", e)
	}
}
