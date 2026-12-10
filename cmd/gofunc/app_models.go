package main

import (
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strings"

	"github.com/atharvamhaske/gofunc/internal/analysis"
	"github.com/atharvamhaske/gofunc/internal/experiment"
	s "github.com/egoist/mygo/style"
)

const starterSource = `package main

import (
	"fmt"
	"time"
)

func main() {
	ch := make(chan int)

	go func() {
		time.Sleep(100 * time.Millisecond)
		ch <- 42
	}()

	fmt.Println(<-ch)
}
`

const (
	viewTimeline    = "Timeline"
	viewGMP         = "G-M-P"
	viewMemory      = "Memory & GC"
	viewProfiles    = "Profiles"
	viewCompiler    = "Compiler"
	viewLearn       = "Learn"
	viewCompare     = "Compare"
	viewInterview   = "Interview"
	viewRepository  = "Repository"
	viewDistributed = "Distributed"
	viewChallenges  = "Challenges"
	viewTools       = "Tools"
)

var primaryWorkspaceViews = []string{viewTimeline, viewGMP, viewMemory, viewProfiles}

var secondaryWorkspaceViews = []string{
	viewCompiler, viewLearn, viewCompare, viewInterview,
	viewRepository, viewDistributed, viewChallenges, viewTools,
}

var allToolModes = []string{
	"trace", "profile", "race", "escape", "asm", "ssa", "scheduler", "gc",
	"run", "metrics", "pprof", "test", "bench", "coverage", "fuzz", "vet",
	"packages", "build", "toolexec", "checkptr", "pgo", "asan", "msan", "tools", "tool",
}

var toolHelpText = map[string]string{
	"trace":     "Capture goroutine scheduling, blocking, tasks, and regions with runtime/trace.",
	"profile":   "Collect CPU, heap, allocation, goroutine, block, mutex, and thread-creation pprof profiles. Open Profiles to inspect samples.",
	"pprof":     "Alias for profile collection. To run the native pprof command against existing files, choose tool with a repository directory.",
	"metrics":   "Snapshot every metric exposed by the installed runtime/metrics API at program completion. Histograms retain bucket bounds and counts.",
	"scheduler": "Enable schedtrace and scheddetail. Very short programs may finish before a periodic snapshot.",
	"gc":        "Enable gctrace. A program that does not trigger GC may produce no GC lines.",
	"race":      "Run the race detector on exercised paths. Absence of a report does not prove race freedom.",
	"checkptr":  "Instrument unsafe pointer operations with checkptr=2. Checks only executed code.",
	"test":      "Run existing package tests, disable cached test results, and emit test JSON.",
	"bench":     "Run existing benchmarks three times with 100ms measurement intervals and allocation statistics. This does not synthesize benchmarks.",
	"coverage":  "Run tests with atomic coverage and export coverage.out. Use go tool cover against the exported file for native reports.",
	"fuzz":      "Run one existing fuzz target for two seconds with two workers. Select the package and target below. Failing corpus files are not exported yet.",
	"vet":       "Run the installed go vet analyzers on the selected package.",
	"packages":  "Inspect package and dependency metadata through go list -deps -json.",
	"build":     "Build the selected package with -x to show the toolchain commands.",
	"toolexec":  "Build using a forwarding audit wrapper. Export tool arguments, package identity, exit status, and elapsed time as JSONL. Cached work may skip compilation.",
	"escape":    "Compiler escape and inlining decisions from -gcflags=-m=2.",
	"asm":       "Compiler assembly from -gcflags=-S. Native objdump can inspect an existing binary through tool mode.",
	"ssa":       "Generate compiler SSA HTML for the selected function. Download ssa.html from artifacts.",
	"pgo":       "Build with -pgo=auto. Uses default.pgo in the main package if present; otherwise this is an ordinary build.",
	"asan":      "Address sanitizer. Requires a supported platform, cgo, and C compiler; the toolchain reports unsupported configurations.",
	"msan":      "Memory sanitizer. Requires a supported platform and compatible Clang environment.",
	"tools":     "List tools present in this machine's Go installation. This machine may lack optional commands such as native pprof or trace.",
	"tool":      "Run an explicitly supplied go tool command in a disposable repository copy, such as [\"go\",\"tool\",\"pprof\",\"-top\",\"cpu.pprof\"]. Only installed tools are available.",
	"run":       "Run the source or explicit local repository command without automatic instrumentation.",
}

