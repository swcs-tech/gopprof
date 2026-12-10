'use client';

import { AnimatePresence, motion, type Transition, useReducedMotion } from 'motion/react';
import type { ComponentProps, CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { Fragment, useId, useState } from 'react';

const cn = (...values: (string | false | undefined)[]) => values.filter(Boolean).join(' ');

const SEND: Transition = { type: 'spring', visualDuration: 0.42, bounce: 0.28 };
const SHIFT: Transition = { type: 'spring', visualDuration: 0.4, bounce: 0.1 };
const LEAVE: Transition = { duration: 0.16, ease: [0.4, 0, 1, 1] };
const INSTANT: Transition = { duration: 0 };

const QUESTION = '[data-slot="faq-question"]';
const KEY_STEPS: Record<string, (index: number, last: number) => number> = {
  ArrowDown: (index) => index + 1,
  ArrowUp: (index) => index - 1,
  Home: () => 0,
  End: (_, last) => last,
};

export type FaqItem = {
  id: string;
  question: string;
  answer: ReactNode;
};

function RareMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 263 252" fill="currentColor" className="size-5">
      <path d="M155.726 142.646C146.149 139.871 142.461 128.258 148.681 120.466L187.804 71.4521C197.894 58.8118 216.188 56.4448 229.162 66.1009L255.614 85.7874C261.744 90.3494 264.325 98.2844 262.053 105.58L251.408 139.759C246.55 155.357 230.105 164.2 214.415 159.653L155.726 142.646Z" />
      <path d="M143.404 115.886C137.806 124.137 125.622 124.056 120.132 115.732L85.6075 63.3779C76.7038 49.876 80.1057 31.7465 93.2985 22.3909L120.196 3.31712C126.428 -1.1029 134.773 -1.10601 141.009 3.30938L170.226 23.9958C183.559 33.4357 186.888 51.808 177.715 65.3256L143.404 115.886Z" />
      <path d="M115.051 118.12C121.167 125.995 117.326 137.557 107.713 140.206L47.2524 156.862C31.6599 161.158 15.4689 152.32 10.648 136.882L0.819439 105.408C-1.45817 98.1138 1.11742 90.1769 7.2438 85.6103L35.9463 64.2156C49.0442 54.4526 67.546 56.964 77.5674 69.8653L115.051 118.12Z" />
      <path d="M109.654 146.532C119.096 143.328 128.766 150.741 128.123 160.691L124.084 223.274C123.043 239.413 109.394 251.822 93.2286 251.327L60.2704 250.318C52.6329 250.085 45.9754 245.054 43.6643 237.771L32.8367 203.649C27.8957 188.078 36.3217 171.416 51.7915 166.166L109.654 146.532Z" />
      <path d="M133.079 159.806C132.95 149.836 142.988 142.93 152.253 146.616L210.525 169.796C225.553 175.774 233.137 192.589 227.67 207.811L216.526 238.844C213.944 246.035 207.102 250.813 199.461 250.76L163.663 250.513C147.327 250.401 134.085 237.238 133.872 220.903L133.079 159.806Z" />
    </svg>
  );
}

type BubbleProps = {
  item: FaqItem;
  ids: { question: string; answer: string };
  open: boolean;
  openId: string | null;
  reduced: boolean;
};

function Question({
  item,
  ids,
  open,
  openId,
  reduced,
  onToggle,
}: BubbleProps & { onToggle: () => void }) {
  return (
    <motion.button
      id={ids.question}
      type="button"
      data-slot="faq-question"
      aria-expanded={open}
      aria-controls={open ? ids.answer : undefined}
      onClick={onToggle}
      style={{
        transitionProperty: 'background-color, border-color, color',
        transitionDuration: '200ms',
        fontSize: '15px',
        lineHeight: 1.4,
      }}
      // every bubble re-measures when any answer opens, so the ones below slide
      layout="position"
      layoutDependency={openId}
      transition={reduced ? INSTANT : SHIFT}
      whileTap={reduced ? undefined : { scale: 0.97 }}
      className={`max-w-[85%] cursor-pointer self-start rounded-[18px] rounded-bl-[6px] border px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 ${open ? 'border-blue-200 bg-blue-50 dark:border-blue-400/30 dark:bg-blue-500/10' : 'border-transparent bg-neutral-100 dark:bg-neutral-800'} text-[15px] leading-[1.4] tracking-[-0.01em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50`}
    >
      {item.question}
    </motion.button>
  );
}

