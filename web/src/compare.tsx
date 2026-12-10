import { Activity, ArrowUpRight, Layers, Rocket } from 'lucide-react';
import { useInView } from 'motion/react';
import { type ReactNode, useRef } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { comparisons } from './compare-content';
import { LandingHeader } from './landing';
import { LandingFooter } from './ui/landing-footer';

const tints = [
  'border-blue-100 dark:border-blue-400/20 bg-sky-50 dark:bg-blue-500/10',
  'border-violet-100 dark:border-violet-400/20 bg-violet-50 dark:bg-violet-500/10',
  'border-amber-100 dark:border-amber-400/20 bg-amber-50 dark:bg-amber-500/10',
];

const groupIcons = [Rocket, Activity, Layers];
const headerLink =
  'mt-3 inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium no-underline motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out active:scale-[0.97]';

// A rounded check drawn once as its row scrolls in, or a short dash for a missing feature.
// A rounded check that draws in with a CSS transition when its group sets --draw to 0.
function Mark({ value, ours, delay = 0 }: { value: boolean; ours?: boolean; delay?: number }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={
        value
          ? ours
            ? 'text-blue-600 dark:text-blue-400'
            : 'text-neutral-800 dark:text-neutral-200'
          : 'text-neutral-300'
      }
    >
      {value ? (
        <path
          d="M4.5 10.5 8.25 14 15.5 6"
          pathLength={1}
          strokeWidth="2.4"
          style={{ transitionDelay: `${delay}ms` }}
          className="[stroke-dasharray:1] [stroke-dashoffset:var(--draw,0)] motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[240ms] motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]"
        />
      ) : (
        <path d="M6 10h8" strokeWidth="2" />
      )}
    </svg>
  );
}

