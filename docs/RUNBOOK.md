# gofunc Operations Runbook

## Choose An Operating Mode

| Mode | Website | Execution | Required processes |
| --- | --- | --- | --- |
| Fully local | `http://127.0.0.1:7070` | Your computer | One `gofunc serve` process |
| Vercel + local runner | Your production HTTPS origin | Your computer | Vercel static site and one paired local runner |

Neither mode needs Docker. Run commands from the repository root. Requires Go
1.26.5 and Bun 1.3+. The local runner executes trusted code with your permissions.
Vercel does not receive execution requests through its backend in the paired mode;
the website's JavaScript communicates directly with localhost.

## Memory Controls: What Can Change When?

| Control | Scope | When it takes effect |
| --- | --- | --- |
| `make LOW_MEMORY=1 …` | Build gofunc and its WASM parser with two Go processors and one package at a time | Next build; slower cold compilation |
| `make LOW_MEMORY=0 …` | Normal Go build parallelism | Next build; no reserved RAM allocation |
| UI P / CLI `-gomaxprocs` | Experiment Go scheduler; may also affect Go build subprocesses | Next experiment |
| UI GOGC / CLI `-gogc` | Experiment GC target | Next experiment |
| `GOMEMLIMIT` before `serve` | Runner and inheriting Go child processes, separately | Restart the runner |
| `GOFLAGS=-p=1` before `serve` | Go command package parallelism, including experiment builds | Restart the runner |

There is no live RAM-limit slider or API. Changing your terminal environment does
not change an already-running server. Cancel or finish the current run before
changing experiment parameters. On narrow screens P/GOGC controls can be hidden;
use the CLI examples below for explicit values.

Lower GOGC generally trades more GC work for less heap growth. Higher GOGC allows
more growth between collections. P controls CPU parallelism, not goroutine count
or a memory quota. Neither setting is a hard memory limit.

