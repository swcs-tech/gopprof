// Build-time page copy for crawlers and llms-full.txt. The app does not import this file.

import { mcpFaq, mcpLede, mcpLimits, mcpTools } from './mcp-content';

export type PageCopy = {
  body: string[];
  faq: [string, string][];
  image?: [string, string];
  related: string[];
};

const importFacts =
  'Traces (.trace, .out), pprof profiles (.pprof, .prof) and gofunc JSON reports open in the browser lab. A WebAssembly build of the Go parser reads them on your device, so the file is not uploaded. The limit is 64 MiB per file.';
const runnerFacts =
  'Compiling and running Go code needs a runner: the gofunc CLI on your machine, paired with the website through gofunc serve, or an invited hosted runner.';

export const pageCopy: Record<string, PageCopy> = {
  '/': {
    body: [
      'gofunc.xyz is a free, open source Go runtime lab. It shows what a Go program did while it ran: a goroutine timeline from an execution trace, the G-M-P scheduler as processor rows, heap growth and garbage collection, and pprof flame graphs.',
      importFacts,
      'To capture new runs, install the gofunc CLI. It records traces and profiles for built-in labs, your own Go project, or a running service through net/http/pprof, and it includes a terminal UI and an MCP server for AI assistants.',
      'To learn Go concurrency, work through 46 predict-first labs, from goroutines and channels to worker pools, deadlocks and goroutine leaks. Each lab asks a question, lets you predict the answer, then shows the real trace.',
    ],
    faq: [
      [
        'Is gofunc.xyz free?',
        'Yes. gofunc is free and open source under the MIT license, with no account or signup.',
      ],
      [
        'Does gofunc upload my trace or profile?',
        'No. Imported files are parsed in your browser by Go compiled to WebAssembly. Only code you choose to run is sent, to the runner you select, usually your own machine.',
      ],
      [
        'How is gofunc different from go tool trace?',
        'go tool trace ships with Go and exposes every detail of a trace. gofunc focuses on explaining it: wait reasons written on a goroutine timeline, the scheduler drawn as processor rows, and lessons that pair each concurrency pattern with a real trace.',
      ],
      ['Which files can I open?', importFacts],
    ],
    image: [
      'timeline.png',
      'gofunc goroutine timeline: one row per goroutine with wait reasons such as chan receive, sleep, select and sync written on each bar, under heap and goroutine count rows',
    ],
    related: ['/lab/timeline', '/lab/scheduler', '/lab/profiles', '/lab/learn', '/local'],
  },
  '/inside': {
    body: [
      'The lab has one workspace with several views of the same capture. Timeline shows each goroutine over time. G-M-P shows which goroutine ran on which processor. Memory and GC charts heap in use against the GC target. Profiles shows pprof flame graphs and function tables. Compiler shows escape analysis, inlining, assembly and SSA.',
      'Every view links back to recorded events and stacks, and each one explains what the data can and cannot prove. A trace interval is elapsed time; a flame graph width is sample weight.',
    ],
    faq: [
      [
        'What can I inspect in the gofunc lab?',
        'Goroutine states and wait reasons, scheduler placement, heap and GC, CPU and memory profiles, compiler decisions, test, race, benchmark and coverage output.',
      ],
      ['Do I need to install anything to look around?', `No. ${importFacts}`],
      ['Can I run my own code?', runnerFacts],
    ],
    image: [
      'scheduler.png',
      'gofunc G-M-P view: one row per processor P with goroutines drawn as coloured bars over time',
    ],
    related: [
      '/lab',
      '/lab/timeline',
      '/lab/scheduler',
      '/lab/memory',
      '/lab/profiles',
      '/lab/compiler',
    ],
  },
  '/local': {
    body: [
      'Install the CLI with Homebrew on macOS or Linux using brew install atharvamhaske/tap/gofunc, with Go using go install github.com/atharvamhaske/gofunc/cmd/gofunc@latest, or without either using the install script: curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | sh. Go must be installed to compile workloads.',
      'Run gofunc tui for the terminal lab, gofunc lab worker-pool -mode trace for a capture, gofunc trace -dir /path/to/repo -- go test . for your own project, and gofunc attach localhost:6060 for a service that already serves net/http/pprof. Open any report with gofunc open, compare two with gofunc diff, or import it at gofunc.xyz/lab.',
      'gofunc mcp starts an MCP server on stdio, so Claude Code, Cursor and other assistants can run labs, capture traces and read short summaries of waits, stuck goroutines and profile hotspots.',
    ],
    faq: [
      [
        'How do I install gofunc?',
        'brew install atharvamhaske/tap/gofunc, go install github.com/atharvamhaske/gofunc/cmd/gofunc@latest, or curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | sh.',
      ],
      [
        'How do I trace a Go service that hangs?',
        'Import net/http/pprof in the service and run gofunc attach localhost:6060. It records a 5 second execution trace, a CPU profile, and goroutine and heap snapshots without restarting the service.',
      ],
      [
        'How do I use gofunc from an AI assistant?',
        'Run claude mcp add gofunc -- gofunc mcp for Claude Code. Other MCP clients take the command gofunc with the argument mcp.',
      ],
    ],
    related: ['/lab', '/lab/repository', '/lab/compare', '/lab/tools'],
  },
  '/mcp': {
    body: [
      mcpLede,
      ...mcpTools.map((tool) => `${tool.name}: ${tool.does} Returns ${tool.returns}`),
      ...mcpLimits,
    ],
    faq: mcpFaq,
    related: ['/local', '/lab', '/lab/compare', '/vs/go-tool-trace'],
  },
  '/terms': { body: [], faq: [], related: ['/data-policy'] },
  '/data-policy': {
    body: [
      'Imported captures are processed in your browser. When you run an experiment, the request goes to the runner you selected. A paired local runner token and recent captures stay in session storage for that tab and are cleared when the tab closes.',
    ],
    faq: [],
    related: ['/terms'],
  },
  '/lab': {
    body: [
      'The browser lab is a Go execution trace viewer and pprof viewer that needs no install. Choose Import a capture to open a trace from runtime/trace or go test -trace, a CPU or heap profile, or a gofunc report.',
      importFacts,
      runnerFacts,
    ],
    faq: [
      [
        'How do I open a Go trace in the browser?',
        'Record one with runtime/trace or go test -trace=trace.out, then choose Import a capture in the lab and select the file.',
      ],
      [
        'Is the browser lab a replacement for go tool trace?',
        'It covers the common questions, such as which goroutine waited, why, and on which processor it ran. go tool trace remains the complete reference viewer for every event type.',
      ],
      [
        'Which Go profiles does it read?',
        'Any pprof profile, including CPU, heap, allocs, goroutine, block and mutex profiles, with every sample type the file contains.',
      ],
    ],
    image: [
      'timeline.png',
      'Go execution trace opened in the gofunc browser lab, showing the goroutine timeline',
    ],
    related: ['/lab/timeline', '/lab/scheduler', '/lab/memory', '/lab/profiles', '/lab/learn'],
  },
  '/lab/timeline': {
    body: [
      'The goroutine timeline draws one row per goroutine on a shared time axis. Bar colour shows the state: running, runnable, in a syscall, or waiting, and waiting bars are coloured and labelled by reason, such as chan receive, select, sleep or sync. Heap in use, the GC target and the live goroutine count run along the top on the same scale.',
      'Goroutines are named after the function they started in. Select a bar to see its duration, wait reason and recorded stack, step between intervals, zoom up to 8x, or replay the capture.',
    ],
    faq: [
      [
        'How do I find which goroutine is blocked?',
        'Look for long waiting bars and read the reason written on them. A goroutine still waiting when the capture ends, for example on chan receive, is a candidate for a leak or deadlock.',
      ],
      [
        'Why are some goroutines hidden?',
        'Runtime goroutines such as the GC workers are hidden by default. Tick Include runtime rows to show them.',
      ],
      [
        'What does a bar length mean?',
        'Elapsed wall-clock time within the capture. Instrumentation adds overhead, so compare runs captured the same way.',
      ],
    ],
    image: [
      'timeline.png',
      'Goroutine timeline with colour-coded wait reasons and heap and goroutine count rows',
    ],
    related: [
      '/lab/scheduler',
      '/lab/compare',
      '/labs/goroutine-leak',
      '/labs/deadlock',
      '/labs/worker-pool',
    ],
  },
  '/lab/scheduler': {
    body: [
      'Go runs goroutines (G) on operating system threads (M), and a thread needs a processor (P) to run Go code. GOMAXPROCS sets the number of processors. This view draws one row per processor, with a coloured bar for each goroutine that ran there, so you can see work spread out, pile up, or move between processors.',
      'Hover a bar for the thread ID and run time. The table below lists running and waiting time per goroutine with every processor and thread it was observed on. IDs describe this capture, not permanent assignments.',
    ],
    faq: [
      [
        'What is the G-M-P model in Go?',
        'G is a goroutine, M is an operating system thread, and P is a processor: the scheduler resource a thread must hold to run Go code. Runnable goroutines wait in per-P run queues, and idle processors steal work from busy ones.',
      ],
      [
        'Why did my program not get faster with more goroutines?',
        'Only GOMAXPROCS goroutines run at once. If the processor rows show gaps while goroutines wait, the limit is a lock, a channel or I/O, not CPU.',
      ],
      [
        'How do I see work stealing?',
        'Run the Scheduler Distribution lab with GOMAXPROCS above 1 and watch goroutines start on different processor rows.',
      ],
    ],
    image: [
      'scheduler.png',
      'Go scheduler visualized: processor rows P4 to P9 with goroutines G1 to G45 drawn as bars over time',
    ],
    related: [
      '/labs/work-stealing',
      '/lab/timeline',
      '/labs/worker-pool',
      '/labs/bounded-concurrency',
    ],
  },
  '/lab/memory': {
    body: [
      'Memory and GC plots heap in use against the GC target from runtime metrics recorded in the trace. The target is the heap size at which the next collection starts; with the default GOGC=100 it is about twice the live heap after the last collection.',
      'Change GOGC or GOMAXPROCS before a run to compare collection behaviour, or collect heap and allocs profiles to find what allocates.',
    ],
    faq: [
      [
        'How do I find what is allocating in Go?',
        'Collect a heap or allocs profile and open it in Profiles. The flame graph and function table rank allocation sites by bytes or object count.',
      ],
      [
        'What does GOGC change?',
        'GOGC sets how much the heap may grow over the live heap before the next collection. Higher values collect less often and use more memory.',
      ],
      [
        'Why does the heap line step up and down?',
        'Heap in use grows as the program allocates and drops when a collection frees unreachable objects.',
      ],
    ],
    related: ['/lab/profiles', '/labs/pool', '/lab/compiler'],
  },
  '/lab/profiles': {
    body: [
      'Profiles is a pprof flame graph viewer for Go. Choose a profile and sample type, then read the flame graph: width is sample weight, colour is the Go package, and each frame shows its share of the total. Double-click a frame to zoom into it; select one to see what called it and what it calls.',
      'The filter highlights matching frames and reports the share of samples that pass through them. The table below ranks functions by flat and cumulative weight.',
    ],
    faq: [
      [
        'How do I view a pprof flame graph without go tool pprof?',
        'Import the .pprof file in the lab and open Profiles. It is parsed in your browser and not uploaded.',
      ],
      [
        'What is the difference between flat and cumulative?',
        'Flat counts samples in the function itself. Cumulative also counts the functions it calls, so cumulative rows overlap and do not add up to the total.',
      ],
      [
        'Can I compare two profiles?',
        'Not yet in the browser. gofunc diff compares two trace reports by elapsed time and wait reasons.',
      ],
    ],
    image: [
      'profiles.png',
      'pprof flame graph in gofunc coloured by Go package, with runtime and time frames',
    ],
    related: ['/lab/memory', '/lab/compare', '/lab/repository'],
  },
  '/lab/compiler': {
    body: [
      'Compiler runs the Go compiler with diagnostics to show escape analysis and inlining decisions, plus assembly and SSA for a selected function. Escape analysis explains why a variable moves to the heap, which adds allocation and GC work.',
      runnerFacts,
    ],
    faq: [
      [
        'How do I see why a variable escapes to the heap in Go?',
        'Run the escape mode. It shows the compiler messages such as moved to heap or escapes to heap next to the source line that caused them.',
      ],
      [
        'Which compiler flags does it use?',
        'go build -gcflags=-m=2 for escape and inlining decisions, -gcflags=-S for assembly, and GOSSAFUNC for the SSA of the function you select.',
      ],
      [
        'Does escape analysis change between Go versions?',
        'Yes. Results depend on the Go toolchain on the runner, so note the version when you compare.',
      ],
    ],
    related: ['/lab/memory', '/lab/profiles', '/lab/tools'],
  },
  '/lab/learn': {
    body: [
      'Learn Go concurrency by predicting first. Each of the 46 labs states a question, lets you write a prediction, then runs real Go and shows the trace that answers it. Labs cover goroutines, WaitGroup, mutexes, channels, select, worker pools, pipelines, cancellation, rate limiting, deadlocks, goroutine leaks and resilience patterns.',
      'Every lab has minimal, realistic and broken variants, so you can compare a correct program with one that leaks, races or deadlocks.',
    ],
    faq: [
      [
        'What is the best way to learn Go concurrency?',
        'Write small programs, predict what they will do, then check a trace. Seeing goroutines block on a channel or wait on a mutex makes the rules concrete.',
      ],
      [
        'Do the labs run real Go?',
        'Yes. They compile and run the lab source with the Go toolchain and capture an execution trace. A runner is needed to execute them.',
      ],
      [
        'Where do I start?',
        'Start with Goroutines, WaitGroup and Unbuffered Channels, then Worker Pool and Cancellation, then the failure modes: deadlock, goroutine leak and data race.',
      ],
    ],
    related: [
      '/labs/goroutines',
      '/labs/unbuffered',
      '/labs/worker-pool',
      '/labs/deadlock',
      '/labs/goroutine-leak',
      '/lab/interview',
    ],
  },
  '/lab/compare': {
    body: [
      'Compare puts two runs side by side: durations, goroutine counts and total waiting time. Change the processor count or the code between runs to test parallelism and check whether a change made the program faster, not just a benchmark.',
      'From the CLI, gofunc diff before.json after.json compares elapsed time and cumulative wait and ranks wait reasons by how much they changed; -markdown formats it for a pull request.',
    ],
    faq: [
      [
        'How do I check if my Go code got faster?',
        'Capture a trace before and after the change with the same workload and settings, then compare durations and waiting time, or run gofunc diff for wait reasons.',
      ],
      [
        'What is cumulative wait?',
        'The sum of waiting intervals across all goroutines. Waits overlap, so it can exceed elapsed time.',
      ],
      [
        'Can I try it without my own traces?',
        'Yes. gofunc demo worker-pool compares one worker with four on the same eight jobs.',
      ],
    ],
    related: ['/lab/timeline', '/labs/worker-pool', '/local'],
  },
  '/lab/interview': {
    body: [
      'Interview turns each lab into a Go interview question about goroutines, channels, the scheduler or garbage collection. Answer first, then run the program and use the trace to check and explain your answer with evidence.',
      'Typical questions: does main wait for goroutines, what happens when you send on a closed channel, why does an unbuffered send block, and how do you stop a goroutine leak.',
    ],
    faq: [
      [
        'What Go concurrency questions come up in interviews?',
        'Goroutine lifetimes, channel blocking and closing, select, WaitGroup and mutex use, context cancellation, worker pools, data races, deadlocks and goroutine leaks.',
      ],
      [
        'How should I prepare for a Go backend interview?',
        'Practise explaining behaviour with evidence: predict, run, and point to the trace or race report. Then cover GC basics such as GOGC and escape analysis.',
      ],
      [
        'Does main wait for goroutines automatically?',
        'No. Returning from main ends the process, so join work you started with a WaitGroup, a channel or errgroup.',
      ],
    ],
    related: ['/lab/learn', '/labs/goroutines', '/labs/closing', '/labs/race', '/lab/challenges'],
  },
  '/lab/repository': {
    body: [
      'Repository runs Go tools against a local checkout: execution traces of a command or tests, benchmarks, CPU and memory profiles, coverage, the race detector and vet. Each run produces a report you can open in the other views.',
      runnerFacts,
    ],
    faq: [
      [
        'How do I trace my Go tests?',
        'gofunc trace -dir /path/to/repo -- go test . captures an execution trace of the test run.',
      ],
      [
        'Does it change my repository?',
        'Runs happen in a disposable copy; only declared artifacts such as traces and profiles are exported.',
      ],
      [
        'Can it run benchmarks?',
        'Yes. gofunc bench runs existing benchmarks with three 100 ms samples, which is exploratory, not a significance test.',
      ],
    ],
    related: ['/lab/tools', '/lab/profiles', '/local'],
  },
  '/lab/distributed': {
    body: [
      'Distributed places captures from several Go processes on one timeline, so you can follow a request through services that record runtime/trace annotations. Import one capture per process.',
      'Matching relies on annotations your code records, such as trace.Log with a request ID. gofunc does not infer cross-process causality.',
    ],
    faq: [
      [
        'How do I trace a request across Go services?',
        'Record a request ID with runtime/trace in each service, capture each process, then import all captures into Distributed.',
      ],
      [
        'Does it need OpenTelemetry?',
        'No. It reads Go execution traces and their user annotations.',
      ],
      [
        'What are its limits?',
        'Process clocks are not synchronised, so compare order within a process and use annotations to line up requests.',
      ],
    ],
    related: ['/lab/timeline', '/labs/saga', '/lab/challenges'],
  },
  '/lab/challenges': {
    body: [
      'Challenges collects practice exercises you solve locally and then inspect in gofunc: the Fly.io Gossip Glomers distributed systems challenges, from Echo to Kafka-style logs and transactions, and Go Katas on context cancellation, worker pools, allocation and HTTP clients.',
      'Each challenge links to its original statement. Work on it in your editor, run its tests through Repository with a trace, and inspect the result.',
    ],
    faq: [
      [
        'What are the Gossip Glomers challenges?',
        'A series of distributed systems exercises by Fly.io and Kyle Kingsbury, run against the Maelstrom test harness: echo, unique IDs, broadcast, counters, a Kafka-style log and transactions.',
      ],
      [
        'Where can I practise Go worker pools and context cancellation?',
        'The Go Katas track includes a worker pool with backpressure, a rate-limited fan-out client, a leak-free scheduler and graceful shutdown.',
      ],
      [
        'Are the challenges free?',
        'Yes. Both tracks are free and hosted by their authors; gofunc links to them.',
      ],
    ],
    related: [
      '/challenges/gossip-glomers-echo',
      '/challenges/go-kata-worker-pool-with-backpressure-and-errors-join',
      '/lab/interview',
      '/lab/learn',
    ],
  },
  '/lab/tools': {
    body: [
      'Tools lists the Go tools available on the runner and runs them with explicit arguments: trace, pprof, vet, objdump, the race detector, checkptr, PGO builds, toolexec audits, fuzzing and the sanitizers. Missing tools fail with an explicit message.',
      runnerFacts,
    ],
    faq: [
      [
        'Which go tool commands can I run?',
        "Any tool in the runner's Go distribution, for example go tool pprof -top cpu.pprof or go tool objdump.",
      ],
      [
        'Can it run the race detector?',
        'Yes. The race mode builds with -race and reports detected data races with both stacks.',
      ],
      [
        'Is fuzzing supported?',
        'gofunc fuzz -function FuzzName runs one existing fuzz target for two seconds.',
      ],
    ],
    related: ['/lab/repository', '/lab/compiler', '/labs/race'],
  },
};

export const comparison = [
  'gofunc and go tool trace: go tool trace ships with Go and is the complete reference viewer for every event in a trace. gofunc reads the same traces and focuses on explanation: wait reasons written on a goroutine timeline, processor rows for the scheduler, and predict-first lessons.',
  'gofunc and gotraceui: gotraceui is a fast native desktop trace viewer with per-goroutine timelines, histograms and detailed panels, and it is the better choice for very large traces. gofunc runs in the browser without an install, also reads pprof profiles, and teaches concurrency with labs.',
  'Limits: lab and project captures need the program to finish so the runtime can flush the trace; use gofunc attach for long-running services. Traces are limited to 64 MiB and 200,000 events. Channel values and cross-goroutine causality are not recorded by ordinary traces, so gofunc does not draw them.',
];
