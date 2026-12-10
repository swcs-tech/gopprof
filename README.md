<div align="center">
<img src="waitlist/gopher-icon.svg" alt="gofunc logo" width="64" height="64">
<h1>gofunc</h1>
<p>A local Go runtime laboratory. Capture a workload from the command line, then follow its goroutines, heap growth, and sampled call stacks in a browser.</p>
<p><a href="https://gofunc.xyz/lab">gofunc.xyz</a> is a Go execution trace viewer and pprof flame graph viewer that runs in your browser, plus <a href="https://gofunc.xyz/lab/learn">46 labs for learning Go concurrency</a>.</p>
<p><a href="https://gofunc.xyz/lab">Open the lab</a> · <a href="docs/RUNBOOK.md">Setup guide</a> · <a href="docs/REFERENCE.md">Technical reference</a> · <a href="LICENSE">MIT license</a></p>
</div>

## Capture your first trace

Install the CLI on macOS or Linux with Homebrew. The formula also installs Go for compiling workloads.

```sh
brew install atharvamhaske/tap/gofunc
gofunc tui
```

Without Homebrew, install the latest release into `~/.local` with one command. No sudo is needed.

```sh
curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | sh
```

Press Enter to run Worker Pool. Use ↑/↓ to select a goroutine, ←/→ to inspect its intervals, and `q` to quit. To save a capture and reopen it later, run

```sh
gofunc lab worker-pool -mode trace > worker-pool.gofunc.json
gofunc tui worker-pool.gofunc.json
```

`gofunc app [capture.json]` opens the same capture in a native window instead: a list of goroutines, the chosen goroutine's timeline, its intervals, and the stack recorded at the one you pick. It needs no browser and no web server; `Capture Worker Pool` records a fresh trace in the window. Builds and bundles for the desktop use MyGo 1.0.0-beta.10, the Go version `go.mod` pins.

