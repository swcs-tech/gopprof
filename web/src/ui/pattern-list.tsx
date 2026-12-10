import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Lab } from '../model';

const corner = 6;
const travel = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.7 };

function Rail({
  y,
  from = 0,
  preview = false,
  instant = false,
}: {
  y: number | null;
  from?: number;
  preview?: boolean;
  instant?: boolean;
}) {
  const transition = instant ? { duration: 0 } : travel;
  return (
    <motion.span
      className={`pattern-rail${preview ? ' preview' : ''}`}
      animate={{ opacity: y === null ? 0 : 1 }}
      transition={{ duration: instant ? 0 : 0.2 }}
      aria-hidden="true"
    >
      <motion.span
        className="pattern-rail-stem"
        animate={{ top: from, height: Math.max(0, (y ?? 0) - corner - from) }}
        transition={transition}
      />
      <motion.svg
        width="12"
        height="7"
        viewBox="0 0 12 7"
        animate={{ top: (y ?? 0) - corner }}
        transition={transition}
      >
        <path d="M0.5 0a6 6 0 0 0 6 6H12" fill="none" stroke="currentColor" strokeDasharray="2 2" />
      </motion.svg>
    </motion.span>
  );
}

export function PatternList({
  items,
  selected,
  onSelect,
}: {
  items: Lab[];
  selected?: string;
  onSelect: (lab: Lab) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [centers, setCenters] = useState<number[]>([]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const reduced = useReducedMotion();
  // biome-ignore lint/correctness/useExhaustiveDependencies: Remeasure when the rendered items change.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () =>
      setCenters(
        Array.from(element.querySelectorAll<HTMLButtonElement>('button')).map(
          (row) => row.offsetTop + row.offsetHeight / 2,
        ),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [items]);
  const activeY = centers[items.findIndex((item) => item.id === selected)] ?? null;
  const hoverY =
    hovered !== selected ? (centers[items.findIndex((item) => item.id === hovered)] ?? null) : null;
  const from =
    activeY !== null && hoverY !== null && hoverY <= activeY
      ? Math.max(0, hoverY - corner)
      : (activeY ?? 0);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: The container only clears decorative hover feedback.
    <div className="pattern-list" ref={list} onMouseLeave={() => setHovered(null)}>
      <Rail y={hoverY} from={from} preview instant={!!reduced || keyboard} />
      <Rail y={activeY} instant={!!reduced || keyboard} />
      {items.map((item) => (
        <button
          type="button"
          key={item.id}
          className={`pattern-link${item.id === selected ? ' selected' : ''}`}
          aria-pressed={item.id === selected}
          onClick={() => onSelect(item)}
          onMouseEnter={() => {
            setKeyboard(false);
            setHovered(item.id);
          }}
          onKeyDown={() => setKeyboard(true)}
          onFocus={() => setHovered(item.id)}
          onBlur={() => setHovered(null)}
        >
          {item.title}
        </button>
      ))}
    </div>
  );
}
