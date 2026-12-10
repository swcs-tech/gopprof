package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/atharvamhaske/gofunc/internal/analysis"
	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/labs"
	"github.com/atharvamhaske/gofunc/internal/server"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:]); err != nil {
		printError(os.Stderr, err)
		os.Exit(1)
	}
}
func run(ctx context.Context, args []string) error {
	if len(args) == 0 || args[0] == "help" || args[0] == "--help" {
		return printHelp(os.Stdout)
	}
	switch args[0] {
	case "version", "--version", "-v":
		_, err := fmt.Println("gofunc", buildVersion())
		return err
	case "tui":
		return inspectTerminal(ctx, args[1:])
	case "app":
		return openLab(ctx, args[1:])
	case "open":
		return openCapture(args[1:])
	case "demo":
		return workerPoolDemo(ctx, args[1:])
	case "diff":
		return diffCaptures(args[1:], os.Stdout)
	case "labs":
		all, err := labs.All()
		if err != nil {
			return err
		}
		return json.NewEncoder(os.Stdout).Encode(all)
	case "request":
		var req server.RunRequest
		dec := json.NewDecoder(io.LimitReader(os.Stdin, 512<<10))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&req); err != nil {
			return err
		}
		r, err := server.Execute(ctx, req)
		if err != nil {
			return err
		}
		return emitReport(r)
	case "inspect":
		if len(args) != 2 {
			return errors.New("inspect requires one file")
		}
		f, err := os.Open(args[1])
		if err != nil {
			return err
		}
		defer func() { _ = f.Close() }()
		data, err := io.ReadAll(io.LimitReader(f, analysis.MaxArtifactBytes+1))
		if err != nil {
			return err
		}
		var result any
		if strings.HasSuffix(args[1], ".pprof") || strings.HasSuffix(args[1], ".prof") {
			result, err = analysis.ParseProfile(data)
		} else {
			result, err = analysis.ParseTrace(data)
		}
		if err != nil {
			return err
		}
		return json.NewEncoder(os.Stdout).Encode(result)
	case "serve":
		return serve(ctx, args[1:])
	case "mcp":
		return serveMCP(ctx)
	case "attach":
		return attach(ctx, args[1:])
	}
	set := flag.NewFlagSet(args[0], flag.ContinueOnError)
	req := server.RunRequest{Request: experiment.Request{Mode: args[0]}}
	remaining := args[1:]
	if args[0] == "lab" {
		if len(remaining) == 0 {
			return errors.New("lab ID required")
		}
		req.Lab = remaining[0]
		remaining = remaining[1:]
		req.Mode = "trace"
	}
	set.StringVar(&req.Dir, "dir", "", "repository directory")
	set.StringVar(&req.Entry, "entry", ".", "main package path")
	set.StringVar(&req.Mode, "mode", req.Mode, "tooling mode")
	set.StringVar(&req.Variant, "variant", "minimal", "lab variant")
	set.StringVar(&req.Function, "function", "", "SSA function or fuzz target")
	set.IntVar(&req.TimeoutMS, "timeout", 15000, "total timeout in ms")
	set.IntVar(&req.GOMAXPROCS, "gomaxprocs", 0, "GOMAXPROCS (0 inherits)")
	set.IntVar(&req.GOGC, "gogc", 0, "GOGC (0 inherits)")
	params := map[string]*int{}
	for key, value := range map[string]int{"jobs": 8, "workers": 3, "buffer": 2, "delayMS": 8} {
		params[key] = set.Int(key, value, "lab parameter")
	}
	if err := set.Parse(remaining); err != nil {
		return err
	}
	req.Command = set.Args()
	if req.Mode == "tool" && len(req.Command) > 0 && req.Command[0] != "go" {
		req.Command = append([]string{"go", "tool"}, req.Command...)
	}
	if req.Lab != "" {
		req.Entry = ""
		req.Params = map[string]int{}
		for k, v := range params {
			req.Params[k] = *v
		}
	} else if req.Dir == "" {
		req.Dir = "."
	}
	r, err := server.Execute(ctx, req)
	if err != nil {
		return err
	}
	return emitReport(r)
}
func emitReport(r *experiment.Report) error {
	if err := json.NewEncoder(os.Stdout).Encode(r); err != nil {
		return err
	}
	if r.Error != "" {
		return errors.New("experiment failed; see error and output in JSON report")
	}
	return nil
}
func serve(ctx context.Context, args []string) error {
	set := flag.NewFlagSet("serve", flag.ContinueOnError)
	addr := set.String("addr", "127.0.0.1:7070", "listen address")
	static := set.String("static", "dist", "static web directory")
	allowedOrigin := set.String("allow-origin", "", "pair local execution with this exact HTTPS website origin")
	hosted := set.Bool("hosted", false, "isolated curated labs only")
	image := set.String("image", "gofunc-sandbox:local", "sandbox Docker image")
	pprofAddr := registerPprofFlag(set)
	if err := set.Parse(args); err != nil {
		return err
	}
	if pprofAddr.addr != "" {
		_, stopPprof, err := startPprofServer(ctx, pprofAddr.addr)
		if err != nil {
			return err
		}
		defer stopPprof()
	}
	if !*hosted && !strings.HasPrefix(*addr, "127.0.0.1:") && !strings.HasPrefix(*addr, "localhost:") {
		return errors.New("local execution server must bind to loopback")
	}
	if *hosted && *allowedOrigin != "" {
		return errors.New("allow-origin is for a local runner, not hosted mode")
	}
	cfg := server.Config{StaticDir: *static, Hosted: *hosted, Image: *image}
	if *hosted {
		cfg.Token, cfg.AllowedOrigin = os.Getenv("GOFUNC_INVITE_TOKEN"), os.Getenv("GOFUNC_ALLOWED_ORIGIN")
	} else if *allowedOrigin != "" {
		cfg.AllowedOrigin = *allowedOrigin
		var token [32]byte
		if _, err := rand.Read(token[:]); err != nil {
			return err
		}
		cfg.Token = hex.EncodeToString(token[:])
	}
	handler, err := server.Handler(cfg)
	if err != nil {
		return err
	}
	srv := &http.Server{Addr: *addr, Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 150 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16384}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	if !cfg.Hosted && interactiveTerminal() {
		return serveInteractive(ctx, srv, cfg)
	}
	if !cfg.Hosted && cfg.Token != "" {
		fmt.Fprintln(os.Stderr, "Paired website:", cfg.AllowedOrigin)
		fmt.Fprintln(os.Stderr, "Session token (paste into Runner settings):", cfg.Token)
		fmt.Fprintln(os.Stderr, "Stopping this runner revokes the token. Only run code you trust.")
	}
	fmt.Fprintln(os.Stderr, "gofunc listening on http://"+*addr+" (hosted="+strconv.FormatBool(*hosted)+")")
	err = srv.ListenAndServe()
	if errors.Is(err, http.ErrServerClosed) {
		return nil
	}
	return err
}
