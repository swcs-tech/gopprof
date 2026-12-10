import { Activity, ArrowUpRight, Layers, SlidersHorizontal, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { cn } from './lib/utils';
import { CodeBlock } from './ui/code-block';
import { GopherDither } from './ui/gopher-dither';
import {
  HeroDitheringActions,
  HeroDitheringContainer,
  HeroDitheringContent,
  HeroDitheringDescription,
  HeroDitheringHeading,
  HeroDitheringRoot,
  HeroDitheringVisual,
} from './ui/hero-dithering';
import { LandingFAQ } from './ui/landing-faq';
import { LandingFooter } from './ui/landing-footer';
import { LandingLearn } from './ui/landing-learn';
import { LandingMCP } from './ui/landing-mcp';
import { ThemeToggle } from './ui/theme-toggle';
import './landing.css';

const repository = 'https://github.com/atharvamhaske/gofunc';

// The last known star count, kept so a GitHub rate limit never hides it.
const starsKey = 'gofunc-stars';
const starsMaxAge = 60 * 60 * 1000;
function cachedStars(): { count: number; at: number } | undefined {
  try {
    const cached = JSON.parse(localStorage.getItem(starsKey) ?? 'null');
    return Number.isSafeInteger(cached?.count) ? cached : undefined;
  } catch {
    return undefined;
  }
}

// Shared by every header button so heights, radii and type stay in step.
const navButton =
  'inline-flex h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-medium whitespace-nowrap no-underline outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 motion-safe:transition-[background-color,border-color,scale] motion-safe:duration-150 motion-safe:active:scale-[0.97] max-[540px]:h-[32px] max-[540px]:gap-1 max-[540px]:rounded-lg max-[540px]:px-2.5 max-[540px]:text-[12px]';
const navSecondary =
  'border-neutral-200 bg-white text-neutral-900 shadow-[0_1px_2px_#0000000d] hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800';
const navPrimary =
  'border-blue-700 bg-blue-600 text-white! shadow-[inset_0_1px_0_#ffffff33,0_1px_2px_#17213a30] hover:bg-blue-700 dark:border-blue-400/40 dark:bg-blue-500 dark:hover:bg-blue-600';

/*
 * GitHub star button from the Rare UI navbar, https://rareui.com
 * Copyright (c) 2026 Swami Malode. MIT + Commons Clause + Attribution.
 */
function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.75 2.69 1.25 3.35.95.1-.74.4-1.25.72-1.53-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.04 11.04 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .3.2.66.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function StarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 800" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M305.105 180.279C347.327 104.538 368.437 66.6667 400 66.6667C431.563 66.6667 452.673 104.537 494.893 180.279L505.817 199.874C517.817 221.398 523.813 232.16 533.17 239.26C542.523 246.361 554.17 248.997 577.47 254.268L598.683 259.068C680.67 277.619 721.667 286.894 731.42 318.258C741.173 349.62 713.227 382.303 657.33 447.663L642.87 464.573C626.987 483.147 619.043 492.433 615.47 503.923C611.9 515.413 613.1 527.803 615.5 552.587L617.687 575.147C626.137 662.353 630.363 705.957 604.83 725.34C579.293 744.723 540.91 727.05 464.143 691.707L444.283 682.56C422.47 672.517 411.563 667.493 400 667.493C388.437 667.493 377.53 672.517 355.717 682.56L335.857 691.707C259.089 727.05 220.706 744.723 195.172 725.34C169.637 705.957 173.863 662.353 182.313 575.147L184.499 552.587C186.901 527.803 188.102 515.413 184.529 503.923C180.956 492.433 173.014 483.147 157.131 464.573L142.67 447.663C86.7749 382.303 58.8272 349.62 68.5806 318.258C78.3339 286.894 119.329 277.619 201.318 259.068L222.53 254.268C245.828 248.997 257.478 246.361 266.831 239.26C276.185 232.16 282.184 221.398 294.182 199.874L305.105 180.279Z" />
    </svg>
  );
}

function SparkleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5L12 0z" />
    </svg>
  );
}

const morphSpring = { type: 'spring', stiffness: 250, damping: 24 } as const;
const popSpring = { type: 'spring', stiffness: 320, damping: 15 } as const;
const fade = { duration: 0.3, ease: 'easeOut' } as const;
const morphTransition = { scale: morphSpring, rotate: morphSpring, opacity: fade, filter: fade };
const popTransition = { scale: popSpring, rotate: popSpring, opacity: fade, filter: fade };
const sparkleIn = (delay: number) => ({
  scale: { ...popSpring, delay },
  rotate: { ...popSpring, delay },
  opacity: { ...fade, delay },
});

