import type { Report } from './model';

export const toolHelp: Record<string, string> = {
  trace: 'Capture goroutine scheduling, blocking, tasks, and regions with runtime/trace.',
  profile:
    'Collect CPU, heap, allocation, goroutine, block, mutex, and thread-creation pprof profiles. Open Profiles to inspect samples.',
  pprof:
    'Alias for profile collection. To run the native pprof command against existing files, choose tool with a repository directory.',
  metrics:
    'Snapshot every metric exposed by the installed runtime/metrics API at program completion. Histograms retain bucket bounds and counts.',
  scheduler:
    'Enable schedtrace and scheddetail. Very short programs may finish before a periodic snapshot.',
  gc: 'Enable gctrace. A program that does not trigger GC may produce no GC lines.',
  race: 'Run the race detector on exercised paths. Absence of a report does not prove race freedom.',
  checkptr: 'Instrument unsafe pointer operations with checkptr=2. Checks only executed code.',
  test: 'Run existing package tests, disable cached test results, and emit test JSON.',
  bench:
    'Run existing benchmarks three times with 100ms measurement intervals and allocation statistics. This does not synthesize benchmarks.',
  coverage:
    'Run tests with atomic coverage and export coverage.out. Use go tool cover against the exported file for native reports.',
  fuzz: 'Run one existing fuzz target for two seconds with two workers. Select the package and target below. Failing corpus files are not exported yet.',
  vet: 'Run the installed go vet analyzers on the selected package.',
  packages: 'Inspect package and dependency metadata through go list -deps -json.',
  build: 'Build the selected package with -x to show the toolchain commands.',
  toolexec:
    'Build using a forwarding audit wrapper. Export tool arguments, package identity, exit status, and elapsed time as JSONL. Cached work may skip compilation.',
  escape: 'Compiler escape and inlining decisions from -gcflags=-m=2.',
  asm: 'Compiler assembly from -gcflags=-S. Native objdump can inspect an existing binary through tool mode.',
  ssa: 'Generate compiler SSA HTML for the selected function. Download ssa.html from artifacts.',
  pgo: 'Build with -pgo=auto. Uses default.pgo in the main package if present; otherwise this is an ordinary build.',
  asan: 'Address sanitizer. Requires a supported platform, cgo, and C compiler; the toolchain reports unsupported configurations.',
  msan: 'Memory sanitizer. Requires a supported platform and compatible Clang environment.',
  tools:
    'List tools present in the execution server’s Go installation. This machine may lack optional commands such as native pprof or trace.',
  tool: 'Run an explicitly supplied go tool command in a disposable repository copy, such as ["go","tool","pprof","-top","cpu.pprof"]. Only installed tools are available.',
  run: 'Run the source or explicit local repository command without automatic instrumentation.',
};
export const hostedModes = new Set([
  'trace',
  'profile',
  'pprof',
  'metrics',
  'scheduler',
  'gc',
  'race',
  'checkptr',
  'vet',
  'build',
  'tools',
  'escape',
  'asm',
  'ssa',
  'run',
]);

function artifactText(report: Report | undefined, name: string): string {
  const encoded = report?.artifacts?.[name];
  if (!encoded) return '';
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  } catch {
    return 'Unable to decode artifact';
  }
}
export function ToolEvidence({ report }: { report?: Report }) {
  const metrics = artifactText(report, 'metrics.json');
  const invocations = artifactText(report, '.gofunc-tools/toolexec.jsonl');
  const coverage = artifactText(report, 'coverage.out');
  let rows: Record<string, unknown>[] = [];
  try {
    if (metrics) {
      const value = JSON.parse(metrics);
      if (Array.isArray(value)) rows = value.filter((r) => r && typeof r === 'object');
    }
  } catch {
    /* Raw artifact remains downloadable. */
  }
  return (
    <>
      {rows.length > 0 && (
        <>
          <h3 className="subheading">Runtime metric snapshot · {rows.length} metrics</h3>
          <p className="callout">
            Values describe the instrumented process at collection time. Cumulative values include
            runtime startup and collection overhead. Histogram bounds are strings to preserve
            infinity.
          </p>
          <div className="tool-evidence-scroll">
            {rows.map((r, i) => (
              <details key={i}>
                <summary>
                  <code>{String(r.name)}</code> ·{' '}
                  {r.kind === 'histogram' ? 'histogram' : String(r.value ?? r.kind)}
                </summary>
                <p>{String(r.description)}</p>
                <pre>{JSON.stringify(r, null, 2)}</pre>
              </details>
            ))}
          </div>
        </>
      )}
      {invocations && (
        <>
          <h3 className="subheading">Observed tool invocations</h3>
          <pre className="tool-output">{invocations}</pre>
        </>
      )}
      {coverage && (
        <>
          <h3 className="subheading">Atomic statement coverage</h3>
          <pre className="tool-output">{coverage}</pre>
        </>
      )}
      {report && (
        <>
          <h3 className="subheading">Executed command</h3>
          <pre className="tool-output">{JSON.stringify(report.command)}</pre>
          <h3 className="subheading">Tool output</h3>
          <pre className="tool-output">{report.output || 'No console output.'}</pre>
          {report.error && <p className="notice error">{report.error}</p>}
        </>
      )}
    </>
  );
}
