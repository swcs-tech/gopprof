# Technical Reference

Detailed tool behaviour, execution limits, and deployment instructions.

## Engineering Tools

Cycle modes with `m` in OpenTUI, or select a CLI mode. Tests and benchmarks require existing test functions in the selected
repository package. Runtime metrics are completion snapshots, not a live feed.

| Modes | Evidence |
| --- | --- |
| `trace`, `profile` / `pprof`, `metrics` | Runtime trace, seven pprof profile types, all available runtime metrics |
| `test`, `bench`, `coverage`, `fuzz` | Test JSON, three benchmark samples, atomic coverage, bounded fuzzing |
| `vet`, `packages`, `build`, `pgo` | Static diagnostics, dependencies, build commands, automatic PGO profile selection |
| `toolexec` | Built-in forwarding wrapper; JSONL tool arguments, package, duration, and exit status |
| `race`, `checkptr`, `asan`, `msan` | Detector output; sanitizer availability depends on the platform and C toolchain |
| `tools`, `tool` | Installed tool inventory and explicit native `go tool` execution |

```sh
./bin/gofunc metrics -dir /path/to/repo -entry ./cmd/service
./bin/gofunc bench -dir /path/to/repo -entry ./pkg
./bin/gofunc coverage -dir /path/to/repo -entry ./pkg
./bin/gofunc fuzz -dir /path/to/repo -entry ./pkg -function FuzzDecode
./bin/gofunc toolexec -dir /path/to/repo -timeout 120000
./bin/gofunc tools
./bin/gofunc tool -dir /path/to/profiles -- pprof -top cpu.pprof
./bin/gofunc tool -dir /path/to/repo -- cover -func coverage.out
bun run tui --mode metrics
```

`tool` forwards explicit arguments to an installed Go tool, including native
pprof, trace, objdump, nm, addr2line, cover, and compiler tools when available.
Collection and gofunc's profile tables and flamegraphs work independently of
native `go tool pprof`. Missing tools fail with the actual Go error. Nothing silently installs or substitutes another tool.
For a custom `-toolexec` executable, use the existing local `run` command with an
explicit `go build -toolexec=...` argument; automatic auditing uses the built-in
wrapper. Arbitrary commands remain local-only.

Fuzzing is limited to two seconds plus bounded minimization. Failing corpus
files are currently removed with the disposable copy; reproduce using `go test`
in your own checkout to retain them. Native tool writes are also discarded
unless explicitly collected by a preset. PGO uses an existing `default.pgo`;
a build without that file does not demonstrate an optimization. Benchmarks are
exploratory samples, not automated statistical comparisons.

References: [Go command](https://pkg.go.dev/cmd/go),
[runtime metrics](https://pkg.go.dev/runtime/metrics), and
[Go diagnostics](https://go.dev/doc/diagnostics).

## Native Lab Window

`gofunc app [capture.json]` shows a capture in a native window built with
[MyGo](https://github.com/egoist/mygo) 1.0.0-beta.10: goroutines on the left, the
chosen goroutine's timeline and intervals on the right, and the reason and stack
frames recorded at the chosen interval. It draws its own interface with package
`ui`; no webview, browser or local web server is involved. `Capture Worker Pool`
records a fresh trace in the window, and `Open` reads the path typed beside it.

The window covers inspection; per-function flame graphs, the Compare view and the
46 learn labs stay with `gofunc diff`, `gofunc inspect` and `gofunc tui`.

MyGo needs Go 1.27.3, which `go.mod` pins. `mygo.json` describes the desktop app
(`main` is `./cmd/gofunc`). Develop and package it with the CLI pinned in `go.mod`:

```sh
make app                    # run the native lab from bin/gofunc
make mygo                   # bundle the desktop app with the git version
go tool mygo dev            # live reload
go tool mygo build          # bundles in dist/mygo, one directory per platform
go tool mygo vet ./cmd/gofunc
```

`cmd/gofunc/app_test.go` runs the view without a window through `ui.NewTester`.

## Distributed Example

Run `go run ./examples/distributed` to start a loopback HTTP server and a separate
client process. Both of the `client.trace` and `server.trace` files it writes
carry the same application-provided request ID, so they can be read side by side
with `gofunc inspect client.trace` and `gofunc inspect server.trace`. Their
timestamps remain process-relative.

## Evidence And Current Limits

Local execution is trusted execution, not a sandbox: child commands retain your
user permissions. Copies reject symlinks/special files and omit `.git`; external
workspace modules are not resolved automatically. Commands receive the local
execution environment. Do not run untrusted repositories locally.

Traces are bounded to 64 MiB and 200,000 events. A longer trace keeps its first
200,000 events and is marked incomplete. Intervals are reconstructed between observed transitions;
channel identity, individual message flow, and cross-process clock alignment are
not inferred. Profile samples are measurements, not exact execution counts.

Timeouts and abrupt process exits can prevent artifact finalization. Services
must finish their workload and return normally to flush main instrumentation;
automatic service orchestration and graceful capture of arbitrary processes are
not implemented. Detached processes are outside local process-group cleanup.

The native window draws its own interface with MyGo; the OpenTUI session and the
CLI share the same report JSON. Windows and GitHub URL execution are outside this
release.

## Validation

```sh
make check
go test -tags=integration -v ./internal/labs
```
