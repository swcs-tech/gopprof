import { useInView } from 'motion/react';
import { type ReactNode, useRef } from 'react';
import { Link } from 'react-router';

// Shared vocabulary for the line drawings: one accent ink, a soft line color and a tint.
export const ink = 'var(--color-diagram-ink)';
export const line = 'var(--color-diagram-line)';
export const fill = 'var(--color-diagram-fill)';
export const node = { fill: 'var(--color-background)', stroke: ink, strokeWidth: 1.5 };
export const pin = (x: number, y: number) => (
  <rect
    x={x - 3}
    y={y - 3}
    width="6"
    height="6"
    rx="1.5"
    fill="var(--color-background)"
    stroke={ink}
    strokeWidth="1.2"
  />
);

export type Diagram = { name: string; copy: string; art: ReactNode; to?: string };

// Entering content rises out of a light blur; the card surfaces never fade, so the grid stays solid.
const enter =
  'motion-safe:transition-[opacity,transform,filter] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:group-data-[seen=false]/grid:translate-y-1.5 motion-safe:group-data-[seen=false]/grid:opacity-0 motion-safe:group-data-[seen=false]/grid:blur-[2px]';

// Cards in one bordered grid, each with a drawing on a faint grid above its text.
export function DiagramGrid({ items, className }: { items: Diagram[]; className: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const seen = useInView(ref, { once: true, margin: '-80px' });
  const span = items.length % 2 ? 'sm:last:col-span-2 lg:last:col-span-1' : '';
  return (
    <ul
      ref={ref}
      data-seen={seen}
      className={`group/grid m-0 grid list-none gap-px overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-200 dark:bg-neutral-800 p-0 ${className}`}
    >
      {items.map(({ name, copy, art, to }, index) => {
        const delay = index * 60;
        const body = (
          <>
            <svg
              viewBox="0 0 240 118"
              aria-hidden="true"
              className="block h-auto max-h-32 w-full border-b border-neutral-200 dark:border-neutral-800 bg-[#fbfcff] bg-[linear-gradient(#eef2f9_1px,transparent_1px),linear-gradient(90deg,#eef2f9_1px,transparent_1px)] bg-size-[14px_14px] dark:bg-[#0c1018] dark:bg-none sm:max-h-none"
            >
              <g className={enter} style={{ transitionDelay: `${delay}ms` }}>
                <g className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out group-hover:-translate-y-[3px]">
                  {art}
                </g>
              </g>
            </svg>
            <span className={`block p-5 ${enter}`} style={{ transitionDelay: `${delay + 80}ms` }}>
              <span className="block text-[14px] font-medium text-neutral-900 dark:text-neutral-100 motion-safe:transition-colors motion-safe:duration-150 group-hover:text-blue-700 dark:group-hover:text-blue-300">
                {name}
              </span>
              <span className="mt-1 block text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                {copy}
              </span>
            </span>
          </>
        );
        return (
          <li key={name} className={`bg-white dark:bg-[#0f0f0f] ${span}`}>
            {to ? (
              <Link to={to} className="group block h-full no-underline">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
