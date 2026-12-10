# gofunc Operations Runbook

## Choose An Interface

| Interface | Command | Execution |
| --- | --- | --- |
| Native window | `gofunc app [capture.json]` | Your computer |
| Terminal UI | `gofunc tui [capture.json]` | Your computer |
| CLI and JSON reports | `gofunc lab …`, `gofunc trace …` | Your computer |
| AI assistants | `gofunc mcp` | Your computer |

No interface serves a page, opens a port or needs a background process; each one
runs a workload in place and reads the report it produces. Run commands from the
repository root. Building needs Go 1.27.3 or later, which `go.mod` requires and
Go downloads on its own; the OpenTUI session needs Bun 1.3 or later, and desktop
bundles need the MyGo CLI pinned in `go.mod`. The local runner executes trusted
code with your permissions.

## Memory Controls: What Can Change When?

| Control | Scope | When it takes effect |
| --- | --- | --- |
| `make LOW_MEMORY=1 …` | Build gofunc with two Go processors and one package at a time | Next build; slower cold compilation |
| `make LOW_MEMORY=0 …` | Normal Go build parallelism | Next build; no reserved RAM allocation |
| CLI `-gomaxprocs` | Experiment Go scheduler; may also affect Go build subprocesses | Next run |
| CLI `-gogc` | Experiment GC target | Next run |
| `GOMEMLIMIT` in the environment | The experiment and its Go child processes | Next run |

There is no live memory slider and no server to reconfigure: every run reads the
flags and environment it was started with. Finish the current run before changing
experiment parameters.

Lower GOGC generally trades more GC work for less heap growth. Higher GOGC allows
more growth between collections. `-gomaxprocs` controls CPU parallelism, not
goroutine count or a memory quota. Neither setting is a hard memory limit.

`GOMEMLIMIT` is a soft budget for Go-managed memory in each Go process. It excludes
some memory, may be exceeded, and does not cap the combined compiler, program and
native allocations. Too small a budget can increase GC work. See the
[Go GC guide](https://go.dev/doc/gc-guide#Memory_limit).

### Build With Low Or Normal Memory

```sh
make LOW_MEMORY=1 build
# Switch back on a subsequent build:
make LOW_MEMORY=0 build
```

Do not clear the Go cache to switch modes. Cached packages avoid repeated work.
After building, start the binary directly instead of rebuilding it each time.

### Memory Profiles For A Run

Optional starting points for small trusted exercises, not guaranteed RAM bounds or
measured capacity promises. Run one at a time.

```sh
# Normal: remove a previously exported soft budget for this run.
env -u GOMEMLIMIT ./bin/gofunc lab worker-pool -mode trace > .gofunc/worker.json

# Lower-memory experiment compilation and a per-Go-process soft budget.
GOFLAGS="${GOFLAGS:+$GOFLAGS }-p=1" GOMEMLIMIT=256MiB ./bin/gofunc lab worker-pool -mode trace > .gofunc/worker.json

# More headroom if the smaller budget causes GC pressure.
GOMEMLIMIT=512MiB ./bin/gofunc lab worker-pool -mode trace > .gofunc/worker.json
```

`env -u GOMEMLIMIT` does not clear other exported settings such as `GOFLAGS`;
inspect them if behavior is unexpected. Run a workload that finishes normally so
the runtime can flush its capture.

### Compare Two Runs

```sh
mkdir -p .gofunc
./bin/gofunc lab worker-pool -mode trace -gomaxprocs 2 -gogc 20 > .gofunc/worker-gc20.json
./bin/gofunc lab worker-pool -mode trace -gomaxprocs 2 -gogc 100 > .gofunc/worker-gc100.json
./bin/gofunc diff .gofunc/worker-gc20.json .gofunc/worker-gc100.json
```

The tiny worker-pool example may allocate too little to show a meaningful GC
difference. For performance conclusions use a representative workload and
repeated measurements. Keep `-gomaxprocs` fixed when comparing GOGC; keep GOGC
fixed when comparing `-gomaxprocs`. Each run is independent of the others.

## Runbook: Inspect A Capture

### Build And Start

```sh
make LOW_MEMORY=1 build
./bin/gofunc app                                   # empty window, capture from it
./bin/gofunc app .gofunc/worker.json               # open a saved capture
./bin/gofunc tui .gofunc/worker.json               # same capture in the terminal
```

The window and the TUI start their own workloads when asked; neither needs a server.

### Verify A Capture

```sh
mkdir -p .gofunc
./bin/gofunc lab worker-pool -mode trace > .gofunc/smoke.json
./bin/gofunc app .gofunc/smoke.json
```

The readiness gate is: exit status 0, a report with trace events and goroutines,
and a window that lists the goroutines and shows the stack recorded at a chosen
interval. A partial trace warning is not a successful complete capture.

### Stop And Restart

Close the window, or press `q` in the TUI. There is no listener to confirm and no
token to revoke; no rebuild is needed unless code changed.

## Observe And Diagnose

When a run uses too much memory, find which process grows before changing a
setting: the compiler, the instrumented program, or the viewer.

| Symptom | Check | Recovery |
| --- | --- | --- |
| Run times out | Output and workload duration | Shorten the workload; `-timeout` accepts up to 120000 ms |
| High RAM / memory pressure | Which process is growing; number of active runs | Finish or cancel runs; serialize builds; reduce capture size |
| Lower budget makes execution slower | GC activity; live working set | Increase or remove the soft budget and compare again |
| Capture is marked incomplete | Event count and warnings in the report | Capture a shorter interval; traces keep their first 200,000 events |
| Window shows no goroutines | Report mode and `trace` field | Capture with `-mode trace`; profile and metrics runs carry no timeline |
| Report lost after closing a viewer | Reports are the JSON files you saved | Redirect runs to a file, as above |

To measure a build's timing and resource use, macOS supports
`/usr/bin/time -l make LOW_MEMORY=1 build`; its maximum RSS is not a simultaneous
process-tree sum. Linux GNU time uses `/usr/bin/time -v` and reports different units.

## Change, Verify, Roll Back

Before an upgrade, export useful reports and record `git rev-parse HEAD`. Build
and verify locally with `make check`, then run one capture end to end through
`gofunc app` before replacing an installed binary.

For a rollback, build a separate worktree of the recorded good revision, keeping
the current checkout and your changes, and run that binary. Do not reset the main
checkout destructively.
