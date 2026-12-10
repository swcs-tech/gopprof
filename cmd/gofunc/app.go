package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/atharvamhaske/gofunc/internal/analysis"
	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/labs"
	"github.com/atharvamhaske/gofunc/internal/server"
	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/editor"
)

type labPageKind string

const (
	pageHome      labPageKind = "home"
	pageWorkspace labPageKind = "workspace"
)

type labCategory struct {
	name  string
	items []labs.Lab
	open  *ui.Signal[bool]
}

type recentRun struct {
	id     int
	title  string
	report *experiment.Report
}

type distributedCapture struct {
	id     int
	name   string
	report *experiment.Report
}

// labWindow is the native lab: collapsible navigation sidebar, Home page,
// Go code editor, runtime controls, and observation views.
type labWindow struct {
	win          *mygo.Window
	page         *ui.Signal[labPageKind]
	collapsed    *ui.Signal[bool]
	settingsOpen *ui.Signal[bool]
	selectedLab  *ui.Signal[string]
	variant      *ui.Signal[string]
	activeView   *ui.Signal[string]

	catalog    []labs.Lab
	categories []labCategory
	runs       *ui.Signal[[]recentRun]
	nextRunID  int

	// Editor & runtime controls
	editorBuf   *editor.Buffer
	editorState *editor.State
	editorShare *ui.Signal[float32]
	copied      *ui.Signal[bool]
	mode        *ui.Signal[string]
	modeLabel   *ui.Signal[string]
	procsLabel  *ui.Signal[string]
	gogcLabel   *ui.Signal[string]

	// Pattern parameters & prediction
	paramJobs    *ui.Signal[string]
	paramWorkers *ui.Signal[string]
	paramBuffer  *ui.Signal[string]
	paramDelayMS *ui.Signal[string]
	predictOpen  *ui.Signal[bool]
	prediction   *ui.Signal[string]
	showAnswer   *ui.Signal[bool]

	// Execution & report state
	path           *ui.Signal[string]
	name           *ui.Signal[string]
	notice         *ui.Signal[string]
	busy           *ui.Signal[bool]
	report         *ui.Signal[*experiment.Report]
	previousReport *ui.Signal[*experiment.Report]
	trace          *ui.Signal[*analysis.Trace]
	notesOpen      *ui.Signal[bool]
	statsOpen      *ui.Signal[bool]

	cancelMu  sync.Mutex
	runCancel context.CancelFunc

	// Timeline / G-M-P / Profiles / Secondary view state
	filter            *ui.Signal[string]
	runtimeRows       *ui.Signal[bool]
	timelineZoom      *ui.Signal[int]
	playing           *ui.Signal[bool]
	progress          *ui.Signal[float64]
	chosenEvent       *ui.Signal[*analysis.Event]
	inspectorOpen     *ui.Signal[bool]
	totalsNoteOpen    *ui.Signal[bool]
	runningEventsOpen *ui.Signal[bool]
	creationOpen      *ui.Signal[bool]
	schedulerPage     *ui.Signal[int]

	visibleGoroutines *ui.Memo[[]*analysis.Goroutine]
	schedulerRows     *ui.Memo[[]*analysis.Goroutine]
	selectedSegment   *ui.Memo[*analysis.Segment]

	profileKey         *ui.Signal[string]
	profileSampleLabel *ui.Signal[string]
	profileSampleIdx   *ui.Signal[int]
	profileSearch      *ui.Signal[string]
	flameZoomPath      *ui.Signal[string]
	flameSelected      *ui.Signal[string]

	ssaFn       *ui.Signal[string]
	repoDir     *ui.Signal[string]
	repoEntry   *ui.Signal[string]
	repoCommand *ui.Signal[string]
	distributed *ui.Signal[[]distributedCapture]

	// Challenges state
	challengeTrack      *ui.Signal[string]
	challengeSelectedID *ui.Signal[string]
	challengeSearchOpen *ui.Signal[bool]
	challengeQuery      *ui.Signal[string]
}

var (
	colorSidebarBg    = s.LightDark(s.Hex("#ececee"), s.Hex("#0f0f0f"))
	colorMainBg       = s.LightDark(s.Hex("#ffffff"), s.Hex("#171717"))
	colorNavActiveBg  = s.LightDark(s.Hex("#ffffff"), s.Hex("#262626"))
	colorNavText      = s.LightDark(s.Hex("#525252"), s.Hex("#a3a3a3"))
	colorNavActiveTxt = s.LightDark(s.Hex("#0a0a0a"), s.Hex("#fafafa"))
	colorNavHover     = s.LightDark(s.RGBA(0, 0, 0, 0.04), s.RGBA(255, 255, 255, 0.06))
	colorMutedLabel   = s.LightDark(s.Hex("#a3a3a3"), s.Hex("#737373"))
	colorBadgeBg      = s.LightDark(s.Hex("#e4e4e7"), s.Hex("#262626"))
	colorBannerBg     = s.LightDark(s.Hex("#f4f4f5"), s.Hex("#262626"))
	colorBannerBtnBg  = s.LightDark(s.Hex("#ffffff"), s.Hex("#171717"))
	colorBrandBlue    = s.Hex("#0055ff")
	colorBrandBlueHov = s.Hex("#004be0")
	colorCardBorder   = s.LightDark(s.Hex("#e5e5e5"), s.Hex("#262626"))
	colorPatternRail  = s.LightDark(s.Hex("#d4d4d8"), s.Hex("#3f3f46"))

	sidebarTransition = &ui.Transition{
		Animation: ui.Animation{Duration: 220 * time.Millisecond, Ease: ui.EaseOut},
		Width:     true,
	}
)

func gofuncLightTheme() *ui.Theme {
	t := ui.LightTheme()
	t.Background = s.Hex("#ffffff")
	t.Surface = s.Hex("#f4f4f5")
	t.SurfaceHover = s.Hex("#e4e4e7")
	t.SurfacePressed = s.Hex("#d4d4d8")
	t.Border = s.Hex("#e5e5e5")
	t.Text = s.Hex("#0a0a0a")
	t.TextMuted = s.Hex("#525252")
	t.Accent = s.Hex("#0055ff")
	t.AccentHover = s.Hex("#004be0")
	t.AccentPressed = s.Hex("#0045cf")
	return t
}

func gofuncDarkTheme() *ui.Theme {
	t := ui.DarkTheme()
	t.Background = s.Hex("#171717")
	t.Surface = s.Hex("#262626")
	t.SurfaceHover = s.Hex("#323236")
	t.SurfacePressed = s.Hex("#3c3c41")
	t.Border = s.Hex("#2e2e32")
	t.Text = s.Hex("#fafafa")
	t.TextMuted = s.Hex("#a3a3a3")
	t.Accent = s.Hex("#0055ff")
	t.AccentHover = s.Hex("#1d6bff")
	t.AccentPressed = s.Hex("#0045cf")
	return t
}

