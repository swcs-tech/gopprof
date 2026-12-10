export type Frame = { function: string; file: string; line: number };
export type Event = {
  id: number;
  time: number;
  kind: string;
  g: number;
  actor: number;
  p: number;
  m: number;
  from?: string;
  to?: string;
  reason?: string;
  detail: string;
  explanation: string;
  evidence: string;
  stack: Frame[];
  resourceStack?: Frame[];
  category?: string;
  message?: string;
  value?: number;
};
export type Segment = {
  start: number;
  end: number;
  state: string;
  event: number;
  p: number;
  m: number;
  open?: boolean;
};
export type Goroutine = { id: number; parent: number; name: string; segments: Segment[] };
export type Trace = {
  duration: number;
  events: Event[];
  goroutines: Goroutine[];
  warnings: string[];
  incomplete: boolean;
};
export type Profile = {
  types: string[];
  units: string[];
  total: number[];
  functions: { name: string; file: string; flat: number[]; cumulative: number[] }[];
  samples: { stack: string[]; values: number[] }[];
};
export type Report = {
  schema: number;
  mode: string;
  source?: string;
  command: string[];
  output: string;
  exitCode: number;
  durationMs: number;
  error?: string;
  warnings: string[];
  trace?: Trace;
  profiles?: Record<string, Profile>;
  stats?: Record<string, string | number>;
  artifacts?: Record<string, string>;
};
export type Lab = {
  id: string;
  title: string;
  category: string;
  description: string;
  variants: Record<string, string>;
  question: string;
  answer: string;
  diagram: string;
  prerequisites: string[];
  productionNote: string;
  experiments: string[];
  exercise: string;
  references: string[];
};
export const modes = [
  'trace',
  'profile',
  'race',
  'escape',
  'asm',
  'ssa',
  'scheduler',
  'gc',
  'run',
  'metrics',
  'pprof',
  'test',
  'bench',
  'coverage',
  'fuzz',
  'vet',
  'packages',
  'build',
  'toolexec',
  'checkptr',
  'pgo',
  'asan',
  'msan',
  'tools',
  'tool',
] as const;
export const ns = (n: number) =>
  n >= 1e9
    ? `${(n / 1e9).toFixed(2)} s`
    : n >= 1e6
      ? `${(n / 1e6).toFixed(2)} ms`
      : `${(n / 1e3).toFixed(1)} µs`;
export const stateColor = (state: string) =>
  ({
    Running: '#262626',
    Runnable: '#737373',
    Waiting: '#d4d4d4',
    Syscall: '#a3a3a3',
    NotExist: '#ededed',
    Undetermined: '#e5e5e5',
  })[state] ?? '#e5e5e5';
export function waitingTime(trace?: Trace): number {
  return (
    trace?.goroutines.reduce(
      (total, g) =>
        total +
        g.segments
          .filter((s) => s.state === 'Waiting')
          .reduce((sum, s) => sum + s.end - s.start, 0),
      0,
    ) ?? 0
  );
}
export function importJSON(value: unknown): Report {
  if (!value || typeof value !== 'object') throw new Error('Expected a gofunc report');
  const obj = value as Record<string, unknown>;
  const trace = (obj.schema === 1 ? obj.trace : obj.events ? obj : undefined) as Trace | undefined;
  if (trace) {
    if (
      !Array.isArray(trace.events) ||
      !Array.isArray(trace.goroutines) ||
      !Number.isFinite(trace.duration) ||
      trace.duration < 0 ||
      trace.events.length > 200000
    )
      throw new Error('Invalid trace shape or event limit exceeded');
    if (
      trace.events.some(
        (e, i) =>
          !e ||
          e.id !== i ||
          typeof e.kind !== 'string' ||
          typeof e.detail !== 'string' ||
          !Number.isFinite(e.time) ||
          !Array.isArray(e.stack) ||
          e.stack.some(
            (f) =>
              !f ||
              typeof f.file !== 'string' ||
              typeof f.function !== 'string' ||
              !Number.isFinite(f.line),
          ) ||
          (e.resourceStack !== undefined &&
            (!Array.isArray(e.resourceStack) ||
              e.resourceStack.some(
                (f) =>
                  !f ||
                  typeof f.file !== 'string' ||
                  typeof f.function !== 'string' ||
                  !Number.isFinite(f.line),
              ))) ||
          typeof e.explanation !== 'string',
      )
    )
      throw new Error('Invalid trace events');
    if (
      trace.goroutines.some(
        (g) =>
          !g ||
          !Number.isFinite(g.id) ||
          typeof g.name !== 'string' ||
          !Array.isArray(g.segments) ||
          g.segments.some(
            (s) =>
              !s ||
              !Number.isFinite(s.start) ||
              !Number.isFinite(s.end) ||
              s.end < s.start ||
              !trace.events[s.event],
          ),
      )
    )
      throw new Error('Invalid goroutine intervals');
  }
  if (obj.schema === 1) {
    if (
      !Array.isArray(obj.command) ||
      typeof obj.output !== 'string' ||
      !Array.isArray(obj.warnings) ||
      typeof obj.mode !== 'string' ||
      !Number.isFinite(obj.durationMs)
    )
      throw new Error('Invalid report fields');
    const strings = (v: unknown): v is string[] =>
      Array.isArray(v) && v.every((s) => typeof s === 'string');
    const numbers = (v: unknown): v is number[] => Array.isArray(v) && v.every(Number.isFinite);
    if (
      !strings(obj.command) ||
      !strings(obj.warnings) ||
      !Number.isFinite(obj.exitCode) ||
      (obj.source !== undefined && typeof obj.source !== 'string')
    )
      throw new Error('Invalid report metadata');
    if (obj.profiles !== undefined) {
      if (!obj.profiles || typeof obj.profiles !== 'object' || Array.isArray(obj.profiles))
        throw new Error('Invalid profiles');
      for (const p of Object.values(obj.profiles) as Profile[]) {
        if (
          !p ||
          !strings(p.types) ||
          !strings(p.units) ||
          !numbers(p.total) ||
          !Array.isArray(p.functions) ||
          !Array.isArray(p.samples) ||
          p.samples.length > 200000
        )
          throw new Error('Invalid profile shape');
        if (
          p.functions.some(
            (f) =>
              !f ||
              typeof f.name !== 'string' ||
              typeof f.file !== 'string' ||
              !numbers(f.flat) ||
              !numbers(f.cumulative),
          ) ||
          p.samples.some((s) => !s || !strings(s.stack) || !numbers(s.values))
        )
          throw new Error('Invalid profile samples');
      }
    }
    if (
      obj.stats !== undefined &&
      (!obj.stats ||
        typeof obj.stats !== 'object' ||
        Object.values(obj.stats).some((v) => typeof v !== 'string' && !Number.isFinite(v)))
    )
      throw new Error('Invalid statistics');
    if (
      obj.artifacts !== undefined &&
      (!obj.artifacts ||
        typeof obj.artifacts !== 'object' ||
        Object.values(obj.artifacts).some((v) => typeof v !== 'string'))
    )
      throw new Error('Invalid artifacts');
    return obj as Report;
  }
  if (!trace) throw new Error('Import a version 1 gofunc report or a normalized trace');
  return {
    schema: 1,
    mode: 'trace',
    command: [],
    output: 'Imported locally. No artifact was uploaded.',
    exitCode: 0,
    durationMs: trace.duration / 1e6,
    warnings: [],
    trace,
  };
}
export function saveFile(name: string, data: BlobPart, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
