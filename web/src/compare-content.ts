// Comparison pages, shared by the React page and the build-time prerender.
type Cell = boolean | string;

export type Comparison = {
  id: string;
  rival: string;
  name: string;
  description: string;
  tagline: string;
  url: string;
  lede: string;
  highlights: [string, string][];
  groups: [string, [string, Cell, Cell][]][];
  chooseGofunc: string[];
  chooseRival: string[];
  faq: [string, string][];
};

export const comparisons: Comparison[] = [
  {
    id: 'go-tool-trace',
    rival: 'go tool trace',
    tagline: 'Ships with Go',
    url: 'https://pkg.go.dev/cmd/trace',
    name: 'gofunc vs go tool trace',
    description:
      'Compare gofunc and go tool trace for Go execution traces: install, where each runs, goroutine and scheduler views, pprof, labs, and limits.',
    lede: 'go tool trace ships with Go and shows every event in a trace. gofunc opens the same trace files in the browser and explains them: wait reasons on a goroutine timeline, processor rows for the scheduler, pprof flame graphs and predict-first labs.',
    highlights: [
      [
        'Same trace files',
        'Both read traces from runtime/trace, go test -trace and net/http/pprof, so one file opens in either tool.',
      ],
      [
        'Reference or explanation',
        'go tool trace is the complete reference viewer. gofunc colors each wait by its reason and links it to the stack behind it.',
      ],
      [
        'Profiles in one place',
        'gofunc opens CPU and heap pprof profiles as flame graphs next to the trace. With go tool trace you export profiles and open them in go tool pprof.',
      ],
    ],
    groups: [
      [
        'Getting started',
        [
          ['Install', 'None in the browser, go install for the CLI', 'Ships with Go'],
          [
            'Where it runs',
            'Any modern browser, parsed on your device with WebAssembly',
            'Local web server, trace view tested on Chrome',
          ],
          ['License', 'MIT', 'BSD-3-Clause, part of Go'],
        ],
      ],
      [
        'Trace views',
        [
          ['Goroutine timeline', true, true],
          ['Processor rows for the scheduler', true, true],
          ['Heap and GC charts', true, true],
          ['Blocking breakdown', 'Wait reason totals', 'net, sync, syscall and sched profiles'],
          ['User tasks and regions', false, true],
          ['Trace size', 'Up to 64 MiB and 200,000 events', 'Splits large traces into time ranges'],
        ],
      ],
      [
        'Beyond the trace',
        [
          ['CPU and heap pprof flame graphs', true, 'Through go tool pprof'],
          ['Compare two traces', true, false],
          ['Guided concurrency labs', '46 predict-first labs', false],
          ['AI assistant access (MCP)', true, false],
        ],
      ],
    ],
    chooseGofunc: [
      'You want to see why a goroutine waited, not only that it did.',
      'The machine reading the trace has no Go toolchain.',
      'You want the trace and pprof profiles side by side.',
      'You are comparing a run before and after a change.',
      'You are learning Go concurrency and want guided labs.',
    ],
    chooseRival: [
      'You need every event, including user tasks and regions.',
      'Your trace is larger than 64 MiB.',
      'You want scheduler latency or syscall blocking profiles.',
      'You want nothing beyond the Go toolchain.',
    ],
    faq: [
      [
        'Is gofunc a replacement for go tool trace?',
        'No. go tool trace remains the complete reference viewer. gofunc reads the same files and focuses on explaining waits, the scheduler and profiles. Many people use both.',
      ],
      [
        'Does gofunc upload my trace?',
        'No. A WebAssembly build of the Go trace parser reads the file in your browser.',
      ],
      [
        'Can I trace a running service?',
        'Yes. If the program imports net/http/pprof, gofunc attach fetches a trace and CPU, goroutine and heap profiles from it, then opens the report.',
      ],
    ],
  },
  {
    id: 'gotraceui',
    rival: 'Gotraceui',
    tagline: 'Native desktop app',
    url: 'https://gotraceui.dev',
    name: 'gofunc vs Gotraceui',
    description:
      'Compare gofunc and Gotraceui for Go execution traces: browser or desktop, install, trace size, pprof support, labs, and when to pick each.',
    lede: 'Gotraceui is a fast native viewer for Go execution traces, built for traces with millions of events. gofunc runs in the browser without an install, adds pprof flame graphs and compiler output, and teaches concurrency with labs.',
    highlights: [
      [
        'Browser or desktop',
        'Gotraceui is a native app for Linux, macOS and Windows. gofunc opens in a browser tab, and its CLI adds a terminal UI.',
      ],
      [
        'Scale',
        'Gotraceui is designed for traces with millions of events. gofunc keeps the lab responsive by capping traces at 64 MiB and 200,000 events.',
      ],
      [
        'Beyond the trace',
        'gofunc also reads pprof profiles, shows escape analysis, compares runs and gives AI assistants access through MCP.',
      ],
    ],
    groups: [
      [
        'Getting started',
        [
          [
            'Install',
            'None in the browser, go install for the CLI',
            'go install, plus Gio build dependencies on Linux or Xcode on macOS',
          ],
          ['Platforms', 'Any modern browser', 'Linux, macOS and Windows'],
          ['License', 'MIT', 'MIT'],
        ],
      ],
      [
        'Trace views',
        [
          ['Goroutine timeline', true, true],
          ['Processor rows for the scheduler', true, true],
          ['Trace size', 'Up to 64 MiB and 200,000 events', 'Millions of events'],
        ],
      ],
      [
        'Beyond the trace',
        [
          ['pprof profile files', true, false],
          ['Escape analysis and inlining', true, false],
          ['Guided concurrency labs', '46 predict-first labs', false],
          ['AI assistant access (MCP)', true, false],
        ],
      ],
    ],
    chooseGofunc: [
      'You want to open a trace without installing anything.',
      'You want pprof profiles and compiler output next to the trace.',
      'You are learning Go concurrency and want guided labs.',
      'You want an AI assistant to read your captures.',
    ],
    chooseRival: [
      'Your traces are large, with millions of events.',
      'You prefer a native desktop app.',
      'You spend long sessions searching and filtering one trace.',
    ],
    faq: [
      [
        'Can I open the same trace in both?',
        'Yes. Both read Go execution traces written by runtime/trace, go test -trace or net/http/pprof.',
      ],
      [
        'Does gofunc upload my trace?',
        'No. A WebAssembly build of the Go trace parser reads the file in your browser.',
      ],
      [
        'Which one should I learn with?',
        'gofunc pairs each trace with a question and an explanation in its labs. Gotraceui comes with a detailed manual on how the Go runtime appears in traces.',
      ],
    ],
  },
];