function GitHubStarLink() {
  const [stars, setStars] = useState(() => cachedStars()?.count);
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const cached = cachedStars();
    if (cached && Date.now() - cached.at < starsMaxAge) return;
    const controller = new AbortController();
    async function loadStars() {
      const response = await fetch('https://api.github.com/repos/atharvamhaske/gofunc', {
        signal: controller.signal,
      });
      if (!response.ok) return;
      const { stargazers_count: count } = await response.json();
      if (!Number.isSafeInteger(count) || count < 0) return;
      setStars(count);
      try {
        localStorage.setItem(starsKey, JSON.stringify({ count, at: Date.now() }));
      } catch {}
    }
    // The repository link also works while GitHub is unavailable or rate-limited.
    void loadStars().catch(() => {});
    return () => controller.abort();
  }, []);

  const instant = { duration: 0 };
  return (
    <a
      href={repository}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={cn(navButton, navSecondary, 'gap-0 px-0 max-[540px]:px-0')}
    >
      <span
        aria-hidden="true"
        className="relative grid size-[38px] shrink-0 place-items-center max-[540px]:size-[30px]"
      >
        <motion.span
          initial={false}
          animate={{
            scale: hovered ? 0.25 : 1,
            opacity: hovered ? 0 : 1,
            rotate: reduceMotion ? 0 : hovered ? -60 : 0,
            filter: hovered ? 'blur(4px)' : 'blur(0px)',
          }}
          transition={reduceMotion ? instant : morphTransition}
          className="grid place-items-center"
        >
          <GitHubMark className="size-5 text-neutral-900 max-[540px]:size-4 dark:text-white" />
        </motion.span>
        <motion.span
          initial={false}
          animate={{
            scale: hovered ? 1 : 0.25,
            opacity: hovered ? 1 : 0,
            rotate: reduceMotion ? 0 : hovered ? 0 : -150,
            filter: hovered ? 'blur(0px)' : 'blur(4px)',
          }}
          transition={reduceMotion ? instant : hovered ? popTransition : morphTransition}
          className="absolute inset-0 grid place-items-center text-[#ffc83d]"
        >
          <StarMark className="size-6 max-[540px]:size-5" />
        </motion.span>
        <motion.span
          initial={false}
          animate={{
            scale: hovered && !reduceMotion ? 1 : 0,
            opacity: hovered ? 1 : 0,
            rotate: reduceMotion ? 0 : hovered ? 0 : -90,
          }}
          transition={reduceMotion ? instant : hovered ? sparkleIn(0.1) : { duration: 0.15 }}
          className="absolute top-1.5 right-1.5 text-[#ffe9a8] max-[540px]:top-1 max-[540px]:right-1"
        >
          <SparkleMark className="size-2" />
        </motion.span>
        <motion.span
          initial={false}
          animate={{
            scale: hovered && !reduceMotion ? 1 : 0,
            opacity: hovered ? 1 : 0,
            rotate: reduceMotion ? 0 : hovered ? 0 : 90,
          }}
          transition={reduceMotion ? instant : hovered ? sparkleIn(0.18) : { duration: 0.15 }}
          className="absolute bottom-2 left-1.5 text-[#ffe9a8] max-[540px]:bottom-1.5 max-[540px]:left-1"
        >
          <SparkleMark className="size-1.5" />
        </motion.span>
      </span>
      <span className="sr-only">Star gofunc on GitHub</span>
      {stars !== undefined && (
        <span className="pr-3 tabular-nums max-[540px]:hidden">
          {stars.toLocaleString()}
          <span className="sr-only"> stars</span>
        </span>
      )}
    </a>
  );
}