func newLabWindow() *labWindow {
	all, _ := labs.All()
	var cats []labCategory
	byName := map[string]int{}
	for _, item := range all {
		idx, ok := byName[item.Category]
		if !ok {
			idx = len(cats)
			byName[item.Category] = idx
			cats = append(cats, labCategory{name: item.Category, open: ui.NewSignal(false)})
		}
		cats[idx].items = append(cats[idx].items, item)
	}

	buf := editor.NewBuffer(starterSource)
	buf.SetLanguage(editor.LanguageFor("main.go"))

	firstChallengeID := ""
	if len(allChallenges) > 0 {
		firstChallengeID = allChallenges[0].ID
	}

	l := &labWindow{
		page:         ui.NewSignal(pageHome),
		collapsed:    ui.NewSignal(false),
		settingsOpen: ui.NewSignal(false),
		selectedLab:  ui.NewSignal(""),
		variant:      ui.NewSignal("minimal"),
		activeView:   ui.NewSignal(viewTimeline),

		catalog:    all,
		categories: cats,
		runs:       ui.NewSignalFunc([]recentRun(nil), nil),

		editorBuf:   buf,
		editorShare: ui.NewSignal[float32](58),
		copied:      ui.NewSignal(false),
		mode:        ui.NewSignal("trace"),
		modeLabel:   ui.NewSignal(modeOptionLabel("trace")),
		procsLabel:  ui.NewSignal("2"),
		gogcLabel:   ui.NewSignal("100"),

		paramJobs:    ui.NewSignal("8"),
		paramWorkers: ui.NewSignal("3"),
		paramBuffer:  ui.NewSignal("2"),
		paramDelayMS: ui.NewSignal("8"),
		predictOpen:  ui.NewSignal(false),
		prediction:   ui.NewSignal(""),
		showAnswer:   ui.NewSignal(false),

		path:           ui.NewSignal(""),
		name:           ui.NewSignal(""),
		notice:         ui.NewSignal(""),
		busy:           ui.NewSignal(false),
		report:         ui.NewSignalFunc[*experiment.Report](nil, nil),
		previousReport: ui.NewSignalFunc[*experiment.Report](nil, nil),
		trace:          ui.NewSignalFunc[*analysis.Trace](nil, nil),
		notesOpen:      ui.NewSignal(false),
		statsOpen:      ui.NewSignal(false),

		filter:            ui.NewSignal(""),
		runtimeRows:       ui.NewSignal(false),
		timelineZoom:      ui.NewSignal(1),
		playing:           ui.NewSignal(false),
		progress:          ui.NewSignal(100.0),
		chosenEvent:       ui.NewSignalFunc[*analysis.Event](nil, nil),
		inspectorOpen:     ui.NewSignal(true),
		totalsNoteOpen:    ui.NewSignal(false),
		runningEventsOpen: ui.NewSignal(false),
		creationOpen:      ui.NewSignal(false),
		schedulerPage:     ui.NewSignal(0),

		profileKey:         ui.NewSignal(""),
		profileSampleLabel: ui.NewSignal(""),
		profileSampleIdx:   ui.NewSignal(0),
		profileSearch:      ui.NewSignal(""),
		flameZoomPath:      ui.NewSignal(""),
		flameSelected:      ui.NewSignal(""),

		ssaFn:       ui.NewSignal("main"),
		repoDir:     ui.NewSignal(""),
		repoEntry:   ui.NewSignal("."),
		repoCommand: ui.NewSignal(`["go","test","."]`),
		distributed: ui.NewSignalFunc([]distributedCapture(nil), nil),

		challengeTrack:      ui.NewSignal("Fly.io"),
		challengeSelectedID: ui.NewSignal(firstChallengeID),
		challengeSearchOpen: ui.NewSignal(false),
		challengeQuery:      ui.NewSignal(""),
	}

	l.editorState = &editor.State{
		Buffer:       buf,
		Font:         editor.Font{Size: 13.5},
		LineHeight:   1.65,
		GutterDigits: 2,
		Label:        "Go source editor",
		OnInput: func(ev editor.InputEvent) bool {
			if ev.Kind == editor.InputKeyDown && ev.Key == ui.KeyEnter && ev.Mods == ui.Cmd {
				l.runExperiment(ui.Current(), nil)
				return true
			}
			return false
		},
	}

	l.visibleGoroutines = ui.NewMemoFunc(func() []*analysis.Goroutine {
		tr := l.trace.Get()
		if tr == nil {
			return nil
		}
		incRuntime := l.runtimeRows.Get()
		q := strings.ToLower(strings.TrimSpace(l.filter.Get()))
		var out []*analysis.Goroutine
		for _, g := range tr.Goroutines {
			if g == nil {
				continue
			}
			if !incRuntime && isRuntimeGoroutine(g.Name) {
				continue
			}
			if q != "" && !strings.Contains(strings.ToLower(fmt.Sprintf("%d %s", g.ID, g.Name)), q) {
				continue
			}
			out = append(out, g)
		}
		return out
	}, nil)

	l.schedulerRows = ui.NewMemoFunc(func() []*analysis.Goroutine {
		tr := l.trace.Get()
		if tr == nil {
			return nil
		}
		q := strings.ToLower(strings.TrimSpace(l.filter.Get()))
		var out []*analysis.Goroutine
		for _, g := range tr.Goroutines {
			if g == nil {
				continue
			}
			if q != "" && !strings.Contains(strings.ToLower(fmt.Sprintf("%d %s", g.ID, g.Name)), q) {
				continue
			}
			out = append(out, g)
		}
		return out
	}, nil)

	l.selectedSegment = ui.NewMemoFunc(func() *analysis.Segment {
		ev := l.chosenEvent.Get()
		tr := l.trace.Get()
		if ev == nil || tr == nil {
			return nil
		}
		for _, g := range tr.Goroutines {
			if g == nil || g.ID != ev.G {
				continue
			}
			for i := range g.Segments {
				if g.Segments[i].Event == ev.ID {
					return &g.Segments[i]
				}
			}
		}
		return nil
	}, nil)

	return l
}

func (l *labWindow) eventByID(id int) *analysis.Event {
	tr := l.trace.Peek()
	if tr == nil || id < 0 || id >= len(tr.Events) {
		return nil
	}
	return &tr.Events[id]
}

