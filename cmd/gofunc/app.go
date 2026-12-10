package main

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"github.com/atharvamhaske/gofunc/internal/analysis"
	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/server"
	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

// labWindow is the native lab: a capture in signals, its goroutines, the
// chosen goroutine's timeline, and the stack recorded at one interval.
type labWindow struct {
	path, name *ui.Signal[string]
	notice     *ui.Signal[string]
	trace      *ui.Signal[*analysis.Trace]
	busy       *ui.Signal[bool]
	lane       *ui.Signal[int64]
	at         *ui.Signal[int] // event id of the chosen interval
	groups     *ui.Memo[[]*analysis.Goroutine]
	spans      *ui.Memo[[]analysis.Segment]
	span       *ui.Memo[*analysis.Segment]
	frames     *ui.Memo[[]frameRow]
}

type frameRow struct {
	index int
	frame analysis.Frame
}

var (
	labPage  = s.Of(s.Width(s.Fill), s.Height(s.Fill), s.Padding(16), s.Gap(12))
	labTop   = s.Of(s.Direction(s.Horizontal), s.Gap(8), s.Align(s.Center))
	labBody  = s.Of(s.Grow(1), s.Gap(16), s.Align(s.Stretch))
	labTitle = s.Of(s.FontSize(20), s.FontWeight(s.Bold))
	labMuted = s.TextColor(s.Palette.TextMuted)
	labSmall = s.Of(s.FontSize(12), s.TextColor(s.Palette.TextMuted))
	labCard  = s.Of(s.Grow(1), s.Gap(6), s.Padding(12), s.Radius(8), s.Background(s.Palette.Surface))
	labScroll = s.Of(s.Grow(1), s.Radius(8), s.Padding(4), s.Background(s.Palette.Surface))
)

func newLabWindow() *labWindow {
	l := &labWindow{
		path:   ui.NewSignal(""),
		name:   ui.NewSignal(""),
		notice: ui.NewSignal(""),
		trace:  ui.NewSignal[*analysis.Trace](nil),
		busy:   ui.NewSignal(false),
		lane:   ui.NewSignal[int64](-1),
		at:     ui.NewSignal(-1),
	}
	l.groups = ui.NewMemoFunc(func() []*analysis.Goroutine {
		if t := l.trace.Get(); t != nil {
			return t.Goroutines
		}
		return nil
	}, nil)
	l.spans = ui.NewMemoFunc(func() []analysis.Segment {
		id, t := l.lane.Get(), l.trace.Get()
		if t == nil {
			return nil
		}
		for _, g := range t.Goroutines {
			if g.ID == id {
				return g.Segments
			}
		}
		return nil
	}, nil)
	l.span = ui.NewMemoFunc(func() *analysis.Segment {
		segments := l.spans.Get()
		if len(segments) == 0 {
			return nil
		}
		at := l.at.Get()
		for i := range segments {
			if segments[i].Event == at {
				return &segments[i]
			}
		}
		return &segments[0]
	}, nil)
	l.frames = ui.NewMemoFunc(func() []frameRow {
		e := l.event()
		if e == nil {
			return nil
		}
		stack := e.ResourceStack
		if len(stack) == 0 {
			stack = e.Stack
		}
		rows := make([]frameRow, len(stack))
		for i, f := range stack {
			rows[i] = frameRow{i, f}
		}
		return rows
	}, nil)
	return l
}

func (l *labWindow) event() *analysis.Event {
	seg, t := l.span.Get(), l.trace.Get()
	if seg == nil || t == nil || seg.Event < 0 || seg.Event >= len(t.Events) {
		return nil
	}
	return &t.Events[seg.Event]
}

