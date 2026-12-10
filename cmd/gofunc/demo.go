package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/server"
)

func workerPoolDemo(ctx context.Context, args []string) error {
	if len(args) == 0 || args[0] != "worker-pool" {
		return errors.New("usage: gofunc demo worker-pool [-no-browser]")
	}
	fs := flag.NewFlagSet("demo worker-pool", flag.ContinueOnError)
	noBrowser := fs.Bool("no-browser", false, "print the local lab URL without launching a browser")
	if err := fs.Parse(args[1:]); err != nil {
		return err
	}
	if fs.NArg() != 0 {
		return errors.New("unexpected demo arguments")
	}
	static, err := demoAssets()
	if err != nil {
		return err
	}
	var reports []*experiment.Report
	for _, workers := range []int{1, 4} {
		label := fmt.Sprintf("%d workers", workers)
		if workers == 1 {
			label = "1 worker"
		}
		fmt.Fprintln(os.Stderr, "Capturing 8 jobs with", label)
		r, err := server.Execute(ctx, server.RunRequest{Lab: "worker-pool", Params: map[string]int{"workers": workers, "jobs": 8}, Request: experiment.Request{Mode: "trace", TimeoutMS: 120000}})
		if err != nil {
			return err
		}
		if r.Error != "" {
			return fmt.Errorf("%s: %s\n%s", label, r.Error, r.Output)
		}
		if r.Trace == nil || r.Trace.Incomplete {
			return fmt.Errorf("%s: missing or incomplete trace", label)
		}
		jobs := 0
		for _, ev := range r.Trace.Events {
			if ev.Category == "worker-pool.completed" {
				jobs++
			}
		}
		if jobs != 8 {
			return fmt.Errorf("%s: expected eight job completions, captured %d", label, jobs)
		}
		reports = append(reports, r)
	}
	return serveDemo(ctx, static, reports, *noBrowser)
}

// Release archives keep the lab beside the binary; Homebrew installs it in pkgshare.
func demoAssets() (string, error) {
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	exe, err = filepath.EvalSymlinks(exe)
	if err != nil {
		return "", err
	}
	bin := filepath.Dir(exe)
	for _, dir := range []string{filepath.Join(bin, "lab-ui"), filepath.Join(bin, "..", "share", "gofunc", "lab-ui"), filepath.Join(bin, "..", "dist")} {
		if info, err := os.Stat(filepath.Join(dir, "index.html")); err == nil && info.Mode().IsRegular() {
			return dir, nil
		}
	}
	return "", errors.New("lab assets missing: extract the complete release archive, reinstall with Homebrew, or run make web from the source checkout")
}

func serveDemo(ctx context.Context, static string, reports []*experiment.Report, noBrowser bool) error {
	lab, err := server.Handler(server.Config{StaticDir: static})
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	addr := listener.Addr().String()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/demo/worker-pool", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		_ = json.NewEncoder(w).Encode(reports)
	})
	mux.Handle("/", lab)
	srv := http.Server{ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != addr {
			http.Error(w, "unexpected host", http.StatusForbidden)
			return
		}
		mux.ServeHTTP(w, r)
	})}
	done := make(chan error, 1)
	go func() { done <- srv.Serve(listener) }()
	defer func() { _ = srv.Close() }()
	url := "http://" + addr + "/lab/compare?demo=worker-pool"
	fmt.Fprintln(os.Stderr, "Worker Pool lab:", url)
	fmt.Fprintln(os.Stderr, "Press Ctrl+C to stop the local lab.")
	if !noBrowser {
		if err := launchBrowser(url); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}
	select {
	case <-ctx.Done():
		return nil
	case err := <-done:
		return err
	}
}