func modeOptionLabel(mode string) string {
	switch mode {
	case "trace":
		return "Run + trace"
	case "profile":
		return "Collect profiles"
	default:
		return mode
	}
}

func modeOptionValue(label string) string {
	switch label {
	case "Run + trace":
		return "trace"
	case "Collect profiles":
		return "profile"
	default:
		return label
	}
}

func formatNS(n int64) string {
	switch {
	case n >= 1_000_000_000:
		return fmt.Sprintf("%.2f s", float64(n)/1e9)
	case n >= 1_000_000:
		return fmt.Sprintf("%.2f ms", float64(n)/1e6)
	default:
		return fmt.Sprintf("%.1f µs", float64(n)/1e3)
	}
}

func formatMiB(bytes float64) string {
	return fmt.Sprintf("%.2f MiB", bytes/(1024*1024))
}

func shortGoroutineName(name string) string {
	if i := strings.LastIndex(name, "/"); i >= 0 {
		name = name[i+1:]
	}
	return strings.TrimPrefix(name, "main.")
}

func isRuntimeGoroutine(name string) bool {
	return strings.HasPrefix(name, "runtime.") || strings.HasPrefix(name, "internal/runtime/")
}

func waitingTimeNS(t *analysis.Trace) int64 {
	if t == nil {
		return 0
	}
	var total int64
	for _, g := range t.Goroutines {
		if g == nil {
			continue
		}
		for _, seg := range g.Segments {
			if seg.State == "Waiting" && seg.End > seg.Start {
				total += seg.End - seg.Start
			}
		}
	}
	return total
}

func waterfallStateColor(state string) s.Color {
	switch state {
	case "Running":
		return s.Hex("#2563eb")
	case "Runnable":
		return s.Hex("#b45309")
	case "Waiting":
		return s.Hex("#0f766e")
	case "Syscall":
		return s.Hex("#7c3aed")
	default:
		return s.Hex("#cbd5e1")
	}
}

func waitReasonColor(reason string) s.Color {
	switch reason {
	case "":
		return waterfallStateColor("Waiting")
	case "chan receive":
		return s.Hex("#0f766e")
	case "chan send":
		return s.Hex("#059669")
	case "select":
		return s.Hex("#4f46e5")
	case "sleep":
		return s.Hex("#64748b")
	case "sync":
		return s.Hex("#db2777")
	case "network":
		return s.Hex("#0891b2")
	case "preempted":
		return s.Hex("#ca8a04")
	case "system goroutine wait":
		return s.Hex("#94a3b8")
	default:
		var hash uint32
		for _, r := range reason {
			hash = hash*31 + uint32(r)
		}
		return hslColor(float64(hash%360), 0.50, 0.38)
	}
}

func goroutineLaneColor(id int64) s.Color {
	hue := float64(((id * 47) % 360 + 360) % 360)
	return hslColor(hue, 0.55, 0.42)
}

func packageOf(name string) string {
	slash := strings.LastIndex(name, "/")
	rest := name
	if slash >= 0 {
		rest = name[slash+1:]
	}
	if dot := strings.Index(rest, "."); dot >= 0 {
		if slash >= 0 {
			return name[:slash+1+dot]
		}
		return rest[:dot]
	}
	return name
}

func packageColor(name string, lightness float64) s.Color {
	pkg := packageOf(name)
	var hash uint32
	for _, r := range pkg {
		hash = hash*31 + uint32(r)
	}
	return hslColor(float64(hash%360), 0.70, lightness/100.0)
}

