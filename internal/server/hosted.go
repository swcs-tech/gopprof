package server

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"strconv"
	"time"

	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/labs"
	"github.com/atharvamhaske/gofunc/internal/runner"
)

func runHosted(ctx context.Context, cfg Config, req RunRequest) (*experiment.Report, error) {
	if req.Lab == "" || req.Source != "" || req.Dir != "" || len(req.Command) > 0 || req.Entry != "" || req.Function != "" {
		return nil, errors.New("hosted execution accepts only a curated lab, variant, and numeric parameters")
	}
	if _, err := labs.Source(req.Lab, req.Variant, req.Params); err != nil {
		return nil, err
	}
	if req.GOMAXPROCS < 0 || req.GOMAXPROCS > 8 || req.GOGC < 0 || req.GOGC > 10000 {
		return nil, errors.New("runtime parameters out of range")
	}
	allowed := map[string]bool{"": true, "trace": true, "profile": true, "race": true, "run": true, "escape": true, "asm": true, "ssa": true, "gc": true, "scheduler": true, "metrics": true, "pprof": true, "checkptr": true, "vet": true, "build": true, "tools": true}
	if !allowed[req.Mode] {
		return nil, errors.New("unknown mode")
	}
	if req.Variant == "" {
		req.Variant = "minimal"
	}
	if req.Mode == "" {
		req.Mode = "trace"
	}
	docker, err := exec.LookPath("docker")
	if err != nil {
		return nil, err
	}
	var random [12]byte
	if _, err := rand.Read(random[:]); err != nil {
		return nil, err
	}
	name := "gofunc-" + hex.EncodeToString(random[:])
	defer func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = exec.CommandContext(cleanup, docker, "rm", "-f", name).Run()
	}()
	args := []string{docker, "run", "--rm", "--name", name, "--network=none", "--read-only", "--cpus=1", "--memory=768m", "--memory-swap=768m", "--pids-limit=128", "--cap-drop=ALL", "--security-opt=no-new-privileges", "--user=65534:65534", "--tmpfs=/tmp:rw,exec,nosuid,size=512m", "--env=GOCACHE=/tmp/gocache", "--env=HOME=/tmp", "--env=GOPROXY=off", "--env=GOSUMDB=off", cfg.Image, "lab", req.Lab, "-variant", req.Variant, "-mode", req.Mode, "-timeout", "60000", "-gomaxprocs", strconv.Itoa(req.GOMAXPROCS), "-gogc", strconv.Itoa(req.GOGC)}
	for key, value := range req.Params {
		args = append(args, "-"+key, strconv.Itoa(value))
	}
	dir, err := os.MkdirTemp("", "gofunc-host-*")
	if err != nil {
		return nil, err
	}
	defer func() { _ = os.RemoveAll(dir) }()
	result, err := runner.Run(ctx, runner.Options{Dir: dir, Args: args, Env: os.Environ(), Timeout: 90 * time.Second, MaxOutputBytes: 64 << 20, MaxCopyBytes: 1, MaxCopyEntries: 1, MaxArtifactBytes: 1})
	if result.OutputTruncated {
		return nil, errors.New("hosted report exceeded response limit")
	}
	var report experiment.Report
	if decodeErr := json.Unmarshal([]byte(result.Output), &report); decodeErr != nil {
		if err != nil {
			return nil, errors.Join(err, errors.New(result.Output))
		}
		return nil, decodeErr
	}
	return &report, nil
}
