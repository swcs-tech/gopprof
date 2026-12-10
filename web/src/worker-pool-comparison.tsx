import { importJSON, ns, type Report } from './model';

export function readWorkerPoolPair(value: unknown) {
  if (!Array.isArray(value) || value.length !== 2)
    throw new Error('Expected two Worker Pool captures');
  return value.map((input, index) => {
    const report = importJSON(input);
    const jobs =
      report.trace?.events.filter((event) => event.category === 'worker-pool.completed') ?? [];
    if (jobs.length !== 8 || report.trace?.incomplete)
      throw new Error('Expected eight recorded job completions per run');
    return { workers: index === 0 ? 1 : 4, report, jobs, finish: jobs[jobs.length - 1] };
  });
}

export function WorkerPoolComparison({
  runs,
  inspect,
}: {
  runs: ReturnType<typeof readWorkerPoolPair>;
  inspect: (report: Report) => void;
}) {
  const end = Math.max(1, ...runs.map((run) => run.finish.time));
  return (
    <section
      aria-label="Worker Pool comparison"
      className="mb-5 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6"
    >
      <h2 className="mb-4 text-lg font-semibold">Time to finish eight jobs</h2>
      <div className="grid grid-cols-2 gap-3 sm:gap-6">
        {runs.map(({ workers, report, jobs, finish }) => (
          <div key={workers} className="min-w-0 rounded-lg bg-neutral-50 p-3 sm:p-4">
            <h3 className="text-sm font-medium">
              {workers} {workers === 1 ? 'worker' : 'workers'}
            </h3>
            <p className="my-2 text-xl font-semibold tracking-tight tabular-nums sm:text-3xl">
              {ns(finish.time)}
            </p>
            <div
              className="relative my-4 h-2 rounded-full bg-[radial-gradient(circle,#cbd5e1_0.8px,transparent_1px)] bg-[length:8px_8px]"
              role="img"
              aria-label={jobs.map((j) => j.message + ' at ' + ns(j.time)).join(', ')}
            >
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-blue-100 to-blue-300"
                style={{ width: (100 * finish.time) / end + '%' }}
              />
              {jobs.map((j) => (
                <span
                  key={j.id}
                  title={j.message + ' · ' + ns(j.time)}
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white bg-blue-600 shadow-sm"
                  style={{ left: (100 * j.time) / end + '%' }}
                />
              ))}
            </div>
            <button type="button" className="button small" onClick={() => inspect(report)}>
              Inspect trace
            </button>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-neutral-600">
        Each mark is a completed job. Both runs share a time scale from trace start to {ns(end)}.
      </p>
    </section>
  );
}
