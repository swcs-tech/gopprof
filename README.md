<div align="center">
<img src="docs/readme/gopher-icon.svg" alt="gofunc logo" width="64" height="64">
<h1>gofunc</h1>
<p>A local Go runtime laboratory. Capture a workload from the command line, then follow its goroutines, heap growth, and sampled call stacks in a native window or a terminal.</p>
<p><a href="docs/RUNBOOK.md">Setup guide</a> · <a href="docs/REFERENCE.md">Technical reference</a> · <a href="LICENSE">MIT license</a></p>
</div>

## Capture your first trace

Install the CLI on macOS or Linux with Homebrew. The formula also installs Go for compiling workloads.

```sh
brew install atharvamhaske/tap/gofunc
gofunc app
```

Without Homebrew, install the latest release into `~/.local` with one command. No sudo is needed.

```sh
curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | sh
```

In the window, choose `Capture Worker Pool`, then pick a goroutine on the left. Its timeline and intervals show where it ran or waited, and the stack the trace recorded at the interval you select. `gofunc tui` is the same inspector in the terminal: press Enter to run Worker Pool, use ↑/↓ for goroutines, ←/→ for intervals, and `q` to quit. To save a capture and reopen it later, run

```sh
gofunc lab worker-pool -mode trace > worker-pool.gofunc.json
gofunc app worker-pool.gofunc.json
```

