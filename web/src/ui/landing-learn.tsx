import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router';
import { type Diagram, DiagramGrid, fill, ink, line, node, pin } from './diagram';
import { DitherField } from './dither-field';

const lane = (y: number) => (
  <line key={y} x1="40" x2="208" y1={y} y2={y} stroke={line} strokeDasharray="3 4" />
);
const bar = (x: number, y: number, width: number, faded = false) => (
  <rect x={x} y={y - 6} width={width} height="12" rx="4" fill={ink} opacity={faded ? 0.35 : 1} />
);
const arrow = (x: number, y: number) => (
  <path
    d={`m${x - 6} ${y - 5} 6 5-6 5`}
    stroke={ink}
    strokeWidth="1.5"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

// Constant motion uses linear easing; both helpers stay still for reduced-motion users.
const march = 'motion-safe:animate-[diagram-march_2.4s_linear_infinite]';
const travel = (path: string, begin = 0, extra?: { keyPoints: string; keyTimes: string }) => (
  <circle
    r="3.5"
    fill={ink}
    stroke="var(--color-background)"
    strokeWidth="1.5"
    className="motion-reduce:hidden"
  >
    <animateMotion
      path={path}
      dur="4.8s"
      begin={`${begin}s`}
      repeatCount="indefinite"
      calcMode="linear"
      {...extra}
    />
  </circle>
);

const labs: Diagram[] = [
  {
    name: 'Goroutines',
    copy: 'Does main wait for goroutines automatically?',
    to: '/labs/goroutines',
    art: (
      <>
        {[30, 60, 90].map(lane)}
        {bar(40, 30, 96)}
        <path
          d="M70 30 C 84 30, 80 60, 94 60 M70 30 C 84 30, 80 90, 94 90"
          stroke={line}
          strokeWidth="1.5"
          fill="none"
        />
        {bar(94, 60, 104, true)}
        {bar(94, 90, 80, true)}
        {travel('M70 30 C 84 30, 80 60, 94 60 H198')}
        {travel('M70 30 C 84 30, 80 90, 94 90 H174', 1.6)}
        <line
          x1="136"
          x2="136"
          y1="16"
          y2="104"
          stroke={ink}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        {pin(136, 16)}
      </>
    ),
  },
  {
    name: 'Unbuffered Channels',
    copy: 'What must happen before an unbuffered send completes?',
    to: '/labs/unbuffered',
    art: (
      <>
        <path
          d="M84 59 H156"
          stroke={ink}
          strokeWidth="1.5"
          strokeDasharray="4 4"
          fill="none"
          className={march}
        />
        <rect x="44" y="39" width="40" height="40" rx="10" {...node} />
        <rect x="156" y="39" width="40" height="40" rx="10" {...node} />
        {pin(84, 59)}
        {pin(156, 59)}
        <path d="M58 59 h12 M64 53 v12" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M170 59 h12" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="120" cy="59" r="9" fill={fill} stroke={ink} strokeWidth="1.5" />
        {travel('M84 59 H156', 0, { keyPoints: '0;0.5;0.5;1', keyTimes: '0;0.35;0.65;1' })}
      </>
    ),
  },
  {
    name: 'Worker Pool',
    copy: 'Who closes results?',
    to: '/labs/worker-pool',
    art: (
      <>
        {[28, 59, 90].map((y) => (
          <path
            key={y}
            d={`M92 59 C 112 59, 108 ${y}, 128 ${y}`}
            stroke={line}
            strokeWidth="1.5"
            fill="none"
          />
        ))}
        <rect x="40" y="27" width="52" height="64" rx="8" {...node} stroke={line} />
        {[37, 53, 69].map((y) => (
          <rect key={y} x="49" y={y} width="34" height="10" rx="3" fill={fill} stroke={line} />
        ))}
        {pin(92, 59)}
        {[28, 59, 90].map((y, index) => (
          <g key={y}>
            {travel(`M92 59 C 112 59, 108 ${y}, 128 ${y}`, index * 1.6)}
            <rect x="128" y={y - 11} width="22" height="22" rx="6" {...node} />
            <rect x="133" y={y - 2} width="12" height="4" rx="2" fill={ink} />
            <path d={`M150 ${y} H180`} stroke={line} strokeWidth="1.5" />
          </g>
        ))}
        <rect
          x="180"
          y="40"
          width="22"
          height="38"
          rx="6"
          fill={fill}
          stroke={ink}
          strokeWidth="1.5"
        />
        {arrow(178, 59)}
      </>
    ),
  },
  {
    name: 'Cancellation',
    copy: 'Does cancel wait for the worker?',
    to: '/labs/cancellation',
    art: (
      <>
        {[42, 76].map(lane)}
        {bar(40, 42, 84)}
        {bar(40, 76, 112, true)}
        <line x1="124" x2="124" y1="22" y2="96" stroke={ink} strokeWidth="1.5" />
        <circle cx="124" cy="20" r="9" {...node} />
        <path d="m120 16 8 8m0-8-8 8" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <path
          d="M152 76 H208"
          stroke={ink}
          strokeWidth="2"
          strokeDasharray="4 4"
          opacity="0.5"
          className={march}
        />
      </>
    ),
  },
  {
    name: 'Deadlock',
    copy: 'Does a timeout prove deadlock?',
    to: '/labs/deadlock',
    art: (
      <>
        <path
          d="M84 48 C 104 24, 136 24, 156 48"
          stroke={ink}
          strokeWidth="1.5"
          strokeDasharray="4 4"
          fill="none"
          className={march}
        />
        <path
          d="M156 70 C 136 94, 104 94, 84 70"
          stroke={ink}
          strokeWidth="1.5"
          strokeDasharray="4 4"
          fill="none"
          className={march}
        />
        <path
          d="m150 42 6 6-8 2"
          stroke={ink}
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="m90 76-6-6 8-2"
          stroke={ink}
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="44" y="39" width="40" height="40" rx="10" {...node} />
        <rect x="156" y="39" width="40" height="40" rx="10" {...node} />
        <rect x="57" y="56" width="14" height="11" rx="2" fill={ink} />
        <path d="M60 56v-3a4 4 0 0 1 8 0v3" stroke={ink} strokeWidth="1.5" fill="none" />
        <rect x="169" y="56" width="14" height="11" rx="2" fill={ink} />
        <path d="M172 56v-3a4 4 0 0 1 8 0v3" stroke={ink} strokeWidth="1.5" fill="none" />
      </>
    ),
  },
  {
    name: 'Goroutine Leak',
    copy: 'Does a waiting goroutine prove a leak?',
    to: '/labs/goroutine-leak',
    art: (
      <>
        <defs>
          <linearGradient id="leak-fade" x1="0" x2="1">
            <stop offset="0" stopColor={ink} />
            <stop offset="1" stopColor={ink} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[42, 76].map(lane)}
        {bar(40, 42, 120)}
        {bar(40, 76, 52)}
        <path
          d="M92 76 H228"
          stroke="url(#leak-fade)"
          strokeWidth="2"
          strokeDasharray="4 4"
          className={march}
        />
        <line
          x1="168"
          x2="168"
          y1="22"
          y2="98"
          stroke={ink}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        {pin(168, 22)}
      </>
    ),
  },
];

export function LandingLearn() {
  return (
    <section className="landing-section" id="learn" aria-labelledby="learn-title">
      <div className="relative overflow-hidden rounded-3xl px-3 py-10 sm:p-12 lg:px-16 lg:py-16">
        <DitherField />
        <div className="relative rounded-2xl bg-white p-5 shadow-[0_8px_30px_#1d4ed81f] sm:p-10 dark:bg-[#0f0f0f] dark:shadow-none dark:ring-1 dark:ring-white/10">
          <p className="landing-kicker">Learn Go concurrency</p>
          <h2 id="learn-title" className="mb-3! text-balance">
            Predict it, run it, then read the trace.
          </h2>
          <p className="mb-8! max-w-xl">
            46 labs, from goroutines to leaks. Each asks one question, then answers it with a real
            execution trace.
          </p>
          <DiagramGrid items={labs} className="sm:grid-cols-2 lg:grid-cols-3" />
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            <Link className="landing-text-link" to="/lab/learn">
              All 46 labs <ArrowUpRight size={15} />
            </Link>
            <Link className="landing-text-link" to="/lab/challenges">
              Go challenges and Gossip Glomers <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
