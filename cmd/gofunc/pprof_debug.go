package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"net"
	"net/http"
	"net/http/pprof"
	"os"
	"strings"
	"time"
)

type pprofFlag struct {
	addr string
}

func (p *pprofFlag) String() string { return p.addr }

func (p *pprofFlag) Set(v string) error {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "", "false", "0", "off", "no":
		p.addr = ""
	case "true", "1", "on", "yes":
		p.addr = "localhost:6060"
	default:
		p.addr = strings.TrimSpace(v)
	}
	return nil
}

// IsBoolFlag allows passing bare -pprof (defaulting to localhost:6060) or -pprof=host:port.
func (p *pprofFlag) IsBoolFlag() bool { return true }

func registerPprofFlag(set *flag.FlagSet) *pprofFlag {
	pf := &pprofFlag{}
	if env := strings.TrimSpace(os.Getenv("GOFUNC_PPROF")); env != "" {
		_ = pf.Set(env)
	}
	set.Var(pf, "pprof", "expose net/http/pprof on a loopback address (bare flag uses localhost:6060)")
	return pf
}

func loopbackListenAddrs(addr string) ([]string, error) {
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		return nil, fmt.Errorf("invalid -pprof address %q: %w", addr, err)
	}
	if host == "" {
		host = "127.0.0.1"
	}
	if host == "localhost" {
		return []string{net.JoinHostPort("127.0.0.1", port), net.JoinHostPort("::1", port)}, nil
	}
	if host != "127.0.0.1" && host != "::1" {
		return nil, fmt.Errorf("pprof server must bind to loopback (localhost or 127.0.0.1), got %q", host)
	}
	return []string{net.JoinHostPort(host, port)}, nil
}

func newPprofMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		http.Redirect(w, r, "/debug/pprof/", http.StatusFound)
	})
	mux.HandleFunc("/debug/pprof/", pprof.Index)
	mux.HandleFunc("/debug/pprof/cmdline", pprof.Cmdline)
	mux.HandleFunc("/debug/pprof/profile", pprof.Profile)
	mux.HandleFunc("/debug/pprof/symbol", pprof.Symbol)
	mux.HandleFunc("/debug/pprof/trace", pprof.Trace)
	return mux
}

// startPprofServer starts an isolated net/http/pprof endpoint bound to loopback.
// When host is "localhost", it listens on both 127.0.0.1 and [::1] so tools that
// prefer IPv6 (e.g. go tool pprof) connect cleanly on Windows.
func startPprofServer(ctx context.Context, addr string) (string, func(), error) {
	targets, err := loopbackListenAddrs(addr)
	if err != nil {
		return "", nil, err
	}
	var listeners []net.Listener
	var firstErr error
	var chosenPort int
	for _, target := range targets {
		if chosenPort != 0 {
			if h, p, e := net.SplitHostPort(target); e == nil && p == "0" {
				target = net.JoinHostPort(h, fmt.Sprintf("%d", chosenPort))
			}
		}
		ln, lerr := net.Listen("tcp", target)
		if lerr != nil {
			if firstErr == nil {
				firstErr = lerr
			}
			continue
		}
		if tcpAddr, ok := ln.Addr().(*net.TCPAddr); ok && chosenPort == 0 {
			chosenPort = tcpAddr.Port
		}
		listeners = append(listeners, ln)
	}
	if len(listeners) == 0 {
		return "", nil, fmt.Errorf("listen pprof %s: %w", addr, firstErr)
	}

	srv := &http.Server{
		Handler:           newPprofMux(),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	for _, ln := range listeners {
		l := ln
		go func() {
			if err := srv.Serve(l); err != nil && !errors.Is(err, http.ErrServerClosed) {
				fmt.Fprintln(os.Stderr, "pprof server error:", err)
			}
		}()
	}
	stop := func() {
		shutCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutCtx)
	}
	if ctx != nil {
		go func() {
			<-ctx.Done()
			stop()
		}()
	}
	actual := listeners[0].Addr().String()
	fmt.Fprintf(os.Stderr, "pprof listening on http://%s/debug/pprof/\n", actual)
	return actual, stop, nil
}