func (l *labWindow) selectEvent(ev *analysis.Event) {
	if ev == nil {
		return
	}
	l.chosenEvent.Set(ev)
	l.inspectorOpen.Set(true)
	r := l.report.Peek()
	if r != nil && r.Source != "" && r.Source == l.editorBuf.String() {
		frames := append(append([]analysis.Frame(nil), ev.Stack...), ev.ResourceStack...)
		for _, f := range frames {
			if strings.HasSuffix(f.File, "/main.go") || strings.HasSuffix(f.File, "\\main.go") || f.File == "main.go" {
				line := int(f.Line) - 1
				if line >= 0 && line < l.editorBuf.LineCount() {
					start := l.editorBuf.Offset(editor.Pos{Line: line, Col: 0})
					end := l.editorBuf.Offset(editor.Pos{Line: line, Col: len(l.editorBuf.Line(line))})
					l.editorState.Select(start, end)
					l.editorState.ScrollTo(line)
				}
				break
			}
		}
	}
}

func (l *labWindow) setMode(m string) {
	l.mode.Set(m)
	l.modeLabel.Set(modeOptionLabel(m))
}

func (l *labWindow) setSource(code string) {
	l.editorBuf.Reset(code)
}

func (l *labWindow) applyParam(key string, sig *ui.Signal[string], minVal, maxVal int) {
	n, err := strconv.Atoi(strings.TrimSpace(sig.Peek()))
	if err != nil {
		return
	}
	n = max(minVal, min(maxVal, n))
	sig.Set(strconv.Itoa(n))
	lines := strings.Split(l.editorBuf.String(), "\n")
	prefix := "const " + key + " = "
	changed := false
	for i, line := range lines {
		if strings.HasPrefix(line, prefix) {
			lines[i] = prefix + strconv.Itoa(n)
			changed = true
		}
	}
	if changed {
		l.setSource(strings.Join(lines, "\n"))
	}
}

func (l *labWindow) switchVariant(v string) {
	item, ok := l.findLab(l.selectedLab.Peek())
	if !ok {
		return
	}
	l.variant.Set(v)
	if src, exists := item.Variants[v]; exists {
		l.setSource(src)
	}
	l.showAnswer.Set(false)
	l.notice.Set("")
}

func (l *labWindow) clearCapture() {
	l.stopExperiment()
	l.report.Set(nil)
	l.trace.Set(nil)
	l.chosenEvent.Set(nil)
	l.playing.Set(false)
	l.progress.Set(100)
	l.timelineZoom.Set(1)
}

