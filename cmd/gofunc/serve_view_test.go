package main

import (
	"strings"
	"testing"

	tea "charm.land/bubbletea/v2"
	"github.com/charmbracelet/x/ansi"
)

func TestRunnerViewMasksToken(t *testing.T) {
	token := strings.Repeat("ab", 32)
	var m tea.Model = runnerView{listen: "http://127.0.0.1:7070", site: "https://gofunc.xyz", token: token}
	view := func() string { return ansi.Strip(m.(runnerView).View().Content) }
	press := func(k rune) { m, _ = m.Update(tea.KeyPressMsg{Code: k, Text: string(k)}) }

	if v := view(); strings.Contains(v, token) || !strings.Contains(v, "ababab••••") || !strings.Contains(v, "https://gofunc.xyz/lab") {
		t.Fatalf("token should be masked and the lab linked:\n%s", v)
	}
	press('r')
	if v := view(); !strings.Contains(v, token) {
		t.Fatalf("r should reveal the token:\n%s", v)
	}
	press('q')
	if v := view(); !strings.Contains(v, "stopped") {
		t.Fatalf("q should stop the runner:\n%s", v)
	}
}
