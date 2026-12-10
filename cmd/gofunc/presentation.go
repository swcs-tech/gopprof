package main

import (
	"fmt"
	"io"
	"os"
	"strings"

	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/term"
)

const helpText = `gofunc

  serve [-addr 127.0.0.1:7070] [-static dist] [-allow-origin https://your-site.vercel.app] [-pprof [localhost:6060]]
  labs
  lab <id> [-variant minimal|production|broken] [-mode trace|profile|race]
  <mode> [-dir path] [-entry .] [-timeout 120000] [-- go run .]
  tool [-dir path] -- <tool-name> [arguments]
  tui [-pprof [localhost:6060]] [capture.json]  (inspect a trace or capture Worker Pool)
  app [-pprof [localhost:6060]] [capture.json]  (the same capture in a native window)
  demo worker-pool [-no-browser]
  open [-out viewer.html] <capture.json>
  diff [-markdown] <before.json> <after.json>
  inspect <trace or pprof file>
  attach [-seconds 5] <host:port>  (capture a running service through net/http/pprof)
  request  (JSON request on stdin)
  mcp  (MCP server on stdio for AI assistants)
  version

Runtime: trace, profile (alias pprof), metrics, scheduler, gc, race, checkptr
Tests: test, bench, coverage, fuzz -function FuzzName
Build: build, vet, packages, escape, asm, ssa -function main, pgo, toolexec
Platform-dependent sanitizers: asan, msan
Inventory: tools
Explicit command: run

Examples:
  gofunc bench -dir /path/to/repo -entry ./pkg
  gofunc toolexec -dir /path/to/repo -timeout 120000
  gofunc tool -dir /path/to/profiles -- pprof -top cpu.pprof
  gofunc tool -dir /path/to/repo -- objdump ./app

Tool mode runs the selected installed Go tool; missing tools fail explicitly.
Toolexec uses the built-in audit wrapper and exports its invocation log.
Bench uses existing benchmarks, three samples, and 100ms per benchmark.
Coverage exports coverage.out. Metrics exports runtime/metrics as metrics.json.
Fuzz runs one existing target for two seconds; use -entry for its package.
OpenTUI source editor and full lab catalog: make tui
All experiment commands emit a JSON report. Local execution trusts supplied code.`

func printHelp(w io.Writer) error {
	title := lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#60A5FA"))
	heading := lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#A78BFA"))
	command := lipgloss.NewStyle().Foreground(lipgloss.Color("#60A5FA"))
	lines := strings.Split(helpText, "\n")
	styled := useColor(w)
	for i, line := range lines {
		if !styled {
			continue
		}
		switch {
		case i == 0:
			lines[i] = title.Render(line) + "  ·  Inspect Go execution locally"
		case strings.HasPrefix(line, "  "):
			lines[i] = command.Render(line)
		default:
			label, rest, ok := strings.Cut(line, ":")
			if ok && !strings.Contains(label, " ") {
				lines[i] = heading.Render(label+":") + rest
			}
		}
	}
	_, err := fmt.Fprintln(w, strings.Join(lines, "\n"))
	return err
}

func printError(w io.Writer, err error) {
	label := "Error:"
	if useColor(w) {
		label = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#FBBF24")).Render(label)
	}
	_, _ = fmt.Fprintln(w, label, err)
}

func useColor(w io.Writer) bool {
	f, ok := w.(*os.File)
	return ok && term.IsTerminal(f.Fd()) && os.Getenv("NO_COLOR") == "" && os.Getenv("TERM") != "dumb"
}
