import { Tabs } from '@base-ui/react/tabs';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { cn } from '../lib/utils';
import { DitherField } from './dither-field';
import type { sprites } from './pixel-sprite';

const installs = [
  { name: 'Homebrew', code: 'brew install atharvamhaske/tap/gofunc' },
  { name: 'Go', code: 'go install github.com/atharvamhaske/gofunc/cmd/gofunc@latest' },
];

const editors: { name: string; lead: string; file?: string; code: string; check: ReactNode }[] = [
  {
    name: 'Claude Code',
    lead: 'Run this in your terminal.',
    code: 'claude mcp add gofunc -- gofunc mcp',
    check: (
      <>
        Run <Kbd>/mcp</Kbd> in Claude Code. gofunc should be listed as connected.
      </>
    ),
  },
  {
    name: 'Cursor',
    lead: 'Add this to your Cursor MCP config.',
    file: '~/.cursor/mcp.json',
    code: `{
  "mcpServers": {
    "gofunc": { "command": "gofunc", "args": ["mcp"] }
  }
}`,
    check: 'Open Cursor Settings, then MCP. gofunc should show a green dot.',
  },
  {
    name: 'VS Code',
    lead: 'Add this to your workspace.',
    file: '.vscode/mcp.json',
    code: `{
  "servers": {
    "gofunc": { "type": "stdio", "command": "gofunc", "args": ["mcp"] }
  }
}`,
    check: (
      <>
        Run <Kbd>MCP: List Servers</Kbd> from the Command Palette and start gofunc.
      </>
    ),
  },
  {
    name: 'Codex',
    lead: 'Run this in your terminal.',
    code: 'codex mcp add gofunc -- gofunc mcp',
    check: (
      <>
        Run <Kbd>/mcp</Kbd> in Codex. gofunc should be listed with five tools.
      </>
    ),
  },
];

export const tools: { name: string; copy: string; art: keyof typeof sprites; color: string }[] = [
  {
    name: 'list_labs',
    copy: 'Lists the 46 built-in concurrency labs.',
    art: 'list',
    color: '#8b5cf6',
  },
  {
    name: 'run',
    copy: 'Runs a lab or your project and summarizes its waits.',
    art: 'play',
    color: '#2563eb',
  },
  {
    name: 'attach',
    copy: 'Captures a service that is slow right now, through net/http/pprof.',
    art: 'signal',
    color: '#16a34a',
  },
  {
    name: 'inspect',
    copy: 'Reads a saved report, a trace or a pprof file.',
    art: 'lens',
    color: '#f97316',
  },
  {
    name: 'diff',
    copy: 'Ranks how wait reasons changed between two runs.',
    art: 'bars',
    color: '#ec4899',
  },
];

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground ring-1 ring-border">
      {children}
    </kbd>
  );
}

export function Snippet({ code, file }: { code: string; file?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="overflow-hidden rounded-xl bg-background ring-1 ring-border">
      {file && (
        <div className="border-b border-border px-3.5 py-2 font-mono text-[12px] text-muted-foreground">
          {file}
        </div>
      )}
      <div className="flex items-start gap-2 py-1.5 pr-1.5 pl-3.5">
        <pre className="m-0 min-w-0 flex-1 overflow-x-auto py-1.5 text-[13px] leading-relaxed text-foreground [scrollbar-width:none]">
          {code}
        </pre>
        <button
          type="button"
          aria-label={copied ? 'Copied' : 'Copy'}
          onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true))}
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground motion-safe:transition-[background-color,color,scale] motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {copied ? (
            <Check size={15} className="text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Copy size={15} />
          )}
        </button>
      </div>
    </div>
  );
}