function LandingPrompt() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (dismissed) return;
    try {
      if (sessionStorage.getItem('gofunc:landing-prompt-dismissed')) return;
    } catch {
      /* In restricted browsing, dismissal lasts for this mount. */
    }
    const update = () => setVisible(window.scrollY >= window.innerHeight);
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [dismissed]);

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem('gofunc:landing-prompt-dismissed', '1');
    } catch {
      /* Component state still dismisses the prompt. */
    }
  }

  if (!visible || dismissed) return null;
  const socialAction =
    'flex min-h-11 items-center justify-center gap-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 hover:text-neutral-950 dark:hover:text-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-accent)] motion-safe:transition-[background-color,transform] motion-safe:duration-150 motion-safe:active:scale-[.97]';
  return (
    <motion.aside
      aria-labelledby="landing-prompt-title"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="fixed right-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 w-72 max-w-[calc(100%-24px)] rounded-2xl bg-white dark:bg-neutral-900 p-4 text-neutral-900 dark:text-neutral-100 shadow-lg ring-1 ring-black/10 dark:ring-white/15 sm:right-6 sm:bottom-6"
    >
      <img src="/landing/stovepipe-hat.svg" width="26" height="26" alt="" />
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss lab prompt"
        className="absolute top-1 right-1 grid size-10 place-items-center rounded-xl text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100 focus-visible:outline-2"
      >
        <X size={15} />
      </button>
      <h2 id="landing-prompt-title" className="mt-2 text-base font-semibold">
        Try a Go experiment
      </h2>
      <p className="mt-1 text-sm leading-snug text-neutral-600 dark:text-neutral-400">
        Follow a goroutine through its first run.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <a href={repository} aria-label="Star gofunc on GitHub" className={socialAction}>
          <GitHubMark className="size-3.5" /> Star
        </a>
        <a
          href="https://x.com/atharvaxdevs"
          aria-label="Follow @atharvaxdevs on X"
          className={socialAction}
        >
          <span aria-hidden="true">𝕏</span> Follow
        </a>
        <Link
          to="/lab"
          className="landing-button primary col-span-2 mt-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-accent)]"
        >
          Try now <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </motion.aside>
  );
}

function LaboratoryPreview() {
  return (
    <div id="demo" className="laboratory-surround">
      <iframe
        src="/lab"
        title="Interactive Go laboratory dashboard"
        loading="lazy"
        onLoad={(event) => {
          event.currentTarget.contentDocument?.documentElement.classList.add('embedded-laboratory');
        }}
        className="block h-[min(86svh,900px)] min-h-96 w-full rounded-lg border-0 bg-white dark:bg-neutral-900"
      />
    </div>
  );
}

const examples = [
  {
    icon: Activity,
    color: 'text-blue-700 dark:text-blue-300',
    title: 'Find the wait',
    copy: 'Select a blocked interval to see how long a goroutine waited and where it stopped.',
    detail: 'G24 · channel receive',
    visual: (
      <div className="flex h-4 gap-1" aria-hidden="true">
        <i className="w-1/4 rounded bg-blue-400" />
        <i className="w-1/2 rounded bg-teal-300" />
        <i className="flex-1 rounded bg-blue-400" />
      </div>
    ),
  },
  {
    icon: Layers,
    color: 'text-violet-700 dark:text-violet-300',
    title: 'Follow the allocations',
    copy: 'Open a memory profile and follow the widest stack to the function allocating memory.',
    detail: 'Allocation profile',
    visual: (
      <div className="space-y-1 font-mono text-xs">
        <div className="w-3/4 rounded bg-violet-200 dark:bg-violet-500/25 px-2">
          runtime.mallocgc
        </div>
        <div className="rounded bg-indigo-100 dark:bg-indigo-500/20 px-2">All samples</div>
      </div>
    ),
  },
  {
    icon: SlidersHorizontal,
    color: 'text-amber-700 dark:text-amber-300',
    title: 'Test your prediction',
    copy: 'Give the same batch more workers. Compare when the last job finishes.',
    detail: 'Example batch · completion time',
    visual: (
      <div className="space-y-1 font-mono text-xs">
        {[1, 2].map((count) => (
          <div className="flex items-center gap-2" key={count}>
            <span>W×{count}</span>
            <i
              className={
                count === 1 ? 'h-2 w-1/2 rounded bg-amber-400' : 'h-2 w-1/4 rounded bg-amber-300'
              }
            />
            <span>{count === 1 ? 20 : 11} ms</span>
          </div>
        ))}
      </div>
    ),
  },
];

export function LandingHeader() {
  return (
    <header className="landing-nav">
      <Link className="landing-brand" to="/" aria-label="gofunc.xyz home">
        <img src="/landing/stovepipe-hat.svg" width="28" height="28" alt="" />
        <span className="landing-wordmark">
          gofunc<span className="landing-domain max-[340px]:hidden">.xyz</span>
        </span>
      </Link>
      <nav
        aria-label="Main navigation"
        className="flex items-center gap-2 max-[540px]:gap-1.5 max-[380px]:gap-1"
      >
        <ThemeToggle
          className={cn(
            navButton,
            navSecondary,
            'size-[40px] px-0 max-[540px]:size-[32px] max-[540px]:px-0 max-[540px]:[&_svg]:size-4',
          )}
        />
        <GitHubStarLink />
        <Link className={cn(navButton, navPrimary)} to="/lab">
          Open lab <ArrowUpRight size={14} aria-hidden="true" className="max-[380px]:hidden" />
        </Link>
      </nav>
    </header>
  );
}

