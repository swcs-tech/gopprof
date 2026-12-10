import { Autocomplete } from '@base-ui/react/autocomplete';
import { Dialog } from '@base-ui/react/dialog';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { ArrowUpRight } from 'lucide-react';
import { IconMagnifierOutline18 as Search } from 'nucleo-ui-essential-outline-18';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import challenges from './challenges.json';
import { applyMeta, challengeMeta, challengeSlug } from './route-meta';
import { CodeBlock } from './ui/code-block';

export function Challenges({
  challengeId,
  repo,
  setRepo,
  local,
  onPrepare,
}: {
  challengeId?: string;
  repo: string;
  setRepo: (value: string) => void;
  local: boolean;
  onPrepare: (path: string, trace: boolean) => void;
}) {
  const [track, setTrack] = useState('Fly.io'),
    [searchOpen, setSearchOpen] = useState(false),
    [selected, setSelected] = useState(challenges[0].id);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const [shortcut, setShortcut] = useState('Ctrl K');
  useEffect(() => {
    setShortcut(navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K');
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !event.altKey &&
        !event.repeat &&
        !event.isComposing
      ) {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  useEffect(() => {
    const item = challenges.find((c) => challengeSlug(c) === challengeId);
    if (!item) return;
    setTrack(item.track);
    setSelected(item.id);
    applyMeta(challengeMeta(item));
  }, [challengeId]);
  const visible = challenges.filter((c) => c.track === track);
  const current = visible.find((c) => c.id === selected) ?? visible[0];
  return (
    <div className="challenges min-w-0 [&_.button]:min-h-[36px]! [&_.button]:rounded-md! [&_.button]:px-3! [&_.button]:text-[13px]! [&_.button]:shadow-none!">
      <header className="mb-6 max-w-[640px]">
        <h2 className="m-0! text-[22px]! font-medium! tracking-[-0.02em] text-neutral-900 dark:text-neutral-100">
          Practice with Go challenges
        </h2>
        <p className="mb-0 mt-2 text-[14px] leading-relaxed text-neutral-600 dark:text-neutral-400">
          Choose an exercise, work on it locally, then inspect its runtime behavior in gofunc.
          Fly.io covers distributed systems. Go Katas focuses on Go language exercises.
        </p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <ToggleGroup
          className="m-0 flex min-w-0 gap-1 rounded-lg border-0 bg-neutral-100 dark:bg-neutral-800 p-1"
          aria-label="Challenge track"
          value={[track]}
          onValueChange={(values) => {
            if (values[0]) setTrack(values[0]);
          }}
        >
          {['Fly.io', 'go-kata'].map((t) => (
            <Toggle
              type="button"
              key={t}
              value={t}
              className={`inline-flex min-h-[36px] items-center gap-2 rounded-md border-0 px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${track === t ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-sm' : 'bg-transparent text-neutral-600 dark:text-neutral-400 hover:bg-white/60 dark:hover:bg-neutral-900/60 hover:text-neutral-900 dark:hover:text-neutral-100'}`}
            >
              {t}{' '}
              <span className="text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                {challenges.filter((c) => c.track === t).length}
              </span>
            </Toggle>
          ))}
        </ToggleGroup>
        <Dialog.Root open={searchOpen} onOpenChange={setSearchOpen}>
          <Dialog.Trigger
            ref={searchTrigger}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/60 px-3 text-[13px] text-neutral-500 dark:text-neutral-400 transition-colors hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-white dark:hover:bg-neutral-900 focus-visible:outline-2 focus-visible:outline-blue-600 sm:w-[260px]"
          >
            <Search size={16} aria-hidden="true" />
            <span>Find an exercise</span>
            <kbd className="ml-auto rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-1.5 py-0.5 font-sans text-[11px] text-neutral-400 dark:text-neutral-500">
              {shortcut}
            </kbd>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/20 backdrop-blur-[2px]" />
            <Dialog.Popup
              initialFocus={searchInput}
              finalFocus={searchTrigger}
              className="fixed top-[min(18vh,120px)] left-1/2 z-[101] w-[calc(100%-32px)] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xl outline-none"
            >
              <Dialog.Title className="sr-only">Find an exercise</Dialog.Title>
              <Dialog.Description className="sr-only">
                Search both challenge tracks by title, category, or exercise number.
              </Dialog.Description>
              <Autocomplete.Root
                items={challenges}
                inline
                open
                autoHighlight
                itemToStringValue={(item) =>
                  `${item.title} ${item.category} ${item.track} ${item.id}`
                }
              >
                <div className="flex items-center gap-3 border-b border-neutral-100 dark:border-neutral-800 px-4 py-3">
                  <Search size={18} aria-hidden="true" />
                  <Autocomplete.Input
                    ref={searchInput}
                    aria-label="Search all exercises"
                    placeholder="Search all exercises..."
                    className="m-0! min-w-0 flex-1 border-0! bg-transparent! p-0! text-[15px]! shadow-none! outline-none!"
                  />
                  <Dialog.Close
                    className="rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-1.5 py-1 text-[10px] text-neutral-500 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800"
                    aria-label="Close exercise search"
                  >
                    Esc
                  </Dialog.Close>
                </div>
                <Autocomplete.Empty className="px-4 py-8 text-center text-[13px] text-neutral-500 dark:text-neutral-400 empty:hidden">
                  No exercises found. Try a title, track, or category.
                </Autocomplete.Empty>
                <Autocomplete.List className="max-h-[min(360px,50dvh)] overflow-y-auto overscroll-contain p-2 [scrollbar-width:thin] [scrollbar-color:#d4d4d4_transparent] dark:[scrollbar-color:#404040_transparent]">
                  {(item: (typeof challenges)[number]) => (
                    <Autocomplete.Item
                      key={item.id}
                      value={item}
                      onClick={() => {
                        setTrack(item.track);
                        setSelected(item.id);
                        setSearchOpen(false);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[13px] outline-none data-highlighted:bg-blue-50 dark:data-highlighted:bg-blue-500/10 data-highlighted:text-blue-700 dark:data-highlighted:text-blue-300"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">{item.title}</span>
                        <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                          {item.category}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-neutral-500 dark:text-neutral-400">
                        {item.track} · {item.id.split('-').slice(1).join('-')}
                      </span>
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Root>
              <div className="flex gap-4 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-4 py-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>↑ ↓ Navigate</span>
                <span>Enter Open exercise</span>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      <p className="my-4 text-[12px] leading-relaxed text-neutral-500 dark:text-neutral-400 [&_a]:underline [&_a]:underline-offset-2">
        {track === 'Fly.io' ? (
          <>Gossip Glomers by Fly.io and Kyle Kingsbury. Validate Go nodes with Maelstrom.</>
        ) : (
          <>
            Go Katas by MedUnes. Practice idiomatic Go with the upstream exercises.{' '}
            <a href="/go-kata-LICENSE.txt" target="_blank" rel="noreferrer">
              MIT license
            </a>
            .
          </>
        )}
      </p>
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 min-[1101px]:grid-cols-[minmax(180px,260px)_minmax(0,1fr)]">
        <nav
          aria-label="Exercises"
          className="flex max-h-[260px] min-w-0 flex-col gap-1 overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800 p-1.5 min-[1101px]:max-h-[620px]"
        >
          {visible.map((c) => (
            <Link
              key={c.id}
              to={`/challenges/${challengeSlug(c)}`}
              className={`flex w-full flex-col gap-1 rounded-md border-0 px-3 py-2.5 text-left no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${current?.id === c.id ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300' : 'bg-transparent text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}
              aria-current={current?.id === c.id ? 'page' : undefined}
            >
              <small className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                {c.id.replace('fly-', '').replace('kata-', '')} · {c.category}
              </small>
              <span className="text-[13px] font-medium leading-normal">{c.title}</span>
            </Link>
          ))}
          {!visible.length && (
            <p
              role="status"
              className="m-0 px-3 py-6 text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400"
            >
              No matching exercises. Try a different title or category.
            </p>
          )}
        </nav>
        {current && (
          <article
            className="challenge-detail min-w-0 rounded-lg border border-neutral-200 dark:border-neutral-800 p-4 sm:p-6 [&_h2]:my-2! [&_h2]:text-[22px]! [&_h2]:font-medium! [&_h3]:text-[14px]! [&_h3]:font-medium! [&_p]:text-[13px]! [&_li]:text-[13px]! [&_p]:text-neutral-600 dark:[&_p]:text-neutral-400 [&_li]:text-neutral-600 dark:[&_li]:text-neutral-400 [&_.callout]:rounded-md [&_.callout]:border-0! [&_.callout]:bg-neutral-50! dark:[&_.callout]:bg-neutral-900!"
            key={current.id}
          >
            <span className="text-[11px] font-medium tracking-wide text-neutral-500 dark:text-neutral-400">
              {current.track} / {current.id.split('-')[1]}
            </span>
            <h2>{current.title}</h2>
            <p className="mt-0 mb-4">
              {track === 'Fly.io'
                ? `Practice ${current.category.toLowerCase()} by implementing a Go node. Read the specification for the required behavior and validation command.`
                : `Practice ${current.category.toLowerCase()} in your local checkout. Read the exercise requirements, implement your solution, and run its tests.`}
            </p>
            <a className="button" href={current.url} target="_blank" rel="noreferrer">
              Read the original challenge
              <ArrowUpRight size={16} />
            </a>
            {track === 'Fly.io' ? (
              <>
                <h3>Build and validate locally</h3>
                <ol>
                  <li>
                    Follow the Echo setup guide to install Maelstrom, Java, Graphviz, and gnuplot.
                  </li>
                  <li>
                    Implement this stage in Go. Keep protocol messages on stdout and diagnostics on
                    stderr.
                  </li>
                  <li>
                    Build your node and run the evaluation command from this challenge's
                    specification.
                  </li>
                  <li>
                    Inspect Maelstrom's results for failures, consistency violations, and the
                    stage's performance targets.
                  </li>
                </ol>
                <a
                  className="reference-link"
                  href="https://fly.io/dist-sys/1/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open the Go and Maelstrom setup guide
                  <ArrowUpRight size={16} />
                </a>
                <h3>Inspect with gofunc</h3>
                <p>
                  Capture a Go runtime trace or pprof profile from each instrumented node, then
                  import those artifacts. Use the Distributed view to correlate explicit request
                  IDs.
                </p>
                <p className="callout">
                  These are local Maelstrom exercises. The editor's Run button does not launch a
                  cluster or grade these challenges. Maelstrom result files are not Go runtime
                  traces.
                </p>
              </>
            ) : (
              <>
                <h3>Work on the exercise</h3>
                <ol>
                  <li>Clone the upstream repository and open the selected exercise directory.</li>
                  <li>Read its README for the requirements and edit your local solution.</li>
                  <li>
                    Run its tests, then inspect races or capture a runtime trace with the controls
                    below.
                  </li>
                </ol>
                <CodeBlock
                  code={`git clone https://github.com/MedUnes/go-kata.git\ncd go-kata\ngo test -race ./${current.path}`}
                  language="bash"
                  filename="Terminal"
                  mode="light"
                  accent="#171717"
                  showLineNumbers={false}
                  className="my-4 min-w-0 max-w-full [&_pre]:w-full! [&_pre]:whitespace-pre-wrap! [&_pre>div>span]:min-w-0 [&_pre>div>span]:[overflow-wrap:anywhere]"
                />
                <a
                  className="mb-4 inline-block text-[11px] text-neutral-500 dark:text-neutral-400 underline underline-offset-2 hover:text-neutral-800 dark:hover:text-neutral-200"
                  href="https://www.rareui.com/components/codeblock"
                  target="_blank"
                  rel="noreferrer"
                >
                  Code block by Rare UI
                </a>
                <div className="form-stack">
                  <label>
                    Local go-kata repository root
                    <input
                      value={repo}
                      onChange={(e) => setRepo(e.target.value)}
                      placeholder="/absolute/path/to/go-kata"
                    />
                  </label>
                </div>
                <div className="button-row flex-wrap gap-2">
                  <button
                    type="button"
                    className="button"
                    disabled={!local || !repo.trim()}
                    onClick={() => onPrepare(current.path, false)}
                  >
                    Prepare race check
                  </button>
                  <button
                    type="button"
                    className="button"
                    disabled={!local || !repo.trim()}
                    onClick={() => onPrepare(current.path, true)}
                  >
                    Prepare test trace
                  </button>
                </div>
                <p>
                  {local
                    ? 'This opens Repository with the selected test command. Review it, then run.'
                    : 'Start the local gofunc server to run repository tests. The hosted site can browse exercises and inspect imported captures.'}
                </p>
              </>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
