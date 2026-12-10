package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/atharvamhaske/gofunc/internal/analysis"
	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/server"
	"github.com/charmbracelet/x/ansi"
	"github.com/charmbracelet/x/term"
)

type terminalCapture struct {
	ctx                           context.Context
	name                          string
	groups                        []*analysis.Goroutine
	trace                         *analysis.Trace
	lane, interval, width, height int
	busy                          bool
	err                           error
}

type captureResult struct {
	report *experiment.Report
	err    error
}

func inspectTerminal(ctx context.Context, args []string) error {
	set := flag.NewFlagSet("tui", flag.ContinueOnError)
	pprofAddr := registerPprofFlag(set)
	if err := set.Parse(args); err != nil {
		return err
	}
	rest := set.Args()
	if len(rest) > 1 {
		return errors.New("usage: gofunc tui [-pprof [addr]] [capture.json]")
	}
	if !term.IsTerminal(os.Stdin.Fd()) || !term.IsTerminal(os.Stdout.Fd()) {
		return errors.New("gofunc tui requires an interactive terminal")
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	if pprofAddr.addr != "" {
		_, stopPprof, err := startPprofServer(ctx, pprofAddr.addr)
		if err != nil {
			return err
		}
		defer stopPprof()
	}
	m := terminalCapture{ctx: ctx, name: "Worker Pool", width: 80, height: 24}
	if len(rest) == 1 {
		report, err := readCapture(rest[0])
		if err != nil {
			return err
		}
		m.name = filepath.Base(rest[0])
		if err = m.load(report); err != nil {
			return err
		}
	}
	_, err := tea.NewProgram(m, tea.WithContext(ctx)).Run()
	return err
}
func (m *terminalCapture) load(r *experiment.Report) error {
	if r == nil || r.Trace == nil {
		return errors.New("this inspector requires a trace capture")
	}
	m.trace = r.Trace
	m.groups = nil
	for _, g := range r.Trace.Goroutines {
		if g != nil && len(g.Segments) > 0 {
			m.groups = append(m.groups, g)
		}
	}
	if len(m.groups) == 0 {
		return errors.New("trace has no goroutine intervals")
	}
	m.lane, m.interval = 0, 0
	return nil
}
func (m terminalCapture) Init() tea.Cmd { return nil }
func (m terminalCapture) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width, m.height = msg.Width, msg.Height
	case captureResult:
		m.busy = false
		m.err = msg.err
		if m.err == nil {
			m.err = m.load(msg.report)
		}
	case tea.KeyPressMsg:
		switch msg.String() {
		case "q", "esc", "ctrl+c":
			return m, tea.Quit
		case "enter":
			if len(m.groups) == 0 && !m.busy {
				m.busy = true
				m.err = nil
				return m, func() tea.Msg {
					r, err := server.Execute(m.ctx, server.RunRequest{Lab: "worker-pool", Request: experiment.Request{Mode: "trace", TimeoutMS: 120000}})
					if err == nil && r != nil && r.Error != "" {
						err = errors.New(r.Error)
					}
					return captureResult{r, err}
				}
			}
		case "up", "k":
			if m.lane > 0 {
				m.lane--
				m.interval = 0
			}
		case "down", "j":
			if m.lane+1 < len(m.groups) {
				m.lane++
				m.interval = 0
			}
		case "left", "h":
			m.interval = max(0, m.interval-1)
		case "right", "l":
			if len(m.groups) > 0 {
				m.interval = min(m.interval+1, len(m.groups[m.lane].Segments)-1)
			}
		}
	}
	return m, nil
}
func cleanLabel(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, s)
}
func (m terminalCapture) View() tea.View {
	accent := lipgloss.NewStyle().Bold(true)
	if _, plain := os.LookupEnv("NO_COLOR"); !plain {
		accent = accent.Foreground(lipgloss.Color("#6198ff"))
	}
	var rows []string
	line := func(s string) { rows = append(rows, ansi.Truncate(s, max(1, m.width-2), "…")) }
	line(accent.Render("gofunc") + "  /  " + cleanLabel(m.name))
	if len(m.groups) == 0 {
		line("")
		switch {
		case m.busy:
			line("Capturing Worker Pool on this machine…")
		case m.err != nil:
			line(cleanLabel(m.err.Error()))
			line("Enter retry")
		default:
			line("Follow eight jobs through a pool of three workers.")
			line("Enter to run and inspect a local trace.")
		}
		line("q quit")
	} else {
		t := m.trace
		g := m.groups[m.lane]
		s := g.Segments[m.interval]
		summary := fmt.Sprintf("%s elapsed  ·  %d goroutines  ·  %d events", time.Duration(t.Duration), len(t.Goroutines), len(t.Events))
		if t.Incomplete {
			summary += "  ·  partial trace"
		}
		line(summary)
		line("")
		count := min(len(m.groups), max(1, (m.height-8)/2))
		first := min(max(0, m.lane-count/2), len(m.groups)-count)
		for i := first; i < first+count; i++ {
			group := m.groups[i]
			label := fmt.Sprintf("G%d  %s", group.ID, cleanLabel(group.Name))
			if i == m.lane {
				line(accent.Render("› " + label))
			} else {
				line("  " + label)
			}
		}
		line("")
		line(fmt.Sprintf("Interval %d/%d  ·  %s  ·  %s", m.interval+1, len(g.Segments), cleanLabel(s.State), time.Duration(s.End-s.Start)))
		line(fmt.Sprintf("%s → %s", time.Duration(s.Start), time.Duration(s.End)))
		if s.Event >= 0 && s.Event < len(t.Events) {
			e := t.Events[s.Event]
			if e.Reason != "" {
				line(cleanLabel(e.Reason))
			}
			stack := e.ResourceStack
			if len(stack) == 0 {
				stack = e.Stack
			}
			for _, f := range stack {
				if len(rows) >= m.height-2 {
					break
				}
				line(cleanLabel(fmt.Sprintf("  %s  %s:%d", f.Function, f.File, f.Line)))
			}
		}
		line("↑↓ goroutine   ←→ interval   q quit")
	}
	v := tea.NewView(strings.Join(rows, "\n"))
	v.AltScreen = true
	return v
}
