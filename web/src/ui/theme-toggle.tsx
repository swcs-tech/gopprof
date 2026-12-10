/*
 * Theme toggle from Rare UI, https://rareui.com
 * Copyright (c) 2026 Swami Malode. MIT + Commons Clause + Attribution.
 * Adapted: the contrast icon turns with a spring when the theme changes.
 */
import { motion, useReducedMotion } from 'motion/react';
import { useTheme } from 'next-themes';
import { cn } from '../lib/utils';

const ContrastIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-5"
    aria-hidden="true"
  >
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
    <path d="M12 3l0 18" />
    <path d="M12 9l4.65 -4.65" />
    <path d="M12 14.3l7.37 -7.37" />
    <path d="M12 19.6l8.85 -8.85" />
  </svg>
);

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const reduce = useReducedMotion();
  const dark = resolvedTheme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn(
        'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-foreground/80 hover:bg-muted hover:text-foreground motion-safe:transition-[background-color,color,scale] motion-safe:duration-150 motion-safe:active:scale-[0.97]',
        className,
      )}
    >
      <motion.span
        className="grid place-items-center"
        initial={false}
        animate={{ rotate: dark ? 180 : 0 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', duration: 0.4, bounce: 0 }}
      >
        <ContrastIcon />
      </motion.span>
    </button>
  );
}