func packageTileColor(name string) s.Color {
	return s.LightDark(packageColor(name, 74), packageColor(name, 30))
}

func hslColor(h, sat, l float64) s.Color {
	c := (1 - math.Abs(2*l-1)) * sat
	x := c * (1 - math.Abs(math.Mod(h/60.0, 2)-1))
	m := l - c/2
	var r1, g1, b1 float64
	switch {
	case h < 60:
		r1, g1, b1 = c, x, 0
	case h < 120:
		r1, g1, b1 = x, c, 0
	case h < 180:
		r1, g1, b1 = 0, c, x
	case h < 240:
		r1, g1, b1 = 0, x, c
	case h < 300:
		r1, g1, b1 = x, 0, c
	default:
		r1, g1, b1 = c, 0, x
	}
	return s.RGB(
		uint8(math.Round((r1+m)*255)),
		uint8(math.Round((g1+m)*255)),
		uint8(math.Round((b1+m)*255)),
	)
}

type timePoint struct {
	time  int64
	value float64
	event *analysis.Event
}

const (
	metricHeapObjects = "/memory/classes/heap/objects:bytes"
	metricHeapGoal    = "/gc/heap/goal:bytes"
)

func extractMetricSeries(tr *analysis.Trace) (heapPts, goalPts []timePoint) {
	if tr == nil {
		return nil, nil
	}
	for i := range tr.Events {
		ev := &tr.Events[i]
		if ev.Kind != "Metric" {
			continue
		}
		switch ev.Category {
		case metricHeapObjects:
			heapPts = append(heapPts, timePoint{time: ev.Time, value: float64(ev.Value), event: ev})
		case metricHeapGoal:
			goalPts = append(goalPts, timePoint{time: ev.Time, value: float64(ev.Value), event: ev})
		}
	}
	return heapPts, goalPts
}

func extractGoroutineCounts(tr *analysis.Trace) []timePoint {
	if tr == nil {
		return nil
	}
	type delta struct {
		time int64
		diff int
	}
	var changes []delta
	for _, g := range tr.Goroutines {
		if g == nil {
			continue
		}
		firstIdx := -1
		for i, seg := range g.Segments {
			if seg.State != "NotExist" {
				firstIdx = i
				break
			}
		}
		if firstIdx < 0 {
			continue
		}
		first := g.Segments[firstIdx]
		last := g.Segments[len(g.Segments)-1]
		changes = append(changes, delta{time: first.Start, diff: 1})
		if last.State == "NotExist" && last.Start > first.Start {
			changes = append(changes, delta{time: last.Start, diff: -1})
		}
	}
	sort.Slice(changes, func(i, j int) bool { return changes[i].time < changes[j].time })
	out := make([]timePoint, 0, len(changes))
	count := 0
	for _, ch := range changes {
		count += ch.diff
		out = append(out, timePoint{time: ch.time, value: float64(count)})
	}
	return out
}

type processorRun struct {
	g       int64
	segment analysis.Segment
}

type processorRow struct {
	p          int64
	runs       []processorRun
	goroutines int
}

func buildProcessorRows(tr *analysis.Trace) []processorRow {
	if tr == nil {
		return nil
	}
	byP := map[int64][]processorRun{}
	for _, g := range tr.Goroutines {
		if g == nil {
			continue
		}
		for _, seg := range g.Segments {
			if seg.State == "Running" && seg.P >= 0 && seg.End > seg.Start {
				byP[seg.P] = append(byP[seg.P], processorRun{g: g.ID, segment: seg})
			}
		}
	}
	out := make([]processorRow, 0, len(byP))
	for p, runs := range byP {
		seen := map[int64]bool{}
		for _, r := range runs {
			seen[r.g] = true
		}
		out = append(out, processorRow{p: p, runs: runs, goroutines: len(seen)})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].p < out[j].p })
	return out
}