`GOMEMLIMIT` is a soft budget for Go-managed memory in each Go process. It excludes
some memory, may be exceeded, and does not cap the combined runner, compilers,
program, browser, or native allocations. Too small a budget can increase GC work.
See the [Go GC guide](https://go.dev/doc/gc-guide#Memory_limit).

### Build With Low Or Normal Memory

```sh
make LOW_MEMORY=1 build web
# Switch back on a subsequent build:
make LOW_MEMORY=0 build web
```

Do not clear the Go cache to switch modes. Cached packages avoid repeated work.
LOW_MEMORY does not change frontend build memory or the experiment's runtime.
After building, start the binary directly to avoid a frontend rebuild each time.

### Runner Memory Profiles

These are optional starting points for small trusted exercises, not guaranteed
RAM bounds or measured capacity promises. Run only one of these commands at once.

```sh
# Normal: remove a previously exported soft budget for this invocation.
env -u GOMEMLIMIT ./bin/gofunc serve

# Lower-memory experiment compilation and a per-Go-process soft budget.
GOFLAGS="${GOFLAGS:+$GOFLAGS }-p=1" GOMEMLIMIT=256MiB ./bin/gofunc serve

# More headroom if the smaller budget causes GC pressure.
GOMEMLIMIT=512MiB ./bin/gofunc serve
```

For paired mode, append `-allow-origin https://YOUR-PROJECT.vercel.app` to the
chosen command. Stop the old process with Ctrl+C first. Restarting a paired runner
rotates its token, so reconnect the website. `env -u GOMEMLIMIT` does not clear
other exported settings such as GOFLAGS; inspect them if behavior is unexpected.

### Change Between Experiments Without Restarting The Server

In the UI, set P and GOGC, then Run experiment. For a reproducible CLI comparison:

```sh
mkdir -p .gofunc
./bin/gofunc lab worker-pool -mode trace -gomaxprocs 2 -gogc 20 > .gofunc/worker-gc20.json
./bin/gofunc lab worker-pool -mode trace -gomaxprocs 2 -gogc 100 > .gofunc/worker-gc100.json
```

Import both reports and use Compare. The tiny worker-pool example may allocate
too little to show a meaningful GC difference. For performance conclusions use a
representative workload and repeated measurements. Keep P fixed when comparing
GC; keep GOGC fixed when comparing P. A CLI invocation is independent of the server.

## Runbook A: Fully Local

### Start

```sh
bun install --frozen-lockfile
make LOW_MEMORY=1 build web
./bin/gofunc serve -addr 127.0.0.1:7070
```

Leave that terminal open. Open `http://127.0.0.1:7070`. The sidebar should show
Local runtime connected. No Vite development server is needed.

### Verify In A Second Terminal

```sh
curl --fail --silent --show-error http://127.0.0.1:7070/api/health
lsof -nP -iTCP:7070 -sTCP:LISTEN
```

Health should return `{"hosted":false,"ok":true}` (key order is irrelevant).
This checks API availability, not the compiler or trace parser. For execution:

```sh
mkdir -p .gofunc
./bin/gofunc lab worker-pool -mode trace > .gofunc/smoke.json
```

Expect CLI exit status 0. Import `.gofunc/smoke.json` into the UI, then check Timeline
and output. Also run the Scratch experiment in the UI to test the HTTP run path.
The readiness gate is: healthy API, connected UI, successful execution, visible
trace. A partial trace warning is not a successful complete capture.

### Stop And Restart

Use Ctrl+C in the runner terminal. Confirm `lsof` no longer lists its listener.
Cancel active experiments first to avoid incomplete traces. Start the same command
again; no rebuild is needed unless code/assets changed.

For the terminal interface instead of the browser:

```sh
bun run tui
```

The TUI starts its own CLI workloads; it does not require the HTTP server. Do not
run multiple heavy CLI/TUI jobs merely because the HTTP server serializes requests.

## Runbook B: Vercel + Local Runner

### Build And Deploy

```sh
bun install --frozen-lockfile
make LOW_MEMORY=1 build
bunx vercel login
bunx vercel link
make LOW_MEMORY=1 vercel
bunx vercel deploy --prebuilt --prod
```

Select your account and `gofunc` project during linking. Record the production
origin printed by Vercel. `make vercel` creates static Build Output API artifacts;
it does not deploy the runner. Never upload session tokens or `.gofunc` captures.

### Start And Pair

Stop any existing process you own on port 7070, then:

```sh
./bin/gofunc serve -addr 127.0.0.1:7070 -allow-origin https://YOUR-PROJECT.vercel.app
```

Replace the placeholder with the exact production origin, without a trailing
slash or path. In the deployed site's Runner settings → My computer, enter
`http://127.0.0.1:7070`, paste the terminal's session token, and click Connect local
runner. Allow local network access if your browser prompts for your trusted site.
Run Scratch and check that real output and a trace appear.

Pair only a site you control and trust: its JavaScript can issue local execution
requests. The runner stays on loopback. Do not expose it through a tunnel or bind
it to `0.0.0.0`. Browser reload clears the stored connection; stopping/restarting
the runner revokes the old token. Disconnect only clears that page's connection.
Preview deployment origins differ from the production origin and require pairing
with their own exact origin. One runner accepts one configured website origin.

### Authenticated Health Check

An unauthenticated check should return HTTP 401 in paired mode. To test the token
without placing it in shell history or curl's process arguments (bash/zsh):

```sh
printf 'Session token: '
read -r -s GOFUNC_SESSION_TOKEN
printf '\n'
printf 'header = "Authorization: Bearer %s"\n' "$GOFUNC_SESSION_TOKEN" |
  curl --config - --fail --silent --show-error http://127.0.0.1:7070/api/health
unset GOFUNC_SESSION_TOKEN
```

A successful curl check does not prove browser CORS/permission compatibility.
Verify the deployed browser connection separately. Never share terminal logs
containing the runner's startup token.

### Fallback

If the browser blocks local access, stop the paired runner and start the fully
local command from Runbook A. Use the localhost website. Do not disable browser
security settings. Vercel remains usable for challenge browsing and artifact import
when the local runner is off.

## Ports And Process Ownership

| Port | Purpose | Change |
| --- | --- | --- |
| 7070 | gofunc local server; default | `serve -addr 127.0.0.1:7071` |
| 7071 | Example alternate port | Enter the same port in the browser runner URL |
| 443 | Vercel HTTPS website | Managed by Vercel |

Check the listener before starting or stopping anything:

```sh
lsof -nP -iTCP:7070 -sTCP:LISTEN
```

If a forgotten background process owns the port, inspect its PID and command,
then send `kill -TERM PID` only to that verified process. Prefer its terminal's
Ctrl+C. Avoid `killall`, `pkill go`, or killing unrelated services. Never hardcode
an old PID. Linux without lsof can use `ss -ltnp 'sport = :7070'`.

## Observe And Diagnose

On macOS, obtain the runner PID from lsof and inspect it:

```sh
ps -o pid,ppid,rss,%cpu,etime,command -p PID
```

RSS is reported in KiB. This is the runner only, excluding compilers, experiments,
and browser processes. Use Activity Monitor's Memory view for system pressure and
browser consumption. Do not interpret virtual address space as physical RAM.
For a build's timing/resource counters, macOS supports `/usr/bin/time -l make
LOW_MEMORY=1 build`; its maximum RSS is not a simultaneous process-tree sum.
Linux GNU time uses `/usr/bin/time -v` and reports different units.

| Symptom | Check | Recovery |
| --- | --- | --- |
| Address already in use | lsof on chosen port | Stop your old runner or choose another port |
| Connection refused | Listener and startup error | Start runner; verify URL/port |
| Paired health returns 401 | Current session token | Reconnect with token from current process |
| Origin rejected / CORS error | Scheme, hostname, port, preview URL | Restart with the exact HTTPS origin |
| Browser cannot reach runner but curl works | Local network permission / browser policy | Allow trusted-site permission or use local UI |
| HTTP 429 | Another HTTP experiment is active | Finish/cancel it, then retry once |
| Run times out | Output and workload duration | Shorten workload; CLI timeout supports up to 120000 ms |
| High RAM / memory pressure | Which process is growing; number of active jobs | Stop heavy workload; serialize builds; reduce capture size |
| Lower budget makes execution slower | GC activity; live working set | Increase/remove soft budget, restart, compare again |
| UI does not reflect source changes | Built assets and browser cache | `make LOW_MEMORY=1 web`, reload browser |
| Vercel build cannot find Go | Deployment used source build | Use the prebuilt deployment sequence above |
| Report missing after refresh | Reports are page/session state | Export JSON before refresh or restart |

The HTTP runner admits one experiment at a time and bounds run duration. It does
not enforce a hard total-memory cap. Do not use it to execute untrusted code.

## Change, Verify, Roll Back

Before an upgrade, export useful reports and record `git rev-parse HEAD` and the
current Vercel deployment URL. Build and verify locally first. For Vercel, deploy
a preview (`bunx vercel deploy --prebuilt`) before production if desired; pair its
exact origin for the test. Promote only after the readiness checks above pass.

For a local rollback, stop the runner and build a separate worktree of the recorded
good revision, preserving the current checkout and user changes. Reinstall its
locked dependencies, rebuild its binary/assets, and start it on the chosen port.
Reconnect if its token changed. For the website, restore the recorded good Vercel
deployment in the dashboard and verify local pairing again. Do not reset the main
checkout destructively or assume old runner versions support pairing.