// applyReport sets r as the active report while moving the prior report to previousReport.
func (l *labWindow) applyReport(r *experiment.Report) {
	if r == nil {
		return
	}
	if prev := l.report.Peek(); prev != nil {
		l.previousReport.Set(prev)
	}
	l.report.Set(r)
	l.trace.Set(r.Trace)
	l.chosenEvent.Set(nil)
	l.playing.Set(false)
	l.progress.Set(100)
	l.timelineZoom.Set(1)
	l.schedulerPage.Set(0)
	firstProf := ""
	firstSample := ""
	if len(r.Profiles) > 0 {
		keys := make([]string, 0, len(r.Profiles))
		for k := range r.Profiles {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		firstProf = keys[0]
		if prof := r.Profiles[firstProf]; prof != nil && len(prof.Types) > 0 {
			unit := ""
			if len(prof.Units) > 0 {
				unit = prof.Units[0]
			}
			firstSample = prof.Types[0] + " · " + unit
		}
	}
	l.profileKey.Set(firstProf)
	l.profileSampleLabel.Set(firstSample)
	l.profileSampleIdx.Set(0)
	l.flameZoomPath.Set("")
	l.flameSelected.Set("")
	l.notice.Set("")
	if r.Source != "" {
		l.setSource(r.Source)
	}
}

// load replaces the window's capture and opens the Workspace view.
func (l *labWindow) load(name string, r *experiment.Report) error {
	if r == nil {
		return errors.New("empty capture")
	}
	if r.Trace == nil && len(r.Profiles) == 0 && r.Mode == "profile" {
		return errors.New("this capture has no trace: capture with -mode trace")
	}
	if r.Trace != nil {
		hasIntervals := false
		for _, g := range r.Trace.Goroutines {
			if g != nil && len(g.Segments) > 0 {
				hasIntervals = true
				break
			}
		}
		if !hasIntervals {
			return errors.New("trace has no goroutine intervals")
		}
	}
	l.name.Set(name)
	l.applyReport(r)
	l.page.Set(pageWorkspace)
	switch {
	case r.Trace != nil:
		l.activeView.Set(viewTimeline)
	case len(r.Profiles) > 0:
		l.activeView.Set(viewProfiles)
	case r.Mode == "escape" || r.Mode == "asm" || r.Mode == "ssa":
		l.activeView.Set(viewCompiler)
	default:
		if l.activeView.Peek() == viewChallenges {
			l.activeView.Set(viewTimeline)
		}
	}
	l.nextRunID++
	runID := l.nextRunID
	l.runs.Update(func(old []recentRun) []recentRun {
		next := append(append([]recentRun(nil), old...), recentRun{id: runID, title: name, report: r})
		if len(next) > 8 {
			next = next[len(next)-8:]
		}
		return next
	})
	return nil
}

func (l *labWindow) goHome() {
	l.selectedLab.Set("")
	l.page.Set(pageHome)
}

func (l *labWindow) startExperiment() {
	l.clearCapture()
	l.selectedLab.Set("")
	l.name.Set("")
	l.setSource(starterSource)
	l.setMode("trace")
	l.notice.Set("")
	l.filter.Set("")
	l.prediction.Set("")
	l.showAnswer.Set(false)
	l.page.Set(pageWorkspace)
	l.activeView.Set(viewTimeline)
}

func (l *labWindow) openChallenges() {
	l.selectedLab.Set("")
	l.page.Set(pageWorkspace)
	l.activeView.Set(viewChallenges)
}

func (l *labWindow) chooseLab(item labs.Lab) {
	l.clearCapture()
	l.selectedLab.Set(item.ID)
	l.variant.Set("minimal")
	l.name.Set(item.Title)
	l.paramJobs.Set("8")
	l.paramWorkers.Set("3")
	l.paramBuffer.Set("2")
	l.paramDelayMS.Set("8")
	if src, ok := item.Variants["minimal"]; ok {
		l.setSource(src)
	}
	l.showAnswer.Set(false)
	l.prediction.Set("")
	l.notice.Set("")
	l.page.Set(pageWorkspace)
	if l.activeView.Peek() == viewChallenges {
		l.activeView.Set(viewTimeline)
	}
}

func (l *labWindow) findLab(id string) (labs.Lab, bool) {
	for _, item := range l.catalog {
		if item.ID == id {
			return item, true
		}
	}
	return labs.Lab{}, false
}

func (l *labWindow) currentLab() (labs.Lab, bool) {
	id := l.selectedLab.Get()
	if id == "" {
		return labs.Lab{}, false
	}
	return l.findLab(id)
}

func (l *labWindow) featuredLabs() []labs.Lab {
	var out []labs.Lab
	for _, id := range []string{"worker-pool", "fan-in", "pipeline"} {
		if item, ok := l.findLab(id); ok {
			out = append(out, item)
		}
	}
	if len(out) == 0 && len(l.catalog) > 0 {
		return l.catalog[:min(3, len(l.catalog))]
	}
	return out
}

func (l *labWindow) stopExperiment() {
	l.cancelMu.Lock()
	cancel := l.runCancel
	l.runCancel = nil
	l.cancelMu.Unlock()
	if cancel != nil {
		cancel()
	}
}

func (l *labWindow) start(c *ui.Context, name string, work func(context.Context) (*experiment.Report, error)) {
	if l.busy.Peek() {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	l.cancelMu.Lock()
	l.runCancel = cancel
	l.cancelMu.Unlock()

	l.busy.Set(true)
	l.notice.Set("")
	go func() {
		defer cancel()
		r, err := work(ctx)
		if c == nil {
			return
		}
		c.Post(func() {
			l.cancelMu.Lock()
			l.runCancel = nil
			l.cancelMu.Unlock()
			l.busy.Set(false)
			if err != nil {
				if errors.Is(err, context.Canceled) {
					l.notice.Set("Experiment canceled.")
				} else {
					l.notice.Set(err.Error())
				}
				return
			}
			if err := l.load(name, r); err != nil {
				l.notice.Set(err.Error())
			}
		})
	}()
}

func (l *labWindow) runExperiment(c *ui.Context, overrides map[string]string) {
	mode := l.mode.Peek()
	if m, ok := overrides["mode"]; ok && m != "" {
		mode = m
	}
	procs, _ := strconv.Atoi(l.procsLabel.Peek())
	if pStr, ok := overrides["gomaxprocs"]; ok {
		if p, err := strconv.Atoi(pStr); err == nil {
			procs = p
		}
	}
	gogc, _ := strconv.Atoi(l.gogcLabel.Peek())
	fn := ""
	if f, ok := overrides["function"]; ok {
		fn = f
	} else if mode == "ssa" || mode == "fuzz" {
		fn = l.ssaFn.Peek()
	}

	view := l.activeView.Peek()
	dir := strings.TrimSpace(l.repoDir.Peek())
	if len(overrides) == 0 && (view == viewRepository || (view == viewTools && dir != "")) {
		if dir == "" {
			l.notice.Set("Enter a repository directory path first.")
			return
		}
		var cmdArgs []string
		if view == viewRepository || mode == "tool" || mode == "run" {
			var err error
			cmdArgs, err = parseCommandArgs(l.repoCommand.Peek())
			if err != nil {
				l.notice.Set(err.Error())
				return
			}
		}
		entry := strings.TrimSpace(l.repoEntry.Peek())
		if entry == "" {
			entry = "."
		}
		l.start(c, filepath.Base(dir), func(ctx context.Context) (*experiment.Report, error) {
			return server.Execute(ctx, server.RunRequest{
				Request: experiment.Request{
					Dir:        dir,
					Entry:      entry,
					Command:    cmdArgs,
					Mode:       mode,
					Function:   fn,
					GOMAXPROCS: procs,
					GOGC:       gogc,
					TimeoutMS:  120000,
				},
			})
		})
		return
	}

	title := "Scratch experiment"
	if item, ok := l.findLab(l.selectedLab.Peek()); ok {
		title = item.Title
	}
	src := l.editorBuf.String()
	l.start(c, title, func(ctx context.Context) (*experiment.Report, error) {
		return server.Execute(ctx, server.RunRequest{
			Request: experiment.Request{
				Source:     src,
				Mode:       mode,
				Function:   fn,
				GOMAXPROCS: procs,
				GOGC:       gogc,
				TimeoutMS:  120000,
			},
		})
	})
}

func (l *labWindow) runRepositoryExperiment(c *ui.Context) {
	dir := strings.TrimSpace(l.repoDir.Peek())
	if dir == "" {
		l.notice.Set("Enter a repository directory path first.")
		return
	}
	cmdArgs, err := parseCommandArgs(l.repoCommand.Peek())
	if err != nil {
		l.notice.Set(err.Error())
		return
	}
	entry := strings.TrimSpace(l.repoEntry.Peek())
	if entry == "" {
		entry = "."
	}
	mode := l.mode.Peek()
	procs, _ := strconv.Atoi(l.procsLabel.Peek())
	gogc, _ := strconv.Atoi(l.gogcLabel.Peek())
	l.start(c, filepath.Base(dir), func(ctx context.Context) (*experiment.Report, error) {
		return server.Execute(ctx, server.RunRequest{
			Request: experiment.Request{
				Dir:        dir,
				Entry:      entry,
				Command:    cmdArgs,
				Mode:       mode,
				GOMAXPROCS: procs,
				GOGC:       gogc,
				TimeoutMS:  120000,
			},
		})
	})
}

func readArtifactFile(path string) (*experiment.Report, error) {
	ext := strings.ToLower(filepath.Ext(path))
	if ext == ".json" {
		return readCapture(path)
	}
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, analysis.MaxArtifactBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > analysis.MaxArtifactBytes {
		return nil, errors.New("artifact exceeds 64 MiB")
	}
	if ext == ".pprof" || ext == ".prof" {
		p, err := analysis.ParseProfile(data)
		if err != nil {
			return nil, err
		}
		return &experiment.Report{
			Schema:   1,
			Mode:     "profile",
			Output:   "Profile parsed locally.",
			Profiles: map[string]*analysis.Profile{filepath.Base(path): p},
		}, nil
	}
	tr, err := analysis.ParseTrace(data)
	if err != nil {
		return nil, err
	}
	return &experiment.Report{Schema: 1, Mode: "trace", Trace: tr}, nil
}

func (l *labWindow) openFile(c *ui.Context) {
	path := filepath.Clean(strings.TrimSpace(l.path.Peek()))
	if path == "." || path == "" {
		l.notice.Set("Enter the path of a capture JSON first.")
		return
	}
	l.start(c, filepath.Base(path), func(_ context.Context) (*experiment.Report, error) {
		return readArtifactFile(path)
	})
}

func (l *labWindow) importArtifact(c *ui.Context) {
	if l.busy.Peek() {
		return
	}
	go func() {
		paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
			Title: "Import capture or trace",
			Filters: []mygo.FileFilter{
				{Name: "Captures & Traces", Extensions: []string{"json", "trace", "out", "pprof", "prof"}},
			},
		})
		if err != nil || len(paths) == 0 || c == nil {
			return
		}
		chosen := paths[0]
		c.Post(func() {
			l.path.Set(chosen)
			l.openFile(c)
		})
	}()
}

