'use client';

import { Copy } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Highlight, Prism, type PrismTheme } from 'prism-react-renderer';
import ShellPrism from 'prismjs';
import 'prismjs/components/prism-bash';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

Prism.languages.bash = ShellPrism.languages.bash;
Prism.languages.shell = ShellPrism.languages.bash;
Prism.languages.sh = ShellPrism.languages.bash;

const cn = (...values: (string | false | undefined)[]) => values.filter(Boolean).join(' ');

const TAP_SPRING = { type: 'spring', stiffness: 500, damping: 30 } as const;
const SWAP_SPRING = { type: 'spring', duration: 0.3, bounce: 0 } as const;
const CHECK_SPRING = { type: 'spring', duration: 0.4, bounce: 0.35 } as const;
const COPY_RESET_MS = 1800;

export type CodeBlockProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  /** The source code to render. */
  code: string;
  /** Prism language id, e.g. "tsx", "css", "json", "bash". */
  language?: string;
  /** Any hex color. The whole theme is built from shades of it. */
  accent?: string;
  /** "auto" follows the page theme; pass "dark" or "light" to pin it. */
  mode?: 'auto' | 'dark' | 'light';
  /** Filename or path shown in the header. Falls back to the language id when omitted. */
  filename?: string;
  /** Show the outer frame — background, border, rounded corners, and header. Turn off to render just the code. */
  showFrame?: boolean;
  /** Show the header bar. Ignored when the frame is off. */
  showHeader?: boolean;
  /** Show the line-number gutter. */
  showLineNumbers?: boolean;
  /** Show the copy-to-clipboard button. */
  showCopyButton?: boolean;
  /** Optional 1-based line numbers to highlight with an accent wash. Off when omitted. */
  highlightLines?: number[];
};
function resolvePageMode(): 'dark' | 'light' {
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if (root.classList.contains('light')) return 'light';
  const attr = root.getAttribute('data-theme');
  if (attr === 'dark') return 'dark';
  if (attr === 'light') return 'light';
  // jsdom has no matchMedia
  if (typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function subscribeToPageMode(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  });
  const media =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
  // old Safari doesn't have addEventListener here
  media?.addEventListener?.('change', onChange);
  return () => {
    observer.disconnect();
    media?.removeEventListener?.('change', onChange);
  };
}

// the server can't know the theme, so assume dark
const serverMode = () => 'dark' as const;

const FALLBACK_HSL: [number, number, number] = [211, 100, 52];