// load replaces the window's capture, choosing its first goroutine.
func (l *labWindow) load(name string, r *experiment.Report) error {
	if r == nil || r.Trace == nil {
		return errors.New("this capture has no trace: capture with -mode trace")
	}
	first := int64(-1)
	for _, g := range r.Trace.Goroutines {
		if g != nil && len(g.Segments) > 0 {
			first = g.ID
			break
		}
	}
	if first < 0 {
		return errors.New("trace has no goroutine intervals")
	}
	l.name.Set(name)
	l.trace.Set(r.Trace)
	l.lane.Set(first)
	l.at.Set(-1)
	l.notice.Set("")
	return nil
}

// start runs a capture or a read off the main thread and shows it on return.
func (l *labWindow) start(c *ui.Context, name, note string, work func() (*experiment.Report, error)) {
	if l.busy.Peek() {
		return
	}
	l.busy.Set(true)
	l.notice.Set(note)
	go func() {
		r, err := work()
		c.Post(func() {
			l.busy.Set(false)
			if err == nil {
				err = l.load(name, r)
			}
			if err != nil {
				l.notice.Set(err.Error())
			}
		})
	}()
}

func (l *labWindow) openFile(c *ui.Context) {
	path := filepath.Clean(strings.TrimSpace(l.path.Peek()))
	if path == "." || path == "" {
		l.notice.Set("Enter the path of a capture JSON first.")
		return
	}
	l.start(c, filepath.Base(path), "Opening "+filepath.Base(path)+"…", func() (*experiment.Report, error) {
		return readCapture(path)
	})
}

func (l *labWindow) captureWorkerPool(c *ui.Context) {
	l.start(c, "Worker Pool", "Capturing Worker Pool on this machine…", func() (*experiment.Report, error) {
		r, err := server.Execute(context.Background(), server.RunRequest{Lab: "worker-pool", Request: experiment.Request{Mode: "trace", TimeoutMS: 120000}})
		if err != nil {
			return nil, err
		}
		if r.Error != "" {
			return nil, errors.New(r.Error)
		}
		return r, nil
	})
}

func (l *labWindow) summary() string {
	t := l.trace.Get()
	if n := l.notice.Get(); n != "" {
		return n
	}
	if t == nil {
		return "Open a saved capture, or capture Worker Pool on this machine."
	}
	sum := fmt.Sprintf("%s  ·  %d goroutines  ·  %d events", time.Duration(t.Duration), len(t.Goroutines), len(t.Events))
	if t.Incomplete {
		sum += "  ·  partial trace"
	}
	if name := l.name.Get(); name != "" {
		sum = name + "  ·  " + sum
	}
	return sum
}

func (l *labWindow) view() {
	ui.Column().Style(labPage).Children(func() {
		ui.Row().Style(labTop).Children(func() {
			ui.Text("gofunc").Style(labTitle)
			ui.Text("lab").Style(labMuted)
			ui.Spacer()
			ui.TextInput(l.path).Placeholder("capture.json").Label("Capture path").Style(s.Width(320))
			ui.Button("Open").OnClick(func() { l.openFile(ui.Current()) })
			ui.PrimaryButton("Capture Worker Pool").Disabled(l.busy).OnClick(func() { l.captureWorkerPool(ui.Current()) })
		})
		ui.Text(l.summary).Style(labMuted)
		ui.Divider()
		ui.Row().Style(labBody).Children(func() {
			l.goroutines()
			l.inspector()
		})
	})
}

func (l *labWindow) goroutines() {
	ui.Column().Style(s.Of(s.Width(300), s.Gap(6))).Children(func() {
		ui.Text("Goroutines").Style(labSmall)
		ui.List(l.groups, func(g *analysis.Goroutine) int64 { return g.ID }, func(g *analysis.Goroutine, _ ui.ListRow) {
			ui.Textf("G%d  %s", g.ID, g.Name).Style(s.Padding(2, 6))
		}).RowLabel(func(g *analysis.Goroutine) string { return fmt.Sprintf("G%d", g.ID) }).Label("Goroutines").
			Select(l.lane).Style(labScroll)
	})
}

