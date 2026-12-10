package main

import (
	"context"
	"flag"
	"io"
	"net"
	"net/http"
	"strings"
	"testing"
)

func TestPprofFlagParsing(t *testing.T) {
	set := flag.NewFlagSet("test", flag.ContinueOnError)
	pf := registerPprofFlag(set)
	if err := set.Parse([]string{"-pprof"}); err != nil {
		t.Fatal(err)
	}
	if pf.addr != "localhost:6060" {
		t.Fatalf("got %q, want localhost:6060", pf.addr)
	}

	set2 := flag.NewFlagSet("test2", flag.ContinueOnError)
	pf2 := registerPprofFlag(set2)
	if err := set2.Parse([]string{"-pprof=127.0.0.1:6061"}); err != nil {
		t.Fatal(err)
	}
	if pf2.addr != "127.0.0.1:6061" {
		t.Fatalf("got %q, want 127.0.0.1:6061", pf2.addr)
	}
}

func TestStartPprofServerLoopbackAndRoutes(t *testing.T) {
	if _, _, err := startPprofServer(context.Background(), "0.0.0.0:6060"); err == nil {
		t.Fatal("expected non-loopback pprof bind to be rejected")
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	addr, stop, err := startPprofServer(ctx, "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer stop()

	resp, err := http.Get("http://" + addr + "/debug/pprof/")
	if err != nil {
		t.Fatal(err)
	}
	body, err := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(body), "Types of profiles available") {
		t.Fatalf("unexpected pprof index response: status=%d body=%q", resp.StatusCode, string(body))
	}

	client := &http.Client{
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	redir, err := client.Get("http://" + addr + "/")
	if err != nil {
		t.Fatal(err)
	}
	_ = redir.Body.Close()
	if redir.StatusCode != http.StatusFound || redir.Header.Get("Location") != "/debug/pprof/" {
		t.Fatalf("expected / to redirect to /debug/pprof/, got status=%d location=%q", redir.StatusCode, redir.Header.Get("Location"))
	}

	// Verify "localhost" binds dual-stack loopback when IPv6 loopback is available.
	addr2, stop2, err := startPprofServer(ctx, "localhost:0")
	if err != nil {
		t.Fatal(err)
	}
	defer stop2()
	_, port, err := net.SplitHostPort(addr2)
	if err != nil {
		t.Fatal(err)
	}
	r6, err := http.Get("http://[::1]:" + port + "/debug/pprof/")
	if err == nil {
		_ = r6.Body.Close()
		if r6.StatusCode != http.StatusOK {
			t.Fatalf("unexpected IPv6 pprof status=%d", r6.StatusCode)
		}
	}
}