// A table group whose checks draw in once, the first time it scrolls into view.
function RevealGroup({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLTableSectionElement>(null);
  const seen = useInView(ref, { once: true, margin: '-60px' });
  return (
    <tbody ref={ref} className={seen ? '' : '[--draw:1] motion-reduce:[--draw:0]'}>
      {children}
    </tbody>
  );
}

function Value({
  value,
  ours,
  delay,
}: {
  value: boolean | string;
  ours?: boolean;
  delay?: number;
}) {
  if (typeof value === 'string') return <span>{value}</span>;
  return (
    <span className="inline-flex">
      <Mark value={value} ours={ours} delay={delay} />
      <span className="sr-only">{value ? 'Yes' : 'No'}</span>
    </span>
  );
}

export function ComparePage() {
  const { rival = '' } = useParams();
  const comparison = comparisons.find((item) => item.id === rival);
  if (!comparison) return <Navigate to="/vs/go-tool-trace" replace />;
  return (
    <div className="landing-page">
      <div className="landing-frame">
        <LandingHeader />
        <main>
          <section className="px-5 pt-12 pb-10 sm:px-11 sm:pt-20 sm:pb-14">
            <nav aria-label="Comparisons" className="mb-8 flex flex-wrap gap-2">
              {comparisons.map((item) => (
                <Link
                  key={item.id}
                  to={`/vs/${item.id}`}
                  aria-current={item.id === comparison.id ? 'page' : undefined}
                  className="rounded-full border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 text-[13px] text-neutral-600 dark:text-neutral-400 no-underline motion-safe:transition-colors hover:border-neutral-300 dark:hover:border-neutral-700 hover:text-neutral-900 dark:hover:text-neutral-100 aria-[current=page]:border-blue-200 dark:aria-[current=page]:border-blue-400/30 aria-[current=page]:bg-blue-50 dark:aria-[current=page]:bg-blue-500/10 aria-[current=page]:text-blue-700 dark:aria-[current=page]:text-blue-300"
                >
                  vs {item.rival}
                </Link>
              ))}
            </nav>
            <p className="landing-kicker mb-3!">Compare Go trace viewers</p>
            <h1 className="m-0 max-w-4xl font-[Geist_Pixel,var(--font-mono)] text-[clamp(36px,6vw,60px)] leading-[1.1] font-normal tracking-[-0.04em] text-balance">
              gofunc <span className="text-blue-600 dark:text-blue-400">vs</span> {comparison.rival}
            </h1>
            <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-neutral-600 dark:text-neutral-400">
              {comparison.lede}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link className="landing-button primary no-underline" to="/lab">
                Open the trace viewer <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link className="landing-button no-underline" to="/local">
                Install the CLI
              </Link>
            </div>
          </section>

          <section className="landing-section" aria-labelledby="glance-title">
            <h2 id="glance-title">At a glance</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {comparison.highlights.map(([title, copy], index) => (
                <article
                  key={title}
                  className={`rounded-2xl border p-5 ${tints[index % tints.length]}`}
                >
                  <h3 className="m-0 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    {title}
                  </h3>
                  <p className="mt-2! mb-0! text-sm! leading-relaxed! text-slate-600! dark:text-slate-400!">
                    {copy}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section className="landing-section" aria-labelledby="table-title">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <h2 id="table-title" className="mb-0!">
                Feature by feature
              </h2>
              <p
                aria-hidden="true"
                className="m-0! flex gap-4 text-xs! text-neutral-500! dark:text-neutral-400!"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Mark value ours />
                  Included
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mark value={false} />
                  Not included
                </span>
              </p>
            </div>
            <table className="w-full table-fixed border-separate! wrap-break-word border-spacing-0 text-left text-[13px]! text-neutral-700! dark:text-neutral-300! sm:text-sm! [&_td]:border-b-0! [&_th]:border-b-0! [&_th]:tracking-normal!">
              <colgroup>
                <col className="w-[30%] sm:w-[40%]" />
                <col />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <td className="sticky top-0 z-10 bg-white dark:bg-neutral-900 dark:bg-background after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-8 after:bg-linear-to-b after:to-transparent after:from-white dark:after:from-neutral-900 dark:after:from-background" />
                  <th
                    scope="col"
                    className="sticky top-0 z-10 rounded-t-2xl border-x border-t border-blue-100 dark:border-blue-400/20 bg-sky-50 dark:bg-blue-500/10 dark:bg-[#0f1622] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-8 after:bg-linear-to-b after:to-transparent after:from-sky-50 dark:after:from-blue-950 dark:after:from-[#0f1622] px-2.5! pt-5! pb-4! align-top sm:px-5!"
                  >
                    <span className="flex items-center gap-1.5 text-[15px] font-semibold text-neutral-900 dark:text-neutral-100 sm:text-base">
                      <img src="/landing/stovepipe-hat.svg" width="14" height="20" alt="" />
                      gofunc
                    </span>
                    <span className="mt-0.5 block text-xs font-normal text-blue-700 dark:text-blue-300">
                      Browser lab and CLI
                    </span>
                    <Link
                      to="/lab"
                      className={`${headerLink} bg-blue-600 text-white! shadow-[inset_0_1px_0_#ffffff30,0_1px_2px_#17213a30]`}
                    >
                      Open lab <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                  </th>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 bg-white dark:bg-neutral-900 dark:bg-background after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-8 after:bg-linear-to-b after:to-transparent after:from-white dark:after:from-neutral-900 dark:after:from-background px-2.5! pt-5! pb-4! align-top sm:px-5!"
                  >
                    <span className="block text-[15px] font-semibold text-neutral-900 dark:text-neutral-100 sm:text-base">
                      {comparison.rival}
                    </span>
                    <span className="mt-0.5 block text-xs font-normal text-neutral-500 dark:text-neutral-400">
                      {comparison.tagline}
                    </span>
                    <a
                      href={comparison.url}
                      className={`${headerLink} border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-700! dark:text-neutral-300! hover:border-neutral-300 dark:hover:border-neutral-700`}
                    >
                      Docs <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  </th>
                </tr>
              </thead>
              {comparison.groups.map(([group, rows], groupIndex) => {
                const Icon = groupIcons[groupIndex % groupIcons.length];
                return (
                  <RevealGroup key={group}>
                    <tr>
                      <th
                        scope="rowgroup"
                        className="pt-6! pr-0! pb-2! pl-2! text-[11px]! font-medium! tracking-[0.06em]! text-neutral-400! dark:text-neutral-500! uppercase sm:pl-3!"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Icon size={12} aria-hidden="true" />
                          {group}
                        </span>
                      </th>
                      <td className="border-x border-blue-100 dark:border-blue-400/20 bg-sky-50 dark:bg-blue-500/10 p-0!" />
                      <td className="p-0!" />
                    </tr>
                    {rows.map(([feature, ours, theirs], rowIndex) => {
                      const last =
                        groupIndex === comparison.groups.length - 1 && rowIndex === rows.length - 1;
                      return (
                        <tr key={feature} className="group/row">
                          <th
                            scope="row"
                            className="border-t border-neutral-100 dark:border-neutral-800 py-3! pr-3! pl-2! align-top text-[13px]! font-normal! text-neutral-600! dark:text-neutral-400! transition-colors duration-150 group-hover/row:bg-neutral-50 sm:pl-3! sm:text-sm!"
                          >
                            {feature}
                          </th>
                          <td
                            className={`border-x border-t border-x-blue-100 dark:border-x-blue-400/20 border-t-blue-100/70 dark:border-t-blue-400/15 bg-sky-50 dark:bg-blue-500/10 px-2.5! py-3! align-top font-medium text-neutral-900 dark:text-neutral-100 transition-colors duration-150 group-hover/row:bg-sky-100/70 sm:px-5! ${last ? 'rounded-b-2xl border-b! border-b-blue-100 dark:border-b-blue-400/20 pb-5!' : ''}`}
                          >
                            <Value value={ours} ours delay={rowIndex * 30} />
                          </td>
                          <td className="border-t border-neutral-100 dark:border-neutral-800 px-2.5! py-3! align-top text-neutral-700 dark:text-neutral-300 transition-colors duration-150 group-hover/row:bg-neutral-50 sm:px-5!">
                            <Value value={theirs} delay={rowIndex * 30 + 15} />
                          </td>
                        </tr>
                      );
                    })}
                  </RevealGroup>
                );
              })}
            </table>
          </section>

          <section
            className="landing-section grid gap-3 md:grid-cols-2"
            aria-label="When to choose each"
          >
            {[
              { name: 'gofunc', reasons: comparison.chooseGofunc, ours: true },
              { name: comparison.rival, reasons: comparison.chooseRival, ours: false },
            ].map(({ name, reasons, ours }) => (
              <article
                key={name}
                className={`rounded-2xl border p-6 ${ours ? 'border-blue-100 dark:border-blue-400/20 bg-sky-50 dark:bg-blue-500/10' : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'}`}
              >
                <h2 className="text-2xl! tracking-tight!">Choose {name} when</h2>
                <ul className="m-0 grid list-none gap-3 p-0">
                  {reasons.map((reason) => (
                    <li
                      key={reason}
                      className="flex gap-3 text-[15px] leading-relaxed text-neutral-700 dark:text-neutral-300"
                    >
                      <span className="mt-1 shrink-0">
                        <Mark value ours={ours} />
                      </span>
                      {reason}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </section>

          <section className="landing-section" aria-labelledby="faq-title">
            <h2 id="faq-title">Questions</h2>
            <div className="grid max-w-3xl gap-6">
              {comparison.faq.map(([question, answer]) => (
                <div key={question}>
                  <h3 className="m-0 text-[17px] font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                    {question}
                  </h3>
                  <p className="mt-1! mb-0!">{answer}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="landing-section flex flex-col items-start gap-5 bg-sky-50/60 dark:bg-blue-500/5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="mb-2!">Open your trace in the browser.</h2>
              <p className="mb-0!">Free and MIT licensed. Your file stays on your device.</p>
            </div>
            <Link className="landing-button primary shrink-0 no-underline" to="/lab">
              Open the trace viewer <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </section>
        </main>
        <LandingFooter />
      </div>
    </div>
  );
}