function hexToHsl(hex: string): [number, number, number] {
  if (typeof hex !== 'string') return FALLBACK_HSL;
  let value = hex.replace('#', '');
  if (value.length === 4 || value.length === 8) {
    value = value.slice(0, value.length === 4 ? 3 : 6);
  }
  if (value.length === 3) {
    value = value
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  if (value.length !== 6 || [r, g, b].some(Number.isNaN)) return FALLBACK_HSL;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  switch (max) {
    case r:
      h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      break;
    case g:
      h = ((b - r) / d + 2) / 6;
      break;
    default:
      h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}

const hsl = (h: number, s: number, l: number, a = 1) => {
  const hue = ((h % 360) + 360) % 360;
  return a === 1
    ? `hsl(${hue.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`
    : `hsl(${hue.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}% / ${a})`;
};

function buildTheme(accent: string, mode: 'dark' | 'light' = 'dark', shell = false) {
  const [h, s, l] = hexToHsl(accent);
  const tint = (lightness: number, sat = s) => hsl(h, sat, lightness);
  const dark = mode !== 'light';
  const accentTone = dark
    ? tint(Math.min(Math.max(l, 56), 70))
    : tint(Math.min(Math.max(l, 38), 50));
  // light mode just flips the lightness ramp
  const ramp = (lightness: number) => (dark ? lightness : 100 - lightness);

  const colors = dark
    ? {
        accent: accentTone,
        // Neutral chrome — matches the Rare UI preview surface (dark --card).
        bg: 'oklch(0.1822 0 0)',
        border: 'rgb(255 255 255 / 0.08)',
        headerBg: 'rgb(255 255 255 / 0.03)',
        plain: '#ffffff',
        muted: 'rgb(255 255 255 / 0.6)',
        gutter: 'rgb(255 255 255 / 0.28)',
        hoverWash: 'rgb(255 255 255 / 0.08)',
        floatBg: 'rgb(255 255 255 / 0.05)',
        selection: hsl(h, s, 58, 0.3),
        lineWash: hsl(h, s, 58, 0.1),
      }
    : {
        accent: accentTone,
        bg: 'oklch(0.985 0 0)',
        border: 'rgb(0 0 0 / 0.08)',
        headerBg: 'rgb(0 0 0 / 0.03)',
        plain: '#171717',
        muted: 'rgb(0 0 0 / 0.6)',
        gutter: 'rgb(0 0 0 / 0.32)',
        hoverWash: 'rgb(0 0 0 / 0.06)',
        floatBg: 'rgb(0 0 0 / 0.04)',
        selection: hsl(h, s, 45, 0.25),
        lineWash: hsl(h, s, 45, 0.08),
      };

  const theme: PrismTheme = {
    plain: { color: colors.plain, backgroundColor: 'transparent' },
    styles: [
      {
        types: ['comment', 'prolog', 'doctype', 'cdata'],
        style: { color: tint(ramp(42), s * 0.35), fontStyle: 'italic' },
      },
      { types: ['punctuation'], style: { color: tint(ramp(62), s * 0.3) } },
      { types: ['operator', 'combinator'], style: { color: tint(ramp(70), s * 0.4) } },
      {
        types: ['keyword', 'selector', 'atrule', 'important', 'tag'],
        style: { color: accentTone },
      },
      { types: ['string', 'char', 'inserted', 'url'], style: { color: tint(ramp(76)) } },
      { types: ['function'], style: { color: tint(ramp(88), s * 0.5) } },
      { types: ['attr-name'], style: { color: tint(ramp(78), s * 0.7), fontStyle: 'italic' } },
      {
        types: ['number', 'boolean', 'constant', 'symbol', 'deleted'],
        style: { color: tint(ramp(70)) },
      },
      {
        types: ['class-name', 'maybe-class-name', 'builtin'],
        style: { color: tint(ramp(93), s * 0.35) },
      },
      { types: ['property', 'variable', 'parameter'], style: { color: tint(ramp(97), s * 0.15) } },
      { types: ['regex'], style: { color: tint(ramp(72), s * 0.6) } },
    ],
  };

  if (shell) {
    theme.styles = [
      { types: ['comment'], style: { color: dark ? '#9ca3af' : '#6b7280' } },
      { types: ['function', 'builtin', 'keyword'], style: { color: dark ? '#93c5fd' : '#1d4ed8' } },
      { types: ['string', 'url'], style: { color: dark ? '#86efac' : '#15803d' } },
      {
        types: ['variable', 'assign-left', 'environment'],
        style: { color: dark ? '#c4b5fd' : '#7e22ce' },
      },
      { types: ['parameter', 'number', 'boolean'], style: { color: dark ? '#fcd34d' : '#92400e' } },
      { types: ['operator', 'punctuation'], style: { color: dark ? '#d1d5db' : '#4b5563' } },
    ];
  }

  return { colors, theme };
}

/* ------------------------------- copy button ------------------------------- */

export function CopyButton({
  code,
  floating,
  className,
}: {
  code: string;
  floating?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        // Fallback for non-secure contexts where the Clipboard API is unavailable.
        const area = document.createElement('textarea');
        area.value = code;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const success = document.execCommand('copy');
        area.remove();
        if (!success) throw new Error('Clipboard unavailable');
      }
    } catch {
      setFailed(true);
      return;
    }
    setFailed(false);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPY_RESET_MS);
  }, [code]);

  const reduceMotion = useReducedMotion();
  const swap = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, scale: 0.5, filter: 'blur(4px)' },
        animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
        exit: { opacity: 0, scale: 0.5, filter: 'blur(4px)' },
      };

  return (
    <motion.button
      type="button"
      data-slot="code-block-copy"
      aria-label={
        failed ? 'Copy failed. Select and copy the code.' : copied ? 'Copied' : 'Copy code'
      }
      title={failed ? 'Copy failed. Select and copy the code.' : copied ? 'Copied' : 'Copy code'}
      onClick={copy}
      whileTap={reduceMotion ? undefined : { scale: 0.9 }}
      transition={TAP_SPRING}
      className={cn(
        'relative grid size-7 place-items-center rounded-lg outline-none transition-[background-color,color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-(--cb-accent)/60',
        // Idle and copied both set colour, so only one may apply or CSS order picks the winner.
        copied
          ? 'bg-(--cb-accent)/12 text-(--cb-accent)'
          : 'text-(--cb-gutter) hover:bg-(--cb-hover-wash) hover:text-(--cb-plain)',
        floating &&
          'absolute top-2.5 right-2.5 z-10 border border-(--cb-border) bg-(--cb-float-bg) backdrop-blur-md',
        className,
      )}
    >
      <AnimatePresence initial={false}>
        {copied ? (
          <motion.span
            key="check"
            className="col-start-1 row-start-1"
            {...swap}
            transition={reduceMotion ? { duration: 0.15 } : CHECK_SPRING}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-3.5"
              aria-hidden
            >
              <motion.path
                d="M4 12.5l5 5L20 6.5"
                initial={reduceMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.2, ease: 'easeOut', delay: 0.05 }}
              />
            </svg>
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            className="col-start-1 row-start-1"
            {...swap}
            transition={reduceMotion ? { duration: 0.15 } : SWAP_SPRING}
          >
            <Copy className="size-3.5" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function CodeBlock({
  code,
  language = 'go',
  accent = '#0055ff',
  mode = 'auto',
  filename,
  showFrame = true,
  showHeader = true,
  showLineNumbers = true,
  showCopyButton = true,
  highlightLines,
  className,
  style,
  ...props
}: CodeBlockProps) {
  // don't crash on bad props
  const safeLanguage = typeof language === 'string' ? language : 'go';
  const pageMode = useSyncExternalStore(subscribeToPageMode, resolvePageMode, serverMode);
  const safeMode = mode === 'light' || mode === 'dark' ? mode : pageMode;
  const shell = ['bash', 'shell', 'sh'].includes(safeLanguage);
  const { colors, theme } = useMemo(
    () => buildTheme(accent, safeMode, shell),
    [accent, safeMode, shell],
  );
  const trimmed = useMemo(() => {
    const source = typeof code === 'string' ? code : String(code ?? '');
    return source
      .split('\n')
      .filter((_line, index, lines) => index >= lines.findIndex((value) => value.length > 0))
      .join('\n')
      .trimEnd();
  }, [code]);
  const highlighted = useMemo(
    () => new Set(Array.isArray(highlightLines) ? highlightLines : []),
    [highlightLines],
  );

  const cssVars = {
    '--cb-accent': colors.accent,
    '--cb-bg': colors.bg,
    '--cb-border': colors.border,
    '--cb-header-bg': colors.headerBg,
    '--cb-plain': colors.plain,
    '--cb-muted': colors.muted,
    '--cb-gutter': colors.gutter,
    '--cb-hover-wash': colors.hoverWash,
    '--cb-float-bg': colors.floatBg,
    '--cb-selection': colors.selection,
    '--cb-line-wash': colors.lineWash,
  } as React.CSSProperties;

  return (
    <div
      data-slot="code-block"
      className={cn(
        'group relative flex flex-col overflow-hidden text-left',
        showFrame && 'rounded-2xl border border-(--cb-border) bg-(--cb-bg)',
        className,
      )}
      style={{ ...cssVars, minWidth: 0, ...style }}
      {...props}
    >
      {showFrame && showHeader && (
        <div
          data-slot="code-block-header"
          className="flex h-10 shrink-0 items-center gap-3 border-b border-(--cb-border) bg-(--cb-header-bg) px-3.5 backdrop-blur-md"
        >
          {safeLanguage === 'go' && (
            <svg
              aria-hidden="true"
              className="shrink-0"
              height="16"
              viewBox="0 0 207 78"
              width="28"
              xmlns="http://www.w3.org/2000/svg"
            >
              <g fill="#00acd7" fillRule="evenodd">
                <path d="m16.2 24.1c-.4 0-.5-.2-.3-.5l2.1-2.7c.2-.3.7-.5 1.1-.5h35.7c.4 0 .5.3.3.6l-1.7 2.6c-.2.3-.7.6-1 .6z" />
                <path d="m1.1 33.3c-.4 0-.5-.2-.3-.5l2.1-2.7c.2-.3.7-.5 1.1-.5h45.6c.4 0 .6.3.5.6l-.8 2.4c-.1.4-.5.6-.9.6z" />
                <path d="m25.3 42.5c-.4 0-.5-.3-.3-.6l1.4-2.5c.2-.3.6-.6 1-.6h20c.4 0 .6.3.6.7l-.2 2.4c0 .4-.4.7-.7.7z" />
                <g transform="translate(55)">
                  <path d="m74.1 22.3c-6.3 1.6-10.6 2.8-16.8 4.4-1.5.4-1.6.5-2.9-1-1.5-1.7-2.6-2.8-4.7-3.8-6.3-3.1-12.4-2.2-18.1 1.5-6.8 4.4-10.3 10.9-10.2 19 .1 8 5.6 14.6 13.5 15.7 6.8.9 12.5-1.5 17-6.6.9-1.1 1.7-2.3 2.7-3.7-3.6 0-8.1 0-19.3 0-2.1 0-2.6-1.3-1.9-3 1.3-3.1 3.7-8.3 5.1-10.9.3-.6 1-1.6 2.5-1.6h36.4c-.2 2.7-.2 5.4-.6 8.1-1.1 7.2-3.8 13.8-8.2 19.6-7.2 9.5-16.6 15.4-28.5 17-9.8 1.3-18.9-.6-26.9-6.6-7.4-5.6-11.6-13-12.7-22.2-1.3-10.9 1.9-20.7 8.5-29.3 7.1-9.3 16.5-15.2 28-17.3 9.4-1.7 18.4-.6 26.5 4.9 5.3 3.5 9.1 8.3 11.6 14.1.6.9.2 1.4-1 1.7z" />
                  <path
                    d="m107.2 77.6c-9.1-.2-17.4-2.8-24.4-8.8-5.9-5.1-9.6-11.6-10.8-19.3-1.8-11.3 1.3-21.3 8.1-30.2 7.3-9.6 16.1-14.6 28-16.7 10.2-1.8 19.8-.8 28.5 5.1 7.9 5.4 12.8 12.7 14.1 22.3 1.7 13.5-2.2 24.5-11.5 33.9-6.6 6.7-14.7 10.9-24 12.8-2.7.5-5.4.6-8 .9zm23.8-40.4c-.1-1.3-.1-2.3-.3-3.3-1.8-9.9-10.9-15.5-20.4-13.3-9.3 2.1-15.3 8-17.5 17.4-1.8 7.8 2 15.7 9.2 18.9 5.5 2.4 11 2.1 16.3-.6 7.9-4.1 12.2-10.5 12.7-19.1z"
                    fillRule="nonzero"
                  />
                </g>
              </g>
            </svg>
          )}
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-(--cb-muted)">
            {filename ?? (safeLanguage === 'go' ? 'main.go' : safeLanguage)}
          </span>
          {showCopyButton && <CopyButton code={trimmed} />}
        </div>
      )}

      {!(showFrame && showHeader) && showCopyButton && <CopyButton code={trimmed} floating />}

      <section
        data-slot="code-block-viewport"
        aria-label={filename ?? `${safeLanguage} code`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: The scrollable code region needs keyboard access.
        tabIndex={0}
        className={cn(
          'min-h-0 flex-1 overflow-auto overscroll-contain outline-none selection:bg-(--cb-selection) focus-visible:ring-2 focus-visible:ring-(--cb-accent)/40 [scrollbar-width:thin] [scrollbar-color:var(--cb-border)_transparent]',
          showFrame && 'py-3',
        )}
      >
        <Highlight code={trimmed} language={safeLanguage} theme={theme}>
          {({ tokens, getLineProps, getTokenProps }) => {
            const gutterWidth = `${String(tokens.length).length}ch`;
            return (
              <pre
                data-slot="code-block-pre"
                className="m-0 w-max min-w-full font-mono text-[13px] leading-6 [tab-size:4]"
              >
                {tokens.map((line, i) => {
                  const lineProps = getLineProps({ line });
                  return (
                    <div
                      key={i}
                      {...lineProps}
                      className={cn(
                        'relative flex min-w-full',
                        showFrame && 'px-3.5',
                        highlighted.has(i + 1) && 'bg-(--cb-line-wash)',
                        lineProps.className,
                      )}
                    >
                      {showLineNumbers && (
                        <span
                          aria-hidden
                          className="mr-4 shrink-0 text-right text-(--cb-gutter) select-none"
                          style={{ width: gutterWidth }}
                        >
                          {i + 1}
                        </span>
                      )}
                      <span className="pr-3.5">
                        {line.map((token, key) => (
                          <span key={key} {...getTokenProps({ token })} />
                        ))}
                      </span>
                    </div>
                  );
                })}
              </pre>
            );
          }}
        </Highlight>
      </section>
    </div>
  );
}

export default CodeBlock;