type flameNode struct {
	name     string
	value    int64
	children []*flameNode
	byName   map[string]*flameNode
}

func buildProfileTree(p *analysis.Profile, sampleIndex int) *flameNode {
	root := &flameNode{name: "All samples", byName: map[string]*flameNode{}}
	if p == nil {
		return root
	}
	for _, sample := range p.Samples {
		if sampleIndex < 0 || sampleIndex >= len(sample.Values) {
			continue
		}
		val := sample.Values[sampleIndex]
		if val <= 0 {
			continue
		}
		root.value += val
		cur := root
		for i := len(sample.Stack) - 1; i >= 0; i-- {
			fn := sample.Stack[i]
			child := cur.byName[fn]
			if child == nil {
				child = &flameNode{name: fn, byName: map[string]*flameNode{}}
				cur.byName[fn] = child
				cur.children = append(cur.children, child)
			}
			child.value += val
			cur = child
		}
	}
	return root
}

type namedWeight struct {
	name  string
	value int64
}

type flameBlock struct {
	node  *flameNode
	depth int
	xFrac float32
	wFrac float32
}

func formatProfileWeight(val int64, unit string) string {
	switch unit {
	case "nanoseconds":
		switch {
		case val >= 1_000_000_000:
			return fmt.Sprintf("%.2f s", float64(val)/1e9)
		case val >= 1_000_000:
			return fmt.Sprintf("%.2f ms", float64(val)/1e6)
		case val >= 1_000:
			return fmt.Sprintf("%.2f µs", float64(val)/1e3)
		default:
			return fmt.Sprintf("%d ns", val)
		}
	case "bytes":
		switch {
		case val >= 1048576:
			return fmt.Sprintf("%.2f MiB", float64(val)/1048576)
		case val >= 1024:
			return fmt.Sprintf("%.2f KiB", float64(val)/1024)
		default:
			return fmt.Sprintf("%d B", val)
		}
	default:
		if unit == "" {
			return fmt.Sprintf("%d", val)
		}
		return fmt.Sprintf("%d %s", val, unit)
	}
}

func flameNodeSelf(n *flameNode) int64 {
	if n == nil {
		return 0
	}
	var childSum int64
	for _, c := range n.children {
		childSum += c.value
	}
	return max(0, n.value-childSum)
}

func findFlameNode(n *flameNode, name string) *flameNode {
	if n == nil {
		return nil
	}
	if n.name == name {
		return n
	}
	for _, c := range n.children {
		if got := findFlameNode(c, name); got != nil {
			return got
		}
	}
	return nil
}

func pathToFlameNode(node, target *flameNode) []*flameNode {
	if node == nil || target == nil {
		return nil
	}
	if node == target {
		return []*flameNode{node}
	}
	for _, c := range node.children {
		if p := pathToFlameNode(c, target); len(p) > 0 {
			return append([]*flameNode{node}, p...)
		}
	}
	return nil
}

func flameNeighbours(root *flameNode, targetName string) (callers, callees []namedWeight) {
	if root == nil || targetName == "" {
		return nil, nil
	}
	callerMap := map[string]int64{}
	calleeMap := map[string]int64{}
	var walk func(n, parent *flameNode)
	walk = func(n, parent *flameNode) {
		if n.name == targetName {
			if parent != nil {
				callerMap[parent.name] += n.value
			}
			for _, c := range n.children {
				calleeMap[c.name] += c.value
			}
		}
		for _, c := range n.children {
			walk(c, n)
		}
	}
	walk(root, nil)
	for k, v := range callerMap {
		callers = append(callers, namedWeight{name: k, value: v})
	}
	for k, v := range calleeMap {
		callees = append(callees, namedWeight{name: k, value: v})
	}
	sort.Slice(callers, func(i, j int) bool {
		if callers[i].value != callers[j].value {
			return callers[i].value > callers[j].value
		}
		return callers[i].name < callers[j].name
	})
	sort.Slice(callees, func(i, j int) bool {
		if callees[i].value != callees[j].value {
			return callees[i].value > callees[j].value
		}
		return callees[i].name < callees[j].name
	})
	return callers, callees
}