func (l *labWindow) importDistributed(c *ui.Context) {
	go func() {
		paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
			Title: "Add process capture",
			Filters: []mygo.FileFilter{
				{Name: "Captures & Traces", Extensions: []string{"json", "trace", "out"}},
			},
		})
		if err != nil || len(paths) == 0 || c == nil {
			return
		}
		chosen := paths[0]
		rep, err := readArtifactFile(chosen)
		c.Post(func() {
			if err != nil {
				l.notice.Set(err.Error())
				return
			}
			l.nextRunID++
			id := l.nextRunID
			l.distributed.Update(func(old []distributedCapture) []distributedCapture {
				return append(append([]distributedCapture(nil), old...), distributedCapture{
					id:     id,
					name:   filepath.Base(chosen),
					report: rep,
				})
			})
		})
	}()
}

func (l *labWindow) browseRepository(c *ui.Context) {
	go func() {
		paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
			Title:     "Open Go repository",
			Directory: true,
		})
		if err != nil || len(paths) == 0 || c == nil {
			return
		}
		dir := paths[0]
		c.Post(func() {
			l.repoDir.Set(dir)
		})
	}()
}

func (l *labWindow) openRepository(c *ui.Context) {
	if l.busy.Peek() {
		return
	}
	go func() {
		paths, err := mygo.Dialog.Open(mygo.OpenDialogOptions{
			Title:     "Open Go repository",
			Directory: true,
		})
		if err != nil || len(paths) == 0 || c == nil {
			return
		}
		dir := paths[0]
		c.Post(func() {
			l.repoDir.Set(dir)
			l.page.Set(pageWorkspace)
			l.selectedLab.Set("")
			l.runRepositoryExperiment(c)
		})
	}()
}

func (l *labWindow) exportReport(c *ui.Context) {
	r := l.report.Peek()
	if r == nil {
		return
	}
	data, err := json.MarshalIndent(r, "", "  ")
	if err != nil {
		l.notice.Set(err.Error())
		return
	}
	go func() {
		out, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
			Title:       "Export experiment report",
			DefaultPath: "experiment.gofunc.json",
		})
		if err != nil || out == "" {
			return
		}
		if werr := os.WriteFile(out, data, 0o600); werr != nil && c != nil {
			c.Post(func() { l.notice.Set(werr.Error()) })
		}
	}()
}

func (l *labWindow) saveArtifact(name string, data []byte) {
	go func() {
		out, err := mygo.Dialog.Save(mygo.SaveDialogOptions{
			Title:       "Save artifact",
			DefaultPath: name,
		})
		if err != nil || out == "" {
			return
		}
		_ = os.WriteFile(out, data, 0o600)
	}()
}

func (l *labWindow) view() {
	ui.Shortcut(ui.Cmd, ui.KeyEnter, func() {
		if l.page.Peek() == pageWorkspace {
			l.runExperiment(ui.Current(), nil)
		}
	})
	ui.Shortcut(ui.Cmd, ui.KeyK, func() {
		if l.page.Peek() == pageWorkspace && l.activeView.Peek() == viewChallenges {
			l.challengeQuery.Set("")
			l.challengeSearchOpen.Set(!l.challengeSearchOpen.Peek())
		}
	})
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Height(s.Fill), s.Background(colorSidebarBg))).Children(func() {
		l.titleBar()
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Grow(1), s.Overflow(s.Clip))).Children(func() {
			l.sidebar()
			l.mainShell()
		})
	})
	l.settingsDialog()
	l.challengeSearchDialog()
}

func (l *labWindow) titleBar() {
	c := ui.Current()
	bar := c.TitleBar()
	ui.Row().DragWindow().Label("Window title bar").Style(s.Of(
		s.Width(s.Fill),
		s.Background(colorSidebarBg),
		s.Align(s.Center),
		s.NoShrink(true),
		s.Dynamic(func() s.Attr {
			b := bar.Get()
			return s.Of(s.Height(max(b.Height, 36)), s.Padding(0, b.Right, 0, b.Left))
		}),
	)).Children(func() {
		// Centered title across the full bar; placed before the logo so the
		// top-left home button keeps hit-test priority.
		ui.Row().Style(s.Of(
			s.Position(s.Absolute), s.Top(0), s.Right(0), s.Bottom(0), s.Left(0),
			s.Justify(s.Center), s.Align(s.Center),
		)).Children(func() {
			ui.Text("gopprof").Style(s.Of(
				s.FontSize(13), s.FontWeight(s.Semibold), s.TextColor(colorNavActiveTxt),
			))
		})

		// Top-left logo
		ui.Row().Style(s.Of(s.Align(s.Center), s.Padding(0, 0, 0, 10))).Children(func() {
			ui.ButtonBase().Label("gopprof home").Tooltip("Home").OnClick(l.goHome).
				Style(s.Of(s.Padding(2, 6), s.Radius(6), s.Hover(s.Background(colorNavHover)))).
				Children(func() {
					ui.Image(iconGopherHat).Style(s.Of(s.Width(16), s.Height(24)))
				})
		})
	})
}