export function Landing() {
  const [terminal, setTerminal] = useState(false);
  const commands = `git clone ${repository}.git\ncd gofunc\nbun install --frozen-lockfile\nmake LOW_MEMORY=1 ${terminal ? 'tui' : 'dev'}`;
  return (
    <div className="landing-page">
      <div className="landing-frame">
        <LandingHeader />
        <main>
          <HeroDitheringRoot
            title={
              <>
                Go <span className="hero-highlight">concurrency</span>.
              </>
            }
            subtitle={
              <>
                Made <span className="hero-highlight">visible</span>.
              </>
            }
            description="Which goroutine was waiting when your program slowed down? Run a Go example, pick a wait on the timeline, and inspect the stack behind it. You can also bring a trace from your own service."
          >
            <HeroDitheringContainer>
              <HeroDitheringVisual>
                <GopherDither />
              </HeroDitheringVisual>
              <HeroDitheringContent>
                <p className="landing-kicker">Go traces and profiles</p>
                <HeroDitheringHeading />
                <HeroDitheringDescription />
                <HeroDitheringActions />
              </HeroDitheringContent>
            </HeroDitheringContainer>
          </HeroDitheringRoot>
          <section
            className="landing-section dashboard-tour"
            id="inside"
            aria-labelledby="dashboard-title"
          >
            <header>
              <h2 id="dashboard-title">Inside the laboratory</h2>
            </header>
            {window.self === window.top && <LaboratoryPreview />}
            <div id="features" className="mt-12 sm:mt-16">
              <h2 className="max-w-3xl text-balance text-3xl font-medium tracking-tight sm:text-5xl">
                See where Go waits, what it allocates, and what changes on the next run.
              </h2>
              <div className="mt-6 grid gap-3 md:grid-cols-3">
                {examples.map(({ icon: Icon, color, title, copy, detail, visual }) => (
                  <article
                    key={title}
                    className="flex min-w-0 flex-col rounded-2xl border border-blue-100 dark:border-blue-400/20 bg-sky-50 dark:bg-blue-500/10 p-5 even:border-violet-100 dark:even:border-violet-400/20 even:bg-violet-50 dark:even:bg-violet-500/10 last:border-amber-100 dark:last:border-amber-400/20 last:bg-amber-50 dark:last:bg-amber-500/10"
                  >
                    <Icon size={22} className={color} aria-hidden="true" />
                    <h3 className="mt-4 text-xl font-semibold tracking-tight">{title}</h3>
                    <p className="mt-2 mb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {copy}
                    </p>
                    <figure className="mt-auto rounded-xl bg-white dark:bg-neutral-900 p-3 ring-1 ring-black/5 dark:ring-white/10">
                      <figcaption className="mb-3 text-xs font-medium text-slate-600 dark:text-slate-400">
                        {detail}
                      </figcaption>
                      {visual}
                    </figure>
                  </article>
                ))}
              </div>
            </div>
          </section>
          <LandingLearn />
          <LandingMCP />
          <section className="landing-section install-lab" id="local" aria-labelledby="local-title">
            <div>
              <p className="landing-kicker">Local setup</p>
              <h2 id="local-title">Capture your first run.</h2>
              <p>
                With Go 1.26.5+ and Bun installed, run these commands to start the lab on your
                computer. Try Worker Pool first to see when its workers run and wait.
              </p>
              <a className="landing-text-link" href={`${repository}/blob/main/docs/RUNBOOK.md`}>
                Setup guide <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="install-panel">
              <fieldset className="install-modes" aria-label="Choose setup commands">
                <button type="button" aria-pressed={!terminal} onClick={() => setTerminal(false)}>
                  Browser lab
                </button>
                <button type="button" aria-pressed={terminal} onClick={() => setTerminal(true)}>
                  Terminal UI
                </button>
              </fieldset>
              <CodeBlock
                key={String(terminal)}
                code={commands}
                language="bash"
                filename="Shell"
                accent="#2457c6"
                showLineNumbers={false}
              />
              <p>
                {terminal ? (
                  'Select an experiment in the terminal to capture a run.'
                ) : (
                  <>
                    When the runner starts, open <code>localhost:7070</code>.
                  </>
                )}
              </p>
            </div>
          </section>
          <LandingFAQ />
        </main>
        <LandingFooter />
        <LandingPrompt />
      </div>
    </div>
  );
}

