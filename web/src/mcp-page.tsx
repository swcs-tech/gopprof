import { ArrowUpRight, Check, X } from 'lucide-react';
import { Link } from 'react-router';
import { LandingHeader } from './landing';
import {
  mcpFaq,
  mcpHighlights,
  mcpLede,
  mcpLimits,
  mcpPrompts,
  mcpSampleSummary,
  mcpTools,
  mcpWontWork,
} from './mcp-content';
import { LandingFooter } from './ui/landing-footer';
import { McpExample, McpSetup, tools } from './ui/landing-mcp';
import { PixelSprite } from './ui/pixel-sprite';

const tints = [
  'border-blue-100 bg-sky-50 dark:border-blue-400/20 dark:bg-blue-500/10',
  'border-violet-100 bg-violet-50 dark:border-violet-400/20 dark:bg-violet-500/10',
  'border-amber-100 bg-amber-50 dark:border-amber-400/20 dark:bg-amber-500/10',
];
const section = 'landing-section dark:border-border';
const lead = 'mb-0! max-w-2xl text-muted-foreground!';
const sprite = Object.fromEntries(tools.map((tool) => [tool.name, tool]));

export function McpPage() {
  return (
    <div className="landing-page dark:bg-background!">
      <div className="landing-frame dark:border-border!">
        <LandingHeader />
        <main className="bg-background text-foreground">
          <section className="px-5 pt-12 pb-10 sm:px-11 sm:pt-20 sm:pb-14">
            <p className="landing-kicker mb-3! dark:text-muted-foreground">MCP server for Go</p>
            <h1 className="m-0 max-w-4xl font-[Geist_Pixel,var(--font-mono)] text-[clamp(36px,6vw,60px)] leading-[1.1] font-normal tracking-[-0.04em] text-balance">
              gofunc <span className="text-blue-600 dark:text-blue-400">mcp</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted-foreground">
              {mcpLede}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a className="landing-button primary no-underline" href="#setup">
                Set it up in two steps
              </a>
              <Link
                className="landing-button no-underline dark:border-border! dark:bg-muted! dark:text-foreground!"
                to="/lab"
              >
                Open the lab <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className={section} aria-labelledby="glance-title">
            <h2 id="glance-title">At a glance</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {mcpHighlights.map(([title, copy], index) => (
                <article
                  key={title}
                  className={`rounded-2xl border p-5 ${tints[index % tints.length]}`}
                >
                  <h3 className="m-0 text-lg font-semibold tracking-tight text-foreground">
                    {title}
                  </h3>
                  <p className="mt-2! mb-0! text-sm! leading-relaxed! text-muted-foreground!">
                    {copy}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section id="setup" className={section} aria-labelledby="setup-title">
            <h2 id="setup-title">Set up in two steps</h2>
            <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
              <McpSetup />
              <McpExample className="self-start lg:sticky lg:top-6" />
            </div>
          </section>

          <section className={section} aria-labelledby="tools-title">
            <h2 id="tools-title">Five tools</h2>
            <p className={lead}>
              Your assistant picks the tool and fills in the arguments. You never call them by name.
            </p>
            <div className="mt-8 grid gap-3">
              {mcpTools.map(({ name, does, args, returns }) => (
                <article
                  key={name}
                  className="grid gap-5 rounded-2xl border border-border p-5 sm:p-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"
                >
                  <div className="min-w-0">
                    <PixelSprite art={sprite[name].art} color={sprite[name].color} size={24} />
                    <h3 className="mt-3 mb-0 font-mono text-[15px] font-medium text-foreground">
                      {name}
                    </h3>
                    <p className="mt-1.5! mb-0! text-[14px]! leading-relaxed! text-muted-foreground!">
                      {does}
                    </p>
                  </div>
                  <div className="grid min-w-0 content-start gap-4">
                    {args.length > 0 ? (
                      <dl className="m-0 grid gap-px overflow-hidden rounded-xl bg-border ring-1 ring-border">
                        {args.map(([arg, meaning]) => (
                          <div
                            key={arg}
                            className="grid gap-1 bg-background px-3.5 py-2.5 sm:grid-cols-[110px_minmax(0,1fr)] sm:gap-3"
                          >
                            <dt className="font-mono text-[13px] text-foreground">{arg}</dt>
                            <dd className="m-0 text-[13px] leading-relaxed text-muted-foreground">
                              {meaning}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="m-0! rounded-xl bg-muted px-3.5 py-2.5 text-[13px]! text-muted-foreground!">
                        No arguments.
                      </p>
                    )}
                    <p className="m-0! text-[13px]! leading-relaxed! text-muted-foreground!">
                      <span className="font-medium text-foreground">Returns </span>
                      {returns}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className={section} aria-labelledby="ask-title">
            <h2 id="ask-title">What to ask</h2>
            <p className={lead}>
              Ask in plain words. Name a lab, a package, a running service or two saved reports.
            </p>
            <div className="mt-8 grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
              <div className="rounded-2xl bg-muted p-5">
                <p className="m-0! flex items-center gap-1.5 text-[13px]! font-medium text-emerald-700! dark:text-emerald-400!">
                  <Check size={15} strokeWidth={2.5} aria-hidden="true" /> Works
                </p>
                <ul className="m-0 mt-4 grid list-none gap-2 p-0">
                  {mcpPrompts.map(([tool, ask]) => (
                    <li
                      key={ask}
                      className="flex items-start gap-3 rounded-xl bg-background px-3.5 py-3 text-[14px] leading-snug text-foreground ring-1 ring-border"
                    >
                      <span className="min-w-0 flex-1">{ask}</span>
                      <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {tool}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-muted p-5">
                <p className="m-0! flex items-center gap-1.5 text-[13px]! font-medium text-red-700! dark:text-red-400!">
                  <X size={15} strokeWidth={2.5} aria-hidden="true" /> Won't work
                </p>
                <ul className="m-0 mt-4 grid list-none gap-3 p-0">
                  {mcpWontWork.map(([ask, why]) => (
                    <li key={ask} className="grid gap-1">
                      <span className="rounded-xl bg-background px-3.5 py-3 text-[14px] leading-snug text-muted-foreground line-through decoration-muted-foreground/40 ring-1 ring-border">
                        {ask}
                      </span>
                      <span className="px-1 text-[13px] leading-snug text-muted-foreground">
                        {why}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className={section} aria-labelledby="summary-title">
            <h2 id="summary-title">What your assistant reads</h2>
            <p className={lead}>
              A short summary instead of the raw trace, so it fits in the conversation. This is the
              real output of run on the broken goroutine-leak lab, with temporary paths shortened.
            </p>
            <pre className="mt-8 mb-0 overflow-x-auto rounded-2xl bg-muted p-5 text-[12.5px] leading-relaxed text-foreground ring-1 ring-border sm:p-6">
              {mcpSampleSummary}
            </pre>
          </section>

          <section className={section} aria-labelledby="limits-title">
            <h2 id="limits-title">Limits and privacy</h2>
            <ul className="m-0 grid max-w-3xl list-none gap-3 p-0">
              {mcpLimits.map((limit) => (
                <li
                  key={limit}
                  className="flex gap-3 text-[15px] leading-relaxed text-muted-foreground"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                  />
                  {limit}
                </li>
              ))}
            </ul>
          </section>

          <section className={section} aria-labelledby="faq-title">
            <h2 id="faq-title">Questions</h2>
            <div className="grid max-w-3xl gap-6">
              {mcpFaq.map(([question, answer]) => (
                <div key={question}>
                  <h3 className="m-0 text-[17px] font-semibold tracking-tight text-foreground">
                    {question}
                  </h3>
                  <p className="mt-1! mb-0! dark:text-muted-foreground!">{answer}</p>
                </div>
              ))}
            </div>
          </section>

          <section
            className={`${section} flex flex-col items-start gap-5 bg-sky-50/60 dark:bg-blue-500/5 sm:flex-row sm:items-center sm:justify-between`}
          >
            <div>
              <h2 className="mb-2!">Give your assistant the runtime.</h2>
              <p className="mb-0! dark:text-muted-foreground!">
                Free and MIT licensed. Runs on your machine.
              </p>
            </div>
            <a className="landing-button primary shrink-0 no-underline" href="#setup">
              Set it up <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </section>
        </main>
        <LandingFooter />
      </div>
    </div>
  );
}
