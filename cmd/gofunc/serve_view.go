package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/atharvamhaske/gofunc/internal/server"
	"github.com/charmbracelet/x/term"
)

// runnerView is the interactive card `gofunc serve` shows in a terminal.
type runnerView struct {
	listen, site, token string
	revealed, stopped   bool
	notice              string
	err                 error
	width               int
}

type serveFailed struct{ err error }

var (
	runnerAccent = lipgloss.Color("#6198FF")
	runnerMuted  = lipgloss.Color("#8A8A8A")
)

func (m runnerView) Init() tea.Cmd { return nil }

func (m runnerView) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
	case serveFailed:
		m.err, m.stopped = msg.err, true
		return m, tea.Quit
	case tea.KeyPressMsg:
		switch msg.String() {
		case "q", "esc", "ctrl+c":
			m.stopped = true
			return m, tea.Quit
		case "c":
			if m.token == "" {
				return m, nil
			}
			m.notice = "Token copied. Paste it into Runner settings."
			if err := copyNative(m.token); err != nil {
				m.notice = "Token sent to your terminal clipboard. If paste is empty, press r and copy it."
			}
			return m, tea.SetClipboard(m.token)
		case "r":
			m.revealed = !m.revealed
		case "o":
			m.notice = "Opened " + m.labURL() + " in your browser."
			if err := launchBrowser(m.labURL()); err != nil {
				m.notice = "Open " + m.labURL() + " in your browser."
			}
		}
	}
	return m, nil
}

func (m runnerView) labURL() string {
	if m.site != "" {
		return m.site + "/lab"
	}
	return m.listen + "/lab"
}

func (m runnerView) View() tea.View {
	accent := lipgloss.NewStyle().Foreground(runnerAccent)
	muted := lipgloss.NewStyle().Foreground(runnerMuted)
	bold := lipgloss.NewStyle().Bold(true)
	label := muted.Width(13)
	key := func(k, action string) string { return accent.Bold(true).Render(k) + " " + muted.Render(action) }

	status := accent.Render("● running")
	if m.stopped {
		status = muted.Render("○ stopped")
	}
	rows := []string{bold.Render("gofunc") + muted.Render("  local runner") + "    " + status, ""}
	rows = append(rows, label.Render("Listening")+m.listen)
	if m.site != "" {
		rows = append(rows, label.Render("Paired site")+m.site)
	}
	steps := []string{"Open " + accent.Render(m.labURL()), "Run an experiment. Code runs on this machine."}
	keys := []string{key("o", "open lab"), key("q", "stop")}
	if m.token != "" {
		shown := m.token
		if !m.revealed {
			shown = m.token[:6] + strings.Repeat("•", 12) + m.token[len(m.token)-4:]
		}
		rows = append(rows, "", muted.Render("Session token"), bold.Render(shown))
		steps = []string{
			"Open " + accent.Render(m.labURL()),
			"Runner settings → My computer, paste the token",
			"Run an experiment. Code runs on this machine.",
		}
		reveal := "reveal"
		if m.revealed {
			reveal = "hide"
		}
		keys = append([]string{key("c", "copy token"), key("r", reveal)}, keys...)
	}
	rows = append(rows, "", muted.Render("Connect"))
	for i, step := range steps {
		rows = append(rows, accent.Render(fmt.Sprint(i+1))+"  "+step)
	}
	if m.notice != "" {
		rows = append(rows, "", accent.Render(m.notice))
	}
	rows = append(rows, "", strings.Join(keys, "   "))

	card := lipgloss.NewStyle().Border(lipgloss.RoundedBorder()).BorderForeground(lipgloss.Color("#3A3A3A")).Padding(1, 2)
	if m.width > 0 {
		card = card.MaxWidth(m.width)
	}
	footer := muted.Render("Only run code you trust. Stopping the runner revokes the token.")
	switch {
	case m.err != nil:
		footer = lipgloss.NewStyle().Foreground(lipgloss.Color("#FBBF24")).Render("Runner stopped: " + m.err.Error())
	case m.stopped:
		footer = muted.Render("Runner stopped. The token no longer works.")
	}
	return tea.NewView(card.Render(strings.Join(rows, "\n")) + "\n" + footer + "\n")
}

// serveInteractive runs the local runner behind the card until the user stops it.
func serveInteractive(ctx context.Context, srv *http.Server, cfg server.Config) error {
	ln, err := net.Listen("tcp", srv.Addr)
	if err != nil {
		return err
	}
	p := tea.NewProgram(runnerView{listen: "http://" + srv.Addr, site: cfg.AllowedOrigin, token: cfg.Token}, tea.WithContext(ctx))
	go func() {
		if err := srv.Serve(ln); !errors.Is(err, http.ErrServerClosed) {
			p.Send(serveFailed{err})
		}
	}()
	final, err := p.Run()
	shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdown)
	if v, ok := final.(runnerView); ok && v.err != nil {
		return v.err
	}
	if ctx.Err() != nil {
		return nil
	}
	return err
}

func interactiveTerminal() bool {
	return term.IsTerminal(os.Stdin.Fd()) && term.IsTerminal(os.Stdout.Fd()) && os.Getenv("TERM") != "dumb"
}

// copyNative uses the platform clipboard, since some terminals (macOS Terminal) ignore OSC52.
func copyNative(s string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("pbcopy")
	case "windows":
		cmd = exec.Command("clip")
	default:
		if _, err := exec.LookPath("wl-copy"); err == nil {
			cmd = exec.Command("wl-copy")
		} else {
			cmd = exec.Command("xclip", "-selection", "clipboard")
		}
	}
	cmd.Stdin = strings.NewReader(s)
	return cmd.Run()
}