Open the browser lab, choose Import a capture, and select the JSON report. In Timeline, select a colored interval to see which goroutine was running or waiting, for how long, and which stack frames the trace recorded. To compare behavior, repeat the capture with `-variant production` or `-variant broken`. [Open the lab](https://gofunc.xyz/lab)

<img src="docs/readme/workspace.png" alt="Go source beside a captured goroutine timeline in the Scheduler Distribution experiment" width="100%">

## Explore and compare captures

Run the demo or compare two captures from the same workload.

```sh
gofunc demo worker-pool
gofunc open worker-pool.gofunc.json
gofunc lab worker-pool -workers 1 > before.json
gofunc lab worker-pool -workers 4 > after.json
gofunc diff -markdown before.json after.json
```

The demo opens the local lab’s Compare view. The two finish times show when the last of eight jobs completed with one worker and with four. Each mark on the shared time scale represents one completed job. Choose `Inspect trace` under either run to open its goroutine timeline. Keep the CLI running while exploring and press Ctrl+C to stop it. Use `gofunc demo worker-pool -no-browser` to print the URL without opening a browser.

For a single saved capture, `open` writes a standalone dashboard to a private temporary HTML file. Use `gofunc open -out capture.html capture.json` to export it. The HTML includes capture data such as source and command output.

`diff` compares two complete trace reports. Trace elapsed is wall-clock time within the capture. Cumulative wait sums waiting intervals across goroutines, including overlapping waits. Rows below those totals rank wait reasons by absolute change. Omit `-markdown` for terminal output.

## Use the CLI with your project

Pass a local checkout with `-dir` and a package relative to that checkout with `-entry`. For an existing capture, pass the file directly to `inspect`.

```sh
gofunc trace -dir /path/to/repo -- go test .
gofunc bench -dir /path/to/repo -entry ./pkg
gofunc coverage -dir /path/to/repo -entry ./pkg
gofunc inspect cpu.pprof > profile.gofunc.json
```

For a service that is already running and imports `net/http/pprof`, `attach` records a 5 second execution trace, a CPU profile, and goroutine and heap snapshots without restarting it. Open the report like any other capture.

```sh
gofunc attach localhost:6060 > live.gofunc.json
gofunc open live.gofunc.json
```

| Question | Tool | What to inspect |
| --- | --- | --- |
| Which goroutine waited? | `trace` | State transitions, elapsed intervals, recorded processor and OS thread |
| Where were CPU time or allocations sampled? | `profile` or `pprof` | Flat and cumulative function weights, stack samples, flamegraph |
| How much memory did the runtime report? | `metrics`, `gc` | Runtime metric snapshots and GC diagnostics |
| What did the compiler do? | `escape`, `asm`, `ssa` | Escape and inlining decisions, assembly, SSA for a selected function |
| What happened under test? | `test`, `race`, `bench`, `coverage` | Test output, reported races, benchmark samples, coverage |

Local workloads run with your user permissions. Choose a workload that finishes normally so the runtime can flush its capture. A flamegraph frame’s width represents sample weight. A trace interval represents elapsed time. [Command examples and capture limits](docs/REFERENCE.md)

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

For the full browser workspace or OpenTUI source editor, clone the repository, install Bun 1.3+, and run these commands from the repository root.

```sh
bun install --frozen-lockfile
make dev
```

Open [localhost:7070](http://localhost:7070). Choose Worker Pool, then Run experiment to compile the example on your machine and inspect the resulting trace. On a memory-constrained machine, use `make LOW_MEMORY=1 dev`. For a keyboard-driven terminal session, use `make tui`.

To run code from the hosted lab, start the CLI with the site's exact HTTPS origin and paste the printed session token into Connect runner → My computer. Stopping the runner revokes the token.

```sh
gofunc serve -allow-origin https://gofunc.xyz
```

## How browser imports work

The static lab can open a capture without pairing a runner. JSON reports are validated directly. For a raw Go trace or a pprof file, the page transfers the file bytes to a Web Worker. The worker loads the Go WebAssembly parser, decodes the artifact, and returns the data used by the timeline or profile views. The file stays in the browser.

Use `.trace` or `.out` for execution traces and `.pprof` or `.prof` for profiles. The import limit is 64 MiB per file. Binary parsing has a 30-second timeout. Compiling and executing Go source requires a runner.

`make wasm` builds `cmd/tracewasm` for `GOOS=js GOARCH=wasm` and copies the matching Go runtime loader, `wasm_exec.js`, alongside `trace.wasm`. Use `make web` to build the complete static site into `dist/`.

## CLI releases and Homebrew

[Download the latest release](https://github.com/atharvamhaske/gofunc/releases/latest) for macOS, Linux or Windows on ARM64 or AMD64. Each archive contains the CLI, license, and compiled lab. Keep the extracted `lab-ui` directory beside the executable for manual installs. To verify a manual download, compare its SHA-256 hash with the matching entry in the release’s `SHA256SUMS` file. Install Go to execute workloads with the downloaded binary.

The install script does those steps for you on Linux or macOS, ARM64 or AMD64. It downloads the archive for your machine, checks it against `SHA256SUMS`, and installs the CLI to `~/.local/bin` and the lab to `~/.local/share/gofunc/lab-ui`. If the checksum does not match, nothing is installed. Run it again to upgrade; an existing install is only replaced once the new files are in place. It prints the line to add if `~/.local/bin` is not on your `PATH`, and warns when Go is missing. To pin a release or choose another location, set `GOFUNC_VERSION` or `GOFUNC_PREFIX`:

```sh
curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | GOFUNC_VERSION=v0.2.1 GOFUNC_PREFIX="$HOME/.gofunc" sh
```

The [Homebrew tap](https://github.com/atharvamhaske/homebrew-tap) selects the archive for your platform and verifies its checksum. To upgrade an existing installation, run `brew update` followed by `brew upgrade atharvamhaske/tap/gofunc`. To smoke-test an installation, run `brew test atharvamhaske/tap/gofunc`. It runs the Worker Pool lab and checks the resulting trace for events and goroutines.

To build the CLI from source, use Go 1.26.5 or later and Make:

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
  Web["Lab UI"]
  TUI["Terminal UI"]
  AI["AI assistant"]
  CLI["gofunc CLI<br/>lab, run, inspect"]

  Worker["Web Worker<br/>analysis in trace.wasm"]
  Serve["gofunc serve<br/>loopback, session token"]
  HServe["gofunc serve -hosted<br/>invite token"]
  Docker["Docker sandbox<br/>no network, read-only"]
  Req["gofunc request<br/>JSON on stdin"]
  MCP["gofunc mcp<br/>stdio"]

  subgraph Engine["Go engine"]
    Exp["experiment<br/>instrument"] --> Run["runner<br/>temp copy, go run"] --> Ana["analysis<br/>trace and pprof"]
  end

  Service["Running service<br/>net/http/pprof"]

  Web -- "import file" --> Worker
  Web -- "run on my computer" --> Serve
  Web -- "run on invited host" --> HServe --> Docker
  TUI --> Req
  AI --> MCP
  Serve --> Exp
  Docker --> Exp
  Req --> Exp
  MCP --> Exp
  CLI --> Exp
  MCP -- "attach" --> Service
  CLI -- "attach" --> Service

  classDef client fill:#dbe4ff,stroke:#4263eb,color:#1c2a6b
  classDef browser fill:#c5f6fa,stroke:#0c8599,color:#0b4f59
  classDef local fill:#d3f9d8,stroke:#2f9e44,color:#1b5e2b
  classDef hosted fill:#ffe8cc,stroke:#e8590c,color:#7a2e06
  classDef engine fill:#e5dbff,stroke:#7048e8,color:#3b1f8f
  classDef service fill:#fff3bf,stroke:#f08c00,color:#6b4200
  class Web,TUI,AI,CLI client
  class Worker browser
  class Serve,Req,MCP local
  class HServe,Docker hosted
  class Exp,Run,Ana engine
  class Service service
```

Every path returns the same Report JSON, so a capture from any client opens in every viewer.

- Imports never leave the browser. A Web Worker runs `internal/analysis` compiled to WebAssembly.
- A paired local runner listens only on loopback. It accepts the one HTTPS origin given to `-allow-origin` and a session token that dies with the process.
- An invited runner executes curated labs only, each in a Docker container with no network, a read-only root, and CPU, memory and process limits.
- The runner copies your project to a temp directory, runs it with tracing on, and enforces time and output limits.

## Development and documentation

- `make check` runs Go race and integration tests, vet, TUI type checks, TUI and web model tests, and the frontend build.
- For runner pairing, memory settings, ports, health checks, and troubleshooting, read the [operations runbook](docs/RUNBOOK.md).
- For supported tools, hosted execution, distributed captures, and evidence limits, read the [technical reference](docs/REFERENCE.md).
- For a browser-to-runner smoke test and the release checklist, follow the [end-to-end test runbook](docs/E2E-RUNBOOK.md).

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