The window needs no browser and no web server: it draws its own interface with [MyGo](https://github.com/egoist/mygo). To compare behavior, repeat the capture with `-variant production` or `-variant broken`.

## Explore and compare captures

```sh
gofunc lab worker-pool -workers 1 > before.json
gofunc lab worker-pool -workers 4 > after.json
gofunc diff -markdown before.json after.json
```

The two finish times show when the last of eight jobs completed with one worker and with four. `diff` compares two complete trace reports. Trace elapsed is wall-clock time within the capture. Cumulative wait sums waiting intervals across goroutines, including overlapping waits. Rows below those totals rank wait reasons by absolute change. Omit `-markdown` for terminal output.

`inspect` decodes a raw trace or a pprof file into the same report JSON the viewers read, so anything you can capture you can also print:

```sh
gofunc inspect client.trace > client.gofunc.json
gofunc inspect cpu.pprof > profile.gofunc.json
```

## Use the CLI with your project

Pass a local checkout with `-dir` and a package relative to that checkout with `-entry`.

```sh
gofunc trace -dir /path/to/repo -- go test .
gofunc bench -dir /path/to/repo -entry ./pkg
gofunc coverage -dir /path/to/repo -entry ./pkg
```

For a service that is already running and imports `net/http/pprof`, `attach` records a 5 second execution trace, a CPU profile, and goroutine and heap snapshots without restarting it.

```sh
gofunc attach localhost:6060 > live.gofunc.json
gofunc app live.gofunc.json
```

| Question | Tool | What to inspect |
| --- | --- | --- |
| Which goroutine waited? | `trace` | State transitions, elapsed intervals, recorded processor and OS thread |
| Where were CPU time or allocations sampled? | `profile` or `pprof` | Flat and cumulative function weights, stack samples |
| How much memory did the runtime report? | `metrics`, `gc` | Runtime metric snapshots and GC diagnostics |
| What did the compiler do? | `escape`, `asm`, `ssa` | Escape and inlining decisions, assembly, SSA for a selected function |
| What happened under test? | `test`, `race`, `bench`, `coverage` | Test output, reported races, benchmark samples, coverage |

Local workloads run with your user permissions. Choose a workload that finishes normally so the runtime can flush its capture. A trace interval represents elapsed time. [Command examples and capture limits](docs/REFERENCE.md)

<details>
<summary>CLI help and terminal UI screenshots</summary>

<img src="docs/readme/cli-charm.png" alt="gofunc CLI help grouped by runtime, test, and build commands" width="100%">
<img src="docs/readme/tui.png" alt="Terminal UI displaying the Worker Pool source and captured events" width="100%">
</details>

## Use gofunc from an AI assistant

`gofunc mcp` runs an MCP server on stdio. Add it to Claude Code with

```sh
claude mcp add gofunc -- gofunc mcp
```

Other MCP clients take the command `gofunc` with the argument `mcp`. The server offers five tools: `list_labs`, `run` (a lab or a local project, saving the full report), `attach` (a running service), `inspect` (a report, trace or pprof file), and `diff` (two trace reports). Each summary lists wait reasons, goroutines still blocked when the capture ended, and top profile functions. `run` executes code with your user permissions.

## Run the interfaces locally

Clone the repository. Building needs Go, which `go.mod` pins at 1.27.3 or later; the terminal interface needs Bun 1.3 or later.

```sh
make build     # bin/gofunc
make app       # the native window
make tui       # the OpenTUI session, after bun install
make mygo      # a desktop bundle in dist/mygo, with the git version
```

`make check` runs the Go race and integration tests, `go vet`, the MyGo UI check, the TUI type check, and the TUI and model tests. The native window's view has its own test that runs without opening a window.

## CLI releases and Homebrew

[Download the latest release](https://github.com/atharvamhaske/gofunc/releases/latest) for macOS, Linux or Windows on ARM64 or AMD64. To verify a manual download, compare its SHA-256 hash with the matching entry in the release’s `SHA256SUMS` file. Install Go to execute workloads with the downloaded binary.

The install script does those steps for you on Linux or macOS, ARM64 or AMD64. It downloads the archive for your machine, checks it against `SHA256SUMS`, and installs the CLI to `~/.local/bin`. If the checksum does not match, nothing is installed. Run it again to upgrade; an existing binary is only replaced once the new one is in place. It prints the line to add if `~/.local/bin` is not on your `PATH`, and warns when Go is missing. To pin a release or choose another location, set `GOFUNC_VERSION` or `GOFUNC_PREFIX`:

```sh
curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | GOFUNC_VERSION=v0.2.1 GOFUNC_PREFIX="$HOME/.gofunc" sh
```

The [Homebrew tap](https://github.com/atharvamhaske/homebrew-tap) selects the archive for your platform and verifies its checksum. To upgrade an existing installation, run `brew update` followed by `brew upgrade atharvamhaske/tap/gofunc`. To smoke-test an installation, run `brew test atharvamhaske/tap/gofunc`. It runs the Worker Pool lab and checks the resulting trace for events and goroutines.

To build the CLI from source, use Go 1.27.3 or later and Make:

```sh
git clone https://github.com/atharvamhaske/gofunc.git
cd gofunc
make build
./bin/gofunc --help
```

## Architecture

```mermaid
%%{init: {"look": "handDrawn", "theme": "base", "themeVariables": {"fontSize": "15px", "lineColor": "#495057", "clusterBkg": "#f3f0ff", "clusterBorder": "#7048e8", "edgeLabelBackground": "#ffffff"}, "flowchart": {"curve": "basis", "nodeSpacing": 24, "rankSpacing": 56}}}%%
flowchart LR
  App["gofunc app<br/>native window"]
  TUI["Terminal UI"]
  AI["AI assistant"]
  CLI["gofunc CLI<br/>lab, run, inspect"]

  Req["gofunc request<br/>JSON on stdin"]
  MCP["gofunc mcp<br/>stdio"]

  subgraph Engine["Go engine"]
    Exp["experiment<br/>instrument"] --> Run["runner<br/>temp copy, go run"] --> Ana["analysis<br/>trace and pprof"]
  end

  Service["Running service<br/>net/http/pprof"]

  App --> Exp
  TUI --> Req
  AI --> MCP
  Req --> Exp
  MCP --> Exp
  CLI --> Exp
  MCP -- "attach" --> Service
  CLI -- "attach" --> Service

  classDef client fill:#dbe4ff,stroke:#4263eb,color:#1c2a6b
  classDef local fill:#d3f9d8,stroke:#2f9e44,color:#1b5e2b
  classDef engine fill:#e5dbff,stroke:#7048e8,color:#3b1f8f
  classDef service fill:#fff3bf,stroke:#f08c00,color:#6b4200
  class App,TUI,AI,CLI client
  class Req,MCP local
  class Exp,Run,Ana engine
  class Service service
```

Every path returns the same Report JSON, so a capture from any interface opens in the others.

- The native window draws its own interface with MyGo and binds no webview.
- The runner copies your project to a temp directory, runs it with tracing on, and enforces time and output limits.
- Analysis keeps intervals between observed state transitions and never infers channel messages or cross-process clock alignment.

## Development and documentation

- `make check` runs Go race and integration tests, `go vet`, `go tool mygo vet`, the TUI type check, and the TUI and model tests.
- For memory settings, capture verification, and troubleshooting, read the [operations runbook](docs/RUNBOOK.md).
- For supported tools, distributed captures, and evidence limits, read the [technical reference](docs/REFERENCE.md).

## Stargazers

Thank you to everyone who starred gofunc.

[![Stargazers](https://raw.githubusercontent.com/atharvamhaske/gofunc/stargazers/stargazers.svg)](https://github.com/atharvamhaske/gofunc/stargazers)

<a href="https://star-history.com/#atharvamhaske/gofunc&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=atharvamhaske/gofunc&type=Date&theme=dark" />
    <img alt="Star history of gofunc" src="https://api.star-history.com/svg?repos=atharvamhaske/gofunc&type=Date" />
  </picture>
</a>

## License

gofunc is free and open source under the [MIT license](LICENSE). Third-party code, fonts, and artwork retain their respective notices.
