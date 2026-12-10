package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strings"
	"syscall"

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
		return openLab(args[1:])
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