function Choice({ label, items }: { label: string; items: { name: string; body: ReactNode }[] }) {
  return (
    <Tabs.Root defaultValue={items[0].name} className="mt-4 min-w-0">
      <Tabs.List
        aria-label={label}
        className="relative z-0 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1 [scrollbar-width:none]"
      >
        {items.map((item) => (
          <Tabs.Tab
            key={item.name}
            value={item.name}
            className="h-8 shrink-0 cursor-pointer rounded-lg px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/50 data-active:text-foreground motion-safe:transition-colors motion-safe:duration-150"
          >
            {item.name}
          </Tabs.Tab>
        ))}
        <Tabs.Indicator className="absolute top-1 left-0 -z-10 h-8 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-lg bg-background shadow-[0_1px_2px_#0000001a] ring-1 ring-black/5 dark:ring-white/10 motion-safe:transition-[translate,width] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]" />
      </Tabs.List>
      {items.map((item) => (
        <Tabs.Panel key={item.name} value={item.name} className="mt-3 outline-none">
          {item.body}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="group relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-4 pb-10 last:pb-0">
      <span
        aria-hidden="true"
        className="absolute top-9 bottom-1 left-[13.5px] w-px bg-border group-last:hidden"
      />
      <span className="grid size-7 place-items-center rounded-full bg-foreground text-[12px] font-semibold text-background">
        {n}
      </span>
      <div className="min-w-0 pt-0.5">
        <h3 className="m-0 text-[16px] font-semibold tracking-tight text-foreground">{title}</h3>
        {children}
      </div>
    </li>
  );
}

const prose = 'mt-1.5! mb-0! text-[14px]! leading-relaxed! text-muted-foreground!';

export function McpSetup() {
  return (
    <ol className="m-0 list-none p-0">
      <Step n={1} title="Install gofunc">
        <p className={prose}>
          One binary. Install Go 1.26 or later too, so gofunc can compile what it runs.
        </p>
        <Choice
          label="Install with"
          items={installs.map(({ name, code }) => ({ name, body: <Snippet code={code} /> }))}
        />
      </Step>
      <Step n={2} title="Connect your editor">
        <p className={prose}>
          gofunc talks MCP over stdio. Pick your editor, add the server, then restart it.
        </p>
        <Choice
          label="Editor"
          items={editors.map(({ name, lead, file, code, check }) => ({
            name,
            body: (
              <div className="grid gap-3">
                <p className="m-0! text-[13px]! text-muted-foreground!">{lead}</p>
                <Snippet code={code} file={file} />
                <p className="m-0! flex items-start gap-2 text-[13px]! leading-relaxed! text-muted-foreground!">
                  <Check
                    size={15}
                    className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{check}</span>
                </p>
              </div>
            ),
          }))}
        />
      </Step>
    </ol>
  );
}

export function McpExample({ className }: { className?: string }) {
  return (
    <figure
      className={cn('relative m-0 min-w-0 overflow-hidden rounded-3xl p-4 sm:p-8', className)}
    >
      <DitherField />
      <div className="relative grid gap-3 rounded-2xl bg-background p-4 shadow-[0_8px_30px_#1d4ed81f] ring-1 ring-transparent sm:p-5 dark:ring-border">
        <p className="m-0! max-w-[88%] justify-self-end rounded-2xl rounded-br-md bg-blue-600 px-4 py-2.5 text-[14px] leading-snug text-white!">
          Run the broken goroutine leak lab. Why does it leak?
        </p>
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <img src="/landing/stovepipe-hat.svg" width="14" height="20" alt="" />
          <b className="font-medium text-foreground">gofunc</b> ran the lab
          <span className="ml-auto text-[12px]">766 ms</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['Trace captured', '10 goroutines', '86 events'].map((chip) => (
            <span
              key={chip}
              className="inline-flex items-center gap-1 rounded-md bg-sky-50 dark:bg-blue-500/10 px-2 py-1 text-[12px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
            >
              <Check size={12} strokeWidth={3} aria-hidden="true" />
              {chip}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-muted px-3.5 py-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-[12px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
            G38
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium text-foreground">
              Still waiting at the end
            </span>
            <span className="block text-[13px] text-muted-foreground">chan send at main.go:23</span>
          </span>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[12px] font-medium text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
            52.3 ms
          </span>
        </div>
        <p className="m-0! text-[14px] leading-relaxed text-neutral-700! dark:text-neutral-300!">
          G38 is the producer. Main took one value and nothing else receives, so the send never
          completes and the goroutine lives until the process exits. Select on ctx.Done() to let it
          stop.
        </p>
      </div>
      <figcaption className="relative mt-3 w-fit rounded-full bg-background/90 px-2.5 py-1 text-[12px] text-muted-foreground">
        From a real run of the goroutine leak lab.
      </figcaption>
    </figure>
  );
}

export function LandingMCP() {
  return (
    <section
      className="landing-section dark:border-border dark:bg-background"
      id="mcp"
      aria-labelledby="mcp-title"
    >
      <div className="grid gap-x-12 gap-y-2 lg:grid-cols-2 lg:items-end">
        <div>
          <p className="landing-kicker dark:text-muted-foreground">MCP server</p>
          <h2 id="mcp-title" className="mb-0! text-balance text-foreground">
            Ask your AI assistant why Go is waiting.
          </h2>
        </div>
        <p className="mb-0! max-w-lg dark:text-muted-foreground!">
          gofunc runs your code, records what the runtime did, and hands your assistant a short
          summary: which goroutines waited, on what, and where. Connect it from Claude Code, Cursor,
          VS Code or Codex in two steps.
        </p>
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="min-w-0">
          <McpSetup />
          <Link
            to="/mcp"
            className="mt-8 ml-11 inline-flex items-center gap-1 text-[14px] font-medium text-blue-700 dark:text-blue-300 no-underline hover:underline dark:text-blue-400"
          >
            Tools, prompts and limits <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <McpExample className="self-start lg:sticky lg:top-6" />
      </div>
    </section>
  );
}