func (l *labWindow) sidebar() {
	ui.Column().Style(
		s.Of(s.Height(s.Fill), s.Background(colorSidebarBg), s.Overflow(s.Clip), s.NoShrink(true),
			ui.Animate(sidebarTransition),
			s.Dynamic(func() s.Attr {
				if l.collapsed.Get() {
					return s.Of(s.Width(52), s.Padding(8, 8, 12, 8), s.Align(s.Center))
				}
				return s.Of(s.Width(225), s.Padding(8, 12, 12, 12), s.Align(s.Stretch))
			}),
		),
	).Children(func() {
		ui.Row().Style(s.Of(s.Height(32), s.Align(s.Center), s.Margin(0, 0, 10, 0), s.NoShrink(true),
			s.Dynamic(func() s.Attr {
				if l.collapsed.Get() {
					return s.Justify(s.Center)
				}
				return s.Width(s.Fill)
			}),
		)).Children(func() {
			ui.Show(func() bool { return !l.collapsed.Get() }, func() {
				ui.Spacer()
			})
			ui.ButtonBase().
				Label(func() string {
					if l.collapsed.Get() {
						return "Expand sidebar"
					}
					return "Collapse sidebar"
				}).
				Tooltip(func() string {
					if l.collapsed.Get() {
						return "Expand sidebar"
					}
					return "Collapse sidebar"
				}).
				OnClick(func() { l.collapsed.Set(!l.collapsed.Peek()) }).
				Style(s.Of(s.Width(32), s.Height(32), s.Radius(8), s.TextColor(colorNavText),
					s.Hover(s.Background(colorNavHover)),
				)).
				Children(func() {
					ui.Icon(func() *ui.SVG {
						if l.collapsed.Get() {
							return iconPanelLeftOpen
						}
						return iconPanelLeftClose
					}).Style(s.Of(s.Width(18), s.Height(18)))
				})
		})

		l.navItem("Home", iconHouse,
			func() bool { return l.page.Get() == pageHome },
			l.goHome,
		)

		ui.Show(func() bool { return !l.collapsed.Get() }, func() {
			ui.Text("Workspace").Style(s.Of(
				s.FontSize(11), s.FontWeight(s.Medium), s.TextColor(colorMutedLabel),
				s.Padding(16, 10, 6, 10), s.NoShrink(true),
			))
		})

		l.navItem("Scratch experiment", iconFlaskConical,
			func() bool {
				return l.page.Get() == pageWorkspace && l.selectedLab.Get() == "" && l.activeView.Get() != viewChallenges
			},
			l.startExperiment,
		)
		l.navItem("Import artifact", iconUpload,
			func() bool { return false },
			func() { l.importArtifact(ui.Current()) },
		)
		l.navItem("Challenges", iconBookOpen,
			func() bool { return l.page.Get() == pageWorkspace && l.activeView.Get() == viewChallenges },
			l.openChallenges,
		)

		ui.Show(l.collapsed, func() {
			l.navItem("Concurrency patterns", iconLayers,
				func() bool { return false },
				func() { l.collapsed.Set(false) },
			)
			ui.Spacer()
		})

		ui.Show(func() bool { return !l.collapsed.Get() }, func() {
			ui.Row().Style(s.Of(s.Align(s.Center), s.Padding(18, 10, 8, 10), s.NoShrink(true))).Children(func() {
				ui.Text("Patterns").Style(s.Of(s.FontSize(11), s.FontWeight(s.Medium), s.TextColor(colorMutedLabel)))
				ui.Spacer()
				ui.Box().Style(s.Of(s.Padding(1, 6), s.Radius(4), s.Background(colorBadgeBg))).Children(func() {
					ui.Textf("%d", len(l.catalog)).Style(s.Of(s.FontSize(11), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
				})
			})
			ui.ScrollView().Style(s.Of(s.Grow(1), s.Width(s.Fill))).Children(func() {
				ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(2), s.Padding(0, 0, 8, 0))).Children(func() {
					for _, cat := range l.categories {
						l.patternCategory(cat)
					}
				})
			})
		})

		ui.Row().Style(s.Of(
			s.Align(s.Center), s.Gap(8), s.Padding(10, 4, 2, 4), s.NoShrink(true),
			s.Dynamic(func() s.Attr {
				if l.collapsed.Get() {
					return s.Justify(s.Center)
				}
				return s.Width(s.Fill)
			}),
		)).Children(func() {
			ui.Show(func() bool { return !l.collapsed.Get() }, func() {
				ui.Box().Style(s.Of(
					s.Width(8), s.Height(8), s.Radius(999), s.NoShrink(true),
					s.Background(colorBrandBlue),
				))
				ui.Column().Style(s.Of(s.Grow(1), s.Gap(1))).Children(func() {
					ui.Text("Local runtime connected").Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium), s.SingleLine(true)))
					ui.Text("Your code runs on your machine").Style(s.Of(s.FontSize(11), s.TextColor(colorNavText), s.SingleLine(true)))
				})
				ui.ButtonBase().Label("Toggle theme").Tooltip("Toggle theme").
					OnClick(func() {
						c := ui.Current()
						if c.Theme().Dark {
							c.SetTheme(gofuncLightTheme())
							if l.win != nil {
								l.win.SetWindowButtonsTheme(mygo.ThemeLight)
							}
						} else {
							c.SetTheme(gofuncDarkTheme())
							if l.win != nil {
								l.win.SetWindowButtonsTheme(mygo.ThemeDark)
							}
						}
					}).
					Style(s.Of(s.Width(28), s.Height(28), s.Radius(6), s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))).
					Children(func() {
						ui.Icon(iconContrast).Style(s.Of(s.Width(16), s.Height(16)))
					})
			})
			ui.ButtonBase().Label("Runner settings").Tooltip("Runner settings").
				OnClick(func() { l.settingsOpen.Set(true) }).
				Style(s.Of(s.Width(28), s.Height(28), s.Radius(6), s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))).
				Children(func() {
					ui.Icon(iconSettings2).Style(s.Of(s.Width(16), s.Height(16)))
				})
		})
	})
}

func (l *labWindow) navItem(label string, icon *ui.SVG, active func() bool, onClick func()) {
	ui.ButtonBase().Label(label).Tooltip(label).OnClick(onClick).
		Style(s.Of(
			s.Radius(8), s.Margin(0, 0, 4, 0), s.NoShrink(true),
			s.Dynamic(func() s.Attr {
				if l.collapsed.Get() {
					if active() {
						return s.Of(s.Width(36), s.Height(36), s.Padding(0), s.Justify(s.Center), s.Background(colorNavActiveBg), s.TextColor(colorNavActiveTxt))
					}
					return s.Of(s.Width(36), s.Height(36), s.Padding(0), s.Justify(s.Center), s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))
				}
				if active() {
					return s.Of(s.Width(s.Fill), s.Padding(8, 10), s.Gap(10), s.Justify(s.Start), s.Background(colorNavActiveBg), s.TextColor(colorNavActiveTxt))
				}
				return s.Of(s.Width(s.Fill), s.Padding(8, 10), s.Gap(10), s.Justify(s.Start), s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))
			}),
		)).
		Children(func() {
			ui.Icon(icon).Style(s.Of(
				s.Width(16), s.Height(16), s.NoShrink(true),
				s.Dynamic(func() s.Attr {
					if active() {
						return s.TextColor(colorBrandBlue)
					}
					return s.TextColor(colorNavText)
				}),
			))
			ui.Show(func() bool { return !l.collapsed.Get() }, func() {
				ui.Text(label).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium), s.SingleLine(true)))
			})
		})
}