function Answer({ item, ids, open, openId, reduced, avatar }: BubbleProps & { avatar: ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {open && (
        <motion.div
          key="answer"
          data-slot="faq-answer"
          layout="position"
          layoutDependency={openId}
          initial={{ opacity: 0, scale: 0.6, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{
            opacity: 0,
            scale: 0.9,
            transition: reduced ? INSTANT : LEAVE,
          }}
          transition={reduced ? INSTANT : SEND}
          style={{ originX: 1, originY: 1 }}
          className="flex items-end justify-end gap-2"
        >
          <section
            id={ids.answer}
            aria-labelledby={ids.question}
            className="max-w-[85%] rounded-[18px] rounded-br-[6px] bg-[var(--faq-accent)] px-3.5 py-2.5 text-[15px] leading-[1.6] tracking-[-0.01em] text-white"
          >
            {item.answer}
          </section>
          {avatar != null && (
            <span
              aria-hidden
              className="flex h-9 w-6 shrink-0 items-end justify-center text-[var(--faq-accent)] [&>img]:size-full [&>img]:object-contain"
            >
              {avatar}
            </span>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export type FaqProps = Omit<ComponentProps<'div'>, 'defaultValue'> & {
  items: FaqItem[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  accent?: string;
  avatar?: ReactNode;
};

export function Faq({
  items,
  value,
  defaultValue = null,
  onValueChange,
  accent = '#FC4C01',
  avatar = <RareMark />,
  className,
  style,
  ...props
}: FaqProps) {
  const reduced = useReducedMotion() ?? false;
  const uid = useId();
  const [own, setOwn] = useState(defaultValue);
  const openId = value === undefined ? own : value;

  const toggle = (id: string) => {
    const next = openId === id ? null : id;
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEPS[event.key];
    const target = event.target as HTMLElement;
    if (!step || !target.matches(QUESTION)) return;

    const questions = [...event.currentTarget.querySelectorAll<HTMLElement>(QUESTION)];
    const next = step(questions.indexOf(target), questions.length - 1);
    event.preventDefault();
    questions[(next + questions.length) % questions.length]?.focus();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Handles arrow keys bubbling from FAQ buttons.
    <div
      data-slot="faq"
      onKeyDown={onKeyDown}
      style={{ '--faq-accent': accent, ...style } as CSSProperties}
      className={cn('relative flex w-full flex-col gap-2.5', className)}
      {...props}
    >
      {items.map((item) => {
        const bubble = {
          item,
          ids: {
            question: `${uid}-${item.id}-question`,
            answer: `${uid}-${item.id}-answer`,
          },
          open: openId === item.id,
          openId,
          reduced,
        };

        return (
          <Fragment key={item.id}>
            <Question {...bubble} onToggle={() => toggle(item.id)} />
            <Answer {...bubble} avatar={avatar} />
          </Fragment>
        );
      })}
    </div>
  );
}

export default Faq;
const questions = [
  {
    question: 'Does my code run in the browser?',
    answer:
      'The runner compiles and executes Go on your machine. You can open an existing trace in the browser without starting the runner.',
  },
  {
    question: 'Can I use this with my own code?',
    answer:
      'Yes. Run the CLI in your repository, or open a Go trace or pprof file you already have.',
  },
  {
    question: 'What can I learn beyond concurrency?',
    answer:
      'Inspect CPU and heap profiles, run the race detector, or see which variables the compiler moves to the heap.',
  },
];

export function LandingFAQ() {
  return (
    <section className="landing-section landing-faq" aria-labelledby="faq-title">
      <div className="faq-layout">
        <h2 id="faq-title">Before you start</h2>
        <Faq
          items={questions.map((item) => ({ ...item, id: item.question }))}
          accent="#0055ff"
          avatar={<img src="/landing/stovepipe-hat.svg" alt="" width={24} height={36} />}
        />
      </div>
    </section>
  );
}
