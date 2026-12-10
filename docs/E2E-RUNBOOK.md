# Launch Test Runbook

Run from the repository root. Use trusted sample programs and an isolated browser profile. Record the commit, commands, exit codes, screenshots, and failing steps. A passing build alone does not establish launch readiness.

## Automated Baseline

```sh
mkdir -p /tmp/gofunc-launch-check
git rev-parse HEAD
GOMAXPROCS=2 GOFLAGS=-p=1 make check > /tmp/gofunc-launch-check/check.log 2>&1
make LOW_MEMORY=1 build web > /tmp/gofunc-launch-check/build.log 2>&1
./bin/gofunc serve -addr 127.0.0.1:7177
```

Keep the runner terminal open. Open `http://127.0.0.1:7177/inside` and `/lab/timeline`. Stop this runner with Ctrl+C when finished. Do not stop an unrelated server to free the port.

`make check` runs race tests, integration tests, vet, TUI type checks, TUI/model tests, and the frontend build. It does not test browser layout or scrolling.

## Browser Acceptance Cases

Run the cases at viewport widths of 360, 390, 768, and 1440 CSS pixels. Record the actual result for each case. For failures, save a screenshot and the browser console errors. For execution checks, use trusted fixtures on an isolated runner and inspect the captured trace events.

| Case | Steps | Required result |
| --- | --- | --- |
| Navigation | Open landing, lab, each result tab, and Challenges; reload deep links | Correct view loads; no blank page or uncaught exception |
| Mobile controls | Select each variant and change P/GOGC at every viewport | Labels and Run button remain visible and operable without overlap |
| Long source | Paste 300 lines into the editor; scroll to the final line | Vertical wheel/touch scroll reaches the end without jumping back |
| Long line | Paste a 500-character comment; scroll horizontally | End of line is reachable; page itself does not widen |
| Editor resize | Drag divider and use its arrow keys on desktop | Both panes stay usable; drag is immediate; narrow layouts stack |
| Run trace | Run a trusted sleep/channel example | Output and nonempty trace appear; loading stops; errors are absent |
| Timeline | Filter goroutines and select a visible interval | Inspector matches selected goroutine, state, and time; legend is readable |
| G-M-P | Select an event with processor/thread context | Cards match that event; long thread IDs do not overflow; missing data is explicit |
| Memory and profiles | Collect a profile and inspect returned metrics | Units are readable; unavailable data is not invented; source links work when present |
| Result layout | Inspect every tab after a run | Empty-state descriptions disappear where results exist; headers do not overlap rows |
| Copy | Copy source and setup commands | Clipboard matches source; feedback resets; shell commands have the correct language |
| Search | Open Cmd+K/Ctrl+K, search, navigate with arrows, select, Escape | Focus and selection work; focus returns after dismissal |
| FAQ | Toggle first and last questions rapidly | Exit completes smoothly; content stays within section; text contrast stays readable |
| Reduced motion | Enable reduced motion and repeat interactions | Content remains usable without unnecessary motion |
| Reload | Reload after editing/running | Persistence behavior is consistent; stale results are not shown as a new run |

For scrolling evidence, record the editor scroller's `clientWidth`, `scrollWidth`, `clientHeight`, `scrollHeight`, and before/after `scrollLeft`/`scrollTop`. Confirm document width stays within the viewport. Screenshots alone cannot prove scrolling works.

## Runner, CLI, And Import

1. Run `./bin/gofunc labs`, then `./bin/gofunc lab worker-pool -mode trace > /tmp/gofunc-launch-check/worker-pool.json`. Require a successful report with trace events, not only exit status zero.
2. Run an intentional compile error, a bounded timeout example, and an invalid mode. Require useful errors, no hung process, and a successful normal run afterward.
3. Import the saved report into a fresh browser tab. Compare duration, goroutine count, and selected event details with the original report.
4. Import a valid raw trace and pprof capture. Require actual parser results. Import malformed/truncated files and require a recoverable error, without replacing a good result with misleading data.
5. Test the local UI without a session token. Separately test the hosted HTTPS UI with its exact allowed origin and a newly generated token. Reject a wrong origin and token. Stop the paired runner and verify the UI reports disconnection. Restart and confirm the previous token no longer works.
6. Repeat setup from a clean checkout with documented dependencies, including the WASM build. A warm developer checkout is not a clean-install test.

Do not compare aggregate waiting time directly with wall-clock duration: overlapping goroutine waits can sum to more than the trace duration. Do not infer channel message payloads or a complete processor/thread history from absent trace events.

## Release Gate

Block launch for inaccessible editor content, overlapping controls, unhandled run/import failures, incorrect event selection, unauthorized runner requests, or broken clean setup. Track cosmetic issues separately. Every result must be Pass, Fail, or Not Run with evidence. Never infer a pass from source inspection.
