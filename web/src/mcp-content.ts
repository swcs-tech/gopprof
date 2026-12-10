// The MCP page, shared by the React page and the build-time prerender.

export const mcpLede =
  'gofunc mcp gives Claude Code, Cursor, VS Code, Codex and other MCP clients five Go runtime tools. Your assistant runs a lab, your tests or a live service under the Go execution tracer and answers from what the runtime recorded: which goroutines waited, on what, for how long, and where.';

export const mcpHighlights: [string, string][] = [
  [
    'Answers from the runtime',
    'The assistant reads wait reasons, goroutines still blocked at the end, the longest waits with their source line, and the hottest profile functions. It stops guessing from the source.',
  ],
  [
    'Runs on your machine',
    'The server talks MCP over stdio. Code runs in a temporary copy of your project with your user permissions, and gofunc uploads nothing.',
  ],
  [
    'Reports you can open',
    'Every run saves the full report. Open it in the browser lab or the terminal UI to check each interval yourself, or hand two reports to diff.',
  ],
];

export type McpTool = { name: string; does: string; args: [string, string][]; returns: string };

export const mcpTools: McpTool[] = [
  {
    name: 'list_labs',
    does: 'Lists the 46 built-in Go concurrency labs, each with an ID, a title and one line on what it shows.',
    args: [],
    returns: 'Lab IDs to pass to run.',
  },
  {
    name: 'run',
    does: 'Runs a built-in lab or a local Go project under a gofunc mode and saves the full report.',
    args: [
      ['lab', 'Lab ID from list_labs. Leave empty to run a local project.'],
      ['variant', 'Lab variant: minimal (default), production or broken.'],
      ['dir', 'Absolute path of a local Go module, when lab is empty.'],
      ['entry', 'Package inside dir to run. Default is the module root.'],
      [
        'mode',
        'trace (default), profile, race, bench, test, escape, gc, metrics or another gofunc mode.',
      ],
      ['command', 'Explicit command for a local project, for example go test .'],
      ['timeoutMs', 'Total timeout, 100 to 120000 ms. Default 15000.'],
    ],
    returns:
      'The report path, then wait reasons, goroutines still blocked at the end, the longest waits with their source line, and the top profile functions.',
  },
  {
    name: 'attach',
    does: 'Captures a running Go program that serves net/http/pprof: an execution trace, a CPU profile, and goroutine and heap snapshots. Use it for a service that is slow or stuck right now.',
    args: [
      ['target', 'Address of the program, for example localhost:6060.'],
      ['seconds', 'Capture length, 1 to 60. Default 5.'],
    ],
    returns: 'The report path and the same summary as run.',
  },
  {
    name: 'inspect',
    does: 'Summarizes a saved gofunc report, a runtime/trace file or a pprof profile.',
    args: [
      ['path', 'Path to a .json report, a .trace or .out trace, or a .pprof or .prof profile.'],
    ],
    returns: 'The same summary as run, without running anything.',
  },
  {
    name: 'diff',
    does: 'Compares two saved trace reports from the same workload.',
    args: [
      ['before', 'Path to the earlier trace report.'],
      ['after', 'Path to the later trace report.'],
    ],
    returns: 'A Markdown table of elapsed time, cumulative wait and wait reasons ranked by change.',
  },
];

export const mcpPrompts: [string, string][] = [
  ['run', 'Trace the worker-pool lab. Which goroutines waited longest?'],
  ['run', 'Run the broken goroutine-leak lab and explain why it leaks.'],
  ['run', 'Run go test ./internal/cache in this repo under the tracer. What blocks?'],
  ['run', 'Run go test ./... with the race detector and explain any race it finds.'],
  ['attach', 'Attach to localhost:6060 for 10 seconds. Is anything stuck?'],
  ['inspect', 'Inspect cpu.pprof and list the five hottest functions.'],
  ['diff', 'Diff before.json and after.json. Did my fix cut channel waits?'],
];

export const mcpWontWork: [string, string][] = [
  ['Profile my Node.js service', 'gofunc runs and reads Go programs only.'],
  [
    'Attach to my server',
    'attach reads the /debug/pprof endpoints, so the service must import net/http/pprof.',
  ],
  [
    'Run my server and trace it',
    'run waits for the program to exit so the runtime can flush the trace. Use attach for a server that keeps running.',
  ],
  ['Watch production for an hour', 'attach records 1 to 60 seconds per call.'],
];

// Real output from the run tool on the broken goroutine-leak lab, with temp paths shortened.
export const mcpSampleSummary = `Mode trace, exit code 0, 751 ms

## Trace
Elapsed 50.722561ms, 10 goroutines, 90 events.
Cumulative wait 252.674697ms by reason:
- chan receive: 101.286082ms
- chan send: 50.635201ms
- system goroutine wait: 50.474305ms
- sleep: 50.277376ms
- unspecified: 1.733µs
Still waiting when the capture ended, after at least a tenth of it (possible stuck or leaked goroutines):
- G38 main.run.func1 waiting on chan send for 50.635201ms at main.run.func1 (main.go:23)
Longest single waits:
- G38 main.run.func1 waiting on chan send for 50.635201ms at main.run.func1 (main.go:23)
- G1 main.main waiting on sleep for 50.277376ms at time.Sleep (runtime/time.go:368)
- G1 main.main waiting on chan receive for 1.152µs at main.run (main.go:26)`;

export const mcpLimits: string[] = [
  'run executes code with your user permissions, in a temporary copy of the project. Point it only at code you trust.',
  'run times out after 15 seconds by default and 120 seconds at most. attach records 1 to 60 seconds.',
  'A trace keeps its first 200,000 events. A longer capture is marked incomplete in the summary.',
  'Reports go to your temporary directory. gofunc sends nothing anywhere. What your assistant sends to its model is up to your MCP client.',
];

export const mcpFaq: [string, string][] = [
  [
    'Which editors and assistants work?',
    'Any MCP client that can start a stdio server: Claude Code, Cursor, VS Code, Codex and others. The command is gofunc with the argument mcp.',
  ],
  [
    'How do I add gofunc to Claude Code?',
    'Install the CLI, then run claude mcp add gofunc -- gofunc mcp. Run /mcp inside Claude Code to check that it connected.',
  ],
  [
    'Can the assistant debug a service that is slow right now?',
    'Yes. If the service imports net/http/pprof, attach records a trace, a CPU profile and goroutine and heap snapshots for 1 to 60 seconds, then summarizes them.',
  ],
  [
    'Does the MCP server upload my code or traces?',
    'No. It runs on your computer over stdio and writes reports to a temporary directory. What the assistant sends to its model is up to your MCP client.',
  ],
  [
    'Can I look at the run myself?',
    'Yes. Every run and attach saves a JSON report. Import it in the browser lab, open it with gofunc tui, or compare two with gofunc diff.',
  ],
];