export function PolicyPage({ kind }: { kind: 'data-policy' | 'terms' }) {
  const title = kind === 'terms' ? 'Terms of use' : 'Data policy';
  return (
    <div className="landing-page">
      <div className="landing-frame">
        <LandingHeader />
        <main className="mx-auto w-full max-w-[760px] px-5 py-10 sm:px-8 sm:py-16">
          <nav
            aria-label="Policies"
            className="mb-8 flex gap-5 text-[13px] text-neutral-500 dark:text-neutral-400"
          >
            <Link
              to="/terms"
              aria-current={kind === 'terms' ? 'page' : undefined}
              className="aria-[current=page]:text-blue-600 dark:aria-[current=page]:text-blue-400"
            >
              Terms of use
            </Link>
            <Link
              to="/data-policy"
              aria-current={kind === 'data-policy' ? 'page' : undefined}
              className="aria-[current=page]:text-blue-600 dark:aria-[current=page]:text-blue-400"
            >
              Data policy
            </Link>
          </nav>
          <h1 className="mb-6 text-[clamp(28px,4vw,38px)] font-medium tracking-tight text-neutral-900 dark:text-neutral-100">
            {title}
          </h1>
          <article className="text-[15px] leading-[1.8] text-neutral-600 dark:text-neutral-400 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-[18px] [&_h2]:font-medium [&_h2]:text-neutral-900 dark:[&_h2]:text-neutral-100 [&_p]:mb-4">
            {kind === 'terms' ? (
              <>
                <p className="mt-3">
                  Updated 20 October 2026. gofunc is maintained by Atharva Mhaske as a tool for
                  learning about and investigating Go programs.
                </p>
                <h2>Use code you are authorized to run</h2>
                <p>
                  You are responsible for the code, commands, repositories, and captures you use. Do
                  not use the service to access systems without permission or disrupt another
                  person's service. A local runner executes with your user permissions; only pair it
                  with websites and run programs you trust.
                </p>
                <h2>Understand the results</h2>
                <p>
                  Traces and profiles describe a particular run. Instrumentation adds overhead, and
                  results depend on your environment. Verify findings before relying on them for
                  production decisions. Availability and features may change; uninterrupted
                  operation and error-free results are not guaranteed.
                </p>
                <h2>Your work and third-party services</h2>
                <p>
                  You retain your rights in your code and captures. Using gofunc does not transfer
                  those rights. Third-party tools, runner hosts, and linked services have their own
                  terms. These website terms do not grant a separate software license.
                </p>
                <p>
                  For questions, contact the maintainer through{' '}
                  <a
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-4"
                    href="https://github.com/atharvamhaske"
                  >
                    Atharva's GitHub profile
                  </a>
                  . Do not post confidential information in public issues.
                </p>
              </>
            ) : (
              <>
                <p className="mt-3">
                  Updated 20 October 2026. This describes the current gofunc website and browser
                  workspace.
                </p>
                <h2>Code, captures, and runner tokens</h2>
                <p>
                  Imported captures are processed in your browser. When you run an experiment, the
                  browser sends the execution request to the selected runner. Local execution sends
                  source or repository instructions to your local runner; an invited runner receives
                  supported lab requests. Your runner host controls its server-side handling and
                  logs.
                </p>
                <p>
                  A paired local runner token and your last ten captures are kept in this tab's
                  session storage, so going back or reloading keeps them. Closing the tab clears
                  both, Disconnect removes the token, and invitation tokens stay in page memory.
                  Exported files remain on your device until you remove them. Captures can contain
                  source paths and other sensitive information, so review them before sharing.
                </p>
                <h2>Waitlist and analytics</h2>
                <p>
                  If an email signup form is enabled, it sends your email to the deployment's
                  configured signup service for launch updates. That service controls storage and
                  retention. When signup is unavailable, the waitlist links to the maintainer's X
                  profile instead.
                </p>
                <p>
                  The public website uses Vercel Web Analytics to count visits and page views.
                  Databuddy also measures page views when configured. Vercel describes the collected
                  URL, referrer, device, browser, and approximate location data in its{' '}
                  <a
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-4"
                    href="https://vercel.com/docs/analytics/privacy-policy"
                  >
                    analytics privacy documentation
                  </a>
                  . Website and runner hosting providers may also process connection metadata and
                  operational logs.
                </p>
                <h2>Questions and deletion requests</h2>
                <p>
                  Contact the maintainer through{' '}
                  <a
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-4"
                    href="https://github.com/atharvamhaske"
                  >
                    Atharva's GitHub profile
                  </a>{' '}
                  to ask about signup data or arrange a private data request. Never publish tokens
                  or sensitive captures in a public issue. For a separately operated runner, contact
                  its operator about retained data.
                </p>
              </>
            )}
          </article>
        </main>
        <LandingFooter />
      </div>
    </div>
  );
}