func topProfilePackages(p *analysis.Profile, idx int) []namedWeight {
	if p == nil {
		return nil
	}
	byPkg := map[string]int64{}
	for _, f := range p.Functions {
		flat := int64(0)
		if idx >= 0 && idx < len(f.Flat) {
			flat = f.Flat[idx]
		}
		if flat > 0 {
			byPkg[packageOf(f.Name)] += flat
		}
	}
	out := make([]namedWeight, 0, len(byPkg))
	for k, v := range byPkg {
		out = append(out, namedWeight{name: k, value: v})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].value != out[j].value {
			return out[i].value > out[j].value
		}
		return out[i].name < out[j].name
	})
	if len(out) > 6 {
		out = out[:6]
	}
	return out
}

func flameMatchWeight(p *analysis.Profile, idx int, query string) int64 {
	q := strings.ToLower(strings.TrimSpace(query))
	if p == nil || q == "" {
		return 0
	}
	var sum int64
	for _, s := range p.Samples {
		if idx < 0 || idx >= len(s.Values) || s.Values[idx] <= 0 {
			continue
		}
		for _, fn := range s.Stack {
			if strings.Contains(strings.ToLower(fn), q) {
				sum += s.Values[idx]
				break
			}
		}
	}
	return sum
}

func layoutFlameBlocks(root *flameNode, zoomName string) ([]flameBlock, int) {
	if root == nil || root.value <= 0 {
		return nil, 0
	}
	var zoomPath []*flameNode
	if zoomName != "" {
		if target := findFlameNode(root, zoomName); target != nil {
			zoomPath = pathToFlameNode(root, target)
		}
	}
	if len(zoomPath) == 0 {
		zoomPath = []*flameNode{root}
	}

	var blocks []flameBlock
	maxDepth := 0
	for depth, ancestor := range zoomPath[:len(zoomPath)-1] {
		blocks = append(blocks, flameBlock{node: ancestor, depth: depth, xFrac: 0, wFrac: 1})
		if depth > maxDepth {
			maxDepth = depth
		}
	}

	var walk func(n *flameNode, x, w float32, depth int)
	walk = func(n *flameNode, x, w float32, depth int) {
		blocks = append(blocks, flameBlock{node: n, depth: depth, xFrac: x, wFrac: w})
		if depth > maxDepth {
			maxDepth = depth
		}
		children := append([]*flameNode(nil), n.children...)
		sort.Slice(children, func(i, j int) bool { return children[i].name < children[j].name })
		offset := x
		for _, ch := range children {
			cw := w * (float32(ch.value) / float32(max(n.value, 1)))
			walk(ch, offset, cw, depth+1)
			offset += cw
		}
	}
	walk(zoomPath[len(zoomPath)-1], 0, 1, len(zoomPath)-1)
	return blocks, maxDepth
}

func parseCommandArgs(raw string) ([]string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}
	var args []string
	if err := json.Unmarshal([]byte(trimmed), &args); err != nil {
		return nil, fmt.Errorf("command must be a JSON string array: %w", err)
	}
	return args, nil
}

func statString(v any) string {
	switch x := v.(type) {
	case nil:
		return "n/a"
	case float64:
		if x == math.Trunc(x) {
			return fmt.Sprintf("%.0f", x)
		}
		return fmt.Sprintf("%.2f", x)
	case int:
		return fmt.Sprintf("%d", x)
	case int64:
		return fmt.Sprintf("%d", x)
	default:
		return fmt.Sprint(x)
	}
}

func reportHasSource(r *experiment.Report, current string) bool {
	return r != nil && r.Source != "" && r.Source == current
}