func (l *labWindow) patternCategory(cat labCategory) {
	catIcon := categoryIcon(cat.name)
	co := ui.CollapsibleBase(cat.open)
	co.Trigger.Label(cat.name).Style(s.Of(
		s.Width(s.Fill), s.Padding(6, 8), s.Gap(8), s.Radius(8), s.Align(s.Center),
		s.Hover(s.Background(colorNavHover)),
	)).Children(func() {
		ui.Icon(catIcon).Style(s.Of(
			s.Width(16), s.Height(16), s.NoShrink(true),
			s.Dynamic(func() s.Attr {
				if cat.open.Get() {
					return s.TextColor(colorBrandBlue)
				}
				return s.TextColor(colorNavText)
			}),
		))
		ui.Text(cat.name).Style(s.Of(
			s.Grow(1), s.FontSize(13), s.TextColor(colorNavText), s.SingleLine(true),
		))
		ui.Textf("%d", len(cat.items)).Style(s.Of(
			s.FontSize(12), s.TextColor(colorMutedLabel), s.NoShrink(true),
		))
		ui.Icon(func() *ui.SVG {
			if cat.open.Get() {
				return iconChevronDown
			}
			return iconChevronRight
		}).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorMutedLabel), s.NoShrink(true)))
	})
	co.Panel(func(panel ui.Element) {
		panel.Style(s.Of(s.Width(s.Fill), s.Padding(2, 0, 6, 16), s.Gap(2)))
		for _, item := range cat.items {
			labItem := item
			ui.ButtonBase().Label(labItem.Title).OnClick(func() { l.chooseLab(labItem) }).
				Style(s.Of(
					s.Width(s.Fill), s.Justify(s.Start), s.Align(s.Center), s.Gap(8),
					s.Padding(5, 8), s.Radius(6),
					s.Dynamic(func() s.Attr {
						if l.selectedLab.Get() == labItem.ID {
							return s.Of(s.Background(colorNavActiveBg), s.TextColor(colorNavActiveTxt))
						}
						return s.Of(s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))
					}),
				)).
				Children(func() {
					ui.Box().Style(s.Of(
						s.Width(4), s.Height(4), s.Radius(999), s.NoShrink(true),
						s.Dynamic(func() s.Attr {
							if l.selectedLab.Get() == labItem.ID {
								return s.Background(colorBrandBlue)
							}
							return s.Background(colorPatternRail)
						}),
					))
					ui.Text(labItem.Title).Style(s.Of(s.FontSize(12), s.SingleLine(true)))
				})
		}
	})
}

func (l *labWindow) mainShell() {
	ui.Column().Style(s.Of(
		s.Grow(1), s.Height(s.Fill), s.Margin(2, 0, 0, 0),
		s.Radius(16, 0, 0, 0), s.Background(colorMainBg), s.Overflow(s.Clip),
	)).Children(func() {
		ui.Show(func() bool { return l.page.Get() == pageHome }, l.homeView)
		ui.Show(func() bool { return l.page.Get() == pageWorkspace }, l.workspaceView)
	})
}