func (l *labWindow) inspector() {
	ui.Column().Style(s.Of(s.Grow(1), s.Gap(10))).Children(func() {
		ui.Text("Timeline").Style(labSmall)
		// shortcut: one box per interval, so a capture with tens of
		// thousands of intervals makes that many elements; bucket them
		// once such traces show up.
		ui.Row().Style(s.Of(s.Height(26), s.Gap(1), s.Radius(4), s.Background(s.Palette.Surface))).Children(func() {
			ui.For(l.spans, func(seg analysis.Segment) int { return seg.Event }, func(seg analysis.Segment) {
				ui.Box().Style(s.Of(s.Grow(grow(seg)), s.Height(s.Fill), s.Background(stateColor(seg.State)))).
					OnClick(func() { l.at.Set(seg.Event) })
			})
		})
		ui.Text("Intervals").Style(labSmall)
		ui.List(l.spans, func(seg analysis.Segment) int { return seg.Event }, func(seg analysis.Segment, r ui.ListRow) {
			ui.Textf("%-9s %8s   %s", seg.State, time.Duration(seg.End-seg.Start), spanLabel(seg)).Style(s.Padding(2, 6))
			r.Element().Label("interval " + seg.State + " " + time.Duration(seg.End-seg.Start).String())
		}).RowHeight(26).Label("Intervals").Select(l.at).Style(s.Of(s.Height(150), s.Radius(8), s.Padding(4), s.Background(s.Palette.Surface)))
		ui.Column().Style(labCard).Children(func() {
			ui.Text(func() string {
				seg := l.span.Get()
				if seg == nil {
					return "No interval chosen."
				}
				return fmt.Sprintf("%s  ·  %s  ·  %s → %s", seg.State, time.Duration(seg.End-seg.Start), time.Duration(seg.Start), time.Duration(seg.End))
			}).Style(s.FontSize(15), s.FontWeight(s.Bold))
			ui.Text(func() string {
				if e := l.event(); e != nil {
					return strings.TrimSpace(e.Reason + "  " + e.Explanation)
				}
				return ""
			}).Style(labSmall)
			ui.ScrollView().Style(s.Grow(1)).Children(func() {
				ui.For(l.frames, func(f frameRow) int { return f.index }, func(f frameRow) {
					ui.Textf("%s\n%s:%d", f.frame.Function, f.frame.File, f.frame.Line).Style(s.FontSize(12), s.NoWrap(true))
				})
			})
		})
	})
}

// grow sizes an interval's box by how long it lasted, at least a slit.
func grow(seg analysis.Segment) float32 {
	return float32(max(seg.End-seg.Start, 1))
}

func stateColor(state string) s.Color {
	switch state {
	case "Running":
		return s.Palette.Success
	case "Runnable":
		return s.Palette.Accent
	case "Waiting":
		return s.Palette.Warning
	case "Syscall":
		return s.Palette.BorderStrong
	default:
		return s.Palette.TextMuted
	}
}

func spanLabel(seg analysis.Segment) string {
	return fmt.Sprintf("%s → %s", time.Duration(seg.Start), time.Duration(seg.End))
}

// openLab opens the native lab window, on a capture when one is given.
func openLab(args []string) error {
	if len(args) > 1 {
		return errors.New("usage: gofunc app [capture.json]")
	}
	l := newLabWindow()
	if len(args) == 1 {
		report, err := readCapture(args[0])
		if err != nil {
			return err
		}
		if err = l.load(filepath.Base(args[0]), report); err != nil {
			return err
		}
		l.path.Set(args[0])
	}
	mygo.App.WhenReady(func() {
		mygo.NewWindow(mygo.WindowOptions{
			Title:     "gofunc lab",
			Width:     1180,
			Height:    800,
			MinWidth:  760,
			MinHeight: 520,
			StateKey:  "lab",
			Content:   ui.View(l.view),
		})
	})
	return mygo.App.Run()
}