func (l *labWindow) homeView() {
	ui.ScrollView().Style(s.Of(s.Grow(1), s.Width(s.Fill))).Children(func() {
		ui.Column().Style(s.Of(
			s.Width(s.Fill), s.MaxWidth(1040), s.Padding(44, 48), s.Gap(20), s.AlignSelf(s.Center),
		)).Children(func() {
			ui.Row().Style(s.Of(s.Align(s.Baseline), s.Gap(0))).Children(func() {
				ui.Text("gofunc").Style(s.Of(s.FontSize(28), s.FontWeight(s.Bold)))
				ui.Text(".xyz").Style(s.Of(s.FontSize(28), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
			})

			ui.Text("Understand how your Go code runs.").Style(s.Of(
				s.FontSize(32), s.FontWeight(s.Medium),
			))
			ui.Text("Follow goroutines as they run, wait, and wake. Explore concurrency patterns, inspect traces and profiles, or investigate your own code locally.").
				Style(s.Of(s.FontSize(15), s.MaxWidth(760), s.TextColor(colorNavText)))

			ui.Row().Style(s.Of(s.Gap(12), s.Padding(8, 0, 8, 0), s.Align(s.Center))).Children(func() {
				ui.ButtonBase().Label("Start an experiment").OnClick(l.startExperiment).
					Style(s.Of(
						s.Padding(11, 20), s.Radius(10), s.Gap(10),
						s.Background(colorBrandBlue), s.TextColor(s.Hex("#ffffff")),
						s.Hover(s.Background(colorBrandBlueHov)),
					)).
					Children(func() {
						ui.Icon(iconFlaskConical).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(s.Hex("#ffffff"))))
						ui.Text("Start an experiment").Style(s.Of(s.FontSize(14), s.FontWeight(s.Medium), s.TextColor(s.Hex("#ffffff"))))
						ui.Icon(iconArrowRight).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(s.Hex("#ffffff"))))
					})

				ui.ButtonBase().Label("Import a capture").OnClick(func() { l.importArtifact(ui.Current()) }).
					Style(s.Of(
						s.Padding(11, 18), s.Radius(10), s.Gap(8),
						s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
						s.Hover(s.Background(colorNavHover)),
					)).
					Children(func() {
						ui.Icon(iconUpload).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorNavText)))
						ui.Text("Import a capture").Style(s.Of(s.FontSize(14), s.FontWeight(s.Medium)))
					})
			})

			ui.Row().Style(s.Of(
				s.Width(s.Fill), s.Padding(14, 16), s.Radius(12), s.Gap(12), s.Align(s.Center),
				s.Background(colorBannerBg),
			)).Children(func() {
				ui.Image(iconGopherHat).Style(s.Of(s.Width(26), s.Height(38), s.NoShrink(true)))
				ui.Text("Local runner connected. Your code runs on this machine.").
					Style(s.Of(s.Grow(1), s.FontSize(14), s.TextColor(colorNavText)))
				ui.ButtonBase().Label("Runner settings").OnClick(func() { l.settingsOpen.Set(true) }).
					Style(s.Of(
						s.Padding(8, 16), s.Radius(999), s.Gap(8),
						s.Background(colorBannerBtnBg), s.Hover(s.Background(colorNavHover)),
					)).
					Children(func() {
						ui.Icon(iconSettings2).Style(s.Of(s.Width(15), s.Height(15)))
						ui.Text("Runner settings").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
					})
			})

			ui.Show(func() bool { return l.notice.Get() != "" }, func() {
				ui.Text(l.notice).Style(s.Of(s.FontSize(14), s.TextColor(s.Palette.Danger)))
			})

			ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(32), s.Padding(24, 0, 0, 0), s.Align(s.Start))).Children(func() {
				ui.Column().Style(s.Of(s.Grow(1), s.Gap(10))).Children(func() {
					ui.Text("Recent experiments").Style(s.Of(s.FontSize(16), s.FontWeight(s.Semibold)))
					ui.Show(func() bool { return len(l.runs.Get()) == 0 }, func() {
						ui.Text("Your captures from this session will appear here after your first run.").
							Style(s.Of(s.FontSize(14), s.TextColor(colorNavText)))
					}, func() {
						ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
							ui.For(l.runs, func(r recentRun) int { return r.id }, func(r recentRun) {
								ui.ButtonBase().Label(r.title).OnClick(func() { _ = l.load(r.title, r.report) }).
									Style(s.Of(s.Width(s.Fill), s.Padding(8, 8), s.Radius(8), s.Gap(10), s.Justify(s.Start), s.Hover(s.Background(colorNavHover)))).
									Children(func() {
										ui.Icon(iconActivity).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorBrandBlue)))
										ui.Column().Style(s.Of(s.Grow(1), s.Gap(2))).Children(func() {
											ui.Text(r.title).Style(s.Of(s.FontSize(14), s.FontWeight(s.Medium)))
											ui.Textf("%.1f ms", r.report.DurationMS).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
										})
										ui.Icon(iconArrowUpRight).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
									})
							})
						})
					})
				})

				ui.Column().Style(s.Of(s.Grow(1), s.Gap(10))).Children(func() {
					ui.Text("Explore a pattern").Style(s.Of(s.FontSize(16), s.FontWeight(s.Semibold)))
					ui.Text("Open a Go example, change its code or parameters, and run it to inspect goroutine activity.").
						Style(s.Of(s.FontSize(14), s.TextColor(colorNavText)))
					for _, item := range l.featuredLabs() {
						featured := item
						ui.ButtonBase().Label(featured.Title).OnClick(func() { l.chooseLab(featured) }).
							Style(s.Of(s.Width(s.Fill), s.Padding(8, 6), s.Radius(8), s.Gap(10), s.Justify(s.Start), s.Hover(s.Background(colorNavHover)))).
							Children(func() {
								ui.Icon(iconGitBranch).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorBrandBlue)))
								ui.Text(featured.Title).Style(s.Of(s.Grow(1), s.FontSize(14)))
								ui.Icon(iconChevronRight).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
							})
					}
				})

				ui.Column().Style(s.Of(s.Grow(1), s.Gap(10))).Children(func() {
					ui.Text("Use your own code").Style(s.Of(s.FontSize(16), s.FontWeight(s.Semibold)))
					ui.Text("Work with a private repository or inspect a trace you already have.").
						Style(s.Of(s.FontSize(14), s.TextColor(colorNavText)))
					ui.ButtonBase().Label("Open a repository").OnClick(func() { l.openRepository(ui.Current()) }).
						Style(s.Of(s.Width(s.Fill), s.Padding(8, 6), s.Radius(8), s.Gap(10), s.Justify(s.Start), s.Hover(s.Background(colorNavHover)))).
						Children(func() {
							ui.Icon(iconFileCode2).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorBrandBlue)))
							ui.Text("Open a repository").Style(s.Of(s.FontSize(14)))
						})
					ui.ButtonBase().Label("Inspect a trace or profile").OnClick(func() { l.importArtifact(ui.Current()) }).
						Style(s.Of(s.Width(s.Fill), s.Padding(8, 6), s.Radius(8), s.Gap(10), s.Justify(s.Start), s.Hover(s.Background(colorNavHover)))).
						Children(func() {
							ui.Icon(iconUpload).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorBrandBlue)))
							ui.Text("Inspect a trace or profile").Style(s.Of(s.FontSize(14)))
						})
				})
			})

			ui.Text("Imported captures are parsed locally. Repository execution runs on your machine.").
				Style(s.Of(s.Padding(24, 0, 0, 0), s.FontSize(13), s.TextColor(colorMutedLabel)))
		})
	})
}

func (l *labWindow) settingsDialog() {
	ui.Dialog(l.settingsOpen, func(panel ui.Element) {
		panel.Style(s.Of(s.Width(480), s.Padding(24), s.Radius(12), s.Gap(16)))
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center))).Children(func() {
			ui.Text("Runner settings").Style(s.Of(s.FontSize(20), s.FontWeight(s.Semibold)))
			ui.Spacer()
			ui.ButtonBase().Label("Close runner settings").OnClick(func() { l.settingsOpen.Set(false) }).
				Style(s.Of(s.Width(30), s.Height(30), s.Radius(6), s.Hover(s.Background(colorNavHover)))).
				Children(func() {
					ui.Icon(iconX).Style(s.Of(s.Width(16), s.Height(16)))
				})
		})
		ui.Text("Your native window executes Go experiments and parses traces directly on this machine.").
			Style(s.Of(s.FontSize(14), s.TextColor(colorNavText)))
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Padding(12), s.Radius(8), s.Gap(10), s.Align(s.Center),
			s.Background(colorBannerBg),
		)).Children(func() {
			ui.Icon(iconCheck).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorBrandBlue)))
			ui.Text("Already connected to this computer.").Style(s.Of(s.FontSize(14), s.FontWeight(s.Medium)))
		})
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Justify(s.End))).Children(func() {
			ui.Button("Close").OnClick(func() { l.settingsOpen.Set(false) })
		})
	})
}

// openLab opens the native lab window, on a capture when one is given.
func openLab(ctx context.Context, args []string) error {
	set := flag.NewFlagSet("app", flag.ContinueOnError)
	pprofAddr := registerPprofFlag(set)
	if err := set.Parse(args); err != nil {
		return err
	}
	rest := set.Args()
	if len(rest) > 1 {
		return errors.New("usage: gofunc app [-pprof [addr]] [capture.json]")
	}
	if pprofAddr.addr != "" {
		_, stopPprof, err := startPprofServer(ctx, pprofAddr.addr)
		if err != nil {
			return err
		}
		defer stopPprof()
	}
	l := newLabWindow()
	if len(rest) == 1 {
		report, err := readArtifactFile(rest[0])
		if err != nil {
			return err
		}
		if err = l.load(filepath.Base(rest[0]), report); err != nil {
			return err
		}
		l.path.Set(rest[0])
	}
	mygo.App.WhenReady(func() {
		l.win = mygo.NewWindow(mygo.WindowOptions{
			Title:          "gopprof",
			TitleBarStyle:  mygo.TitleBarHidden,
			TitleBarHeight: 36,
			Width:          1360,
			Height:         840,
			MinWidth:       840,
			MinHeight:      560,
			StateKey:       "lab",
			Content:        ui.View(l.view),
		})
	})
	return mygo.App.Run()
}
