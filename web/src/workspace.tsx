import '@fontsource-variable/inter';
import { Collapsible } from '@base-ui/react/collapsible';
import { Dialog } from '@base-ui/react/dialog';
import { Menu as DropdownMenu } from '@base-ui/react/menu';
import { NumberField } from '@base-ui/react/number-field';
import { Select } from '@base-ui/react/select';
import { Tooltip } from '@base-ui/react/tooltip';
import { go } from '@codemirror/lang-go';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import CodeMirror from '@uiw/react-codemirror';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Cloud,
  Download,
  FileCode2,
  FlaskConical,
  GitBranch,
  House,
  Layers,
  Loader2,
  MemoryStick,
  Menu,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  Search,
  Settings2,
  Square,
  Terminal,
  Unplug,
  Upload,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { Challenges } from './challenges';
import { Flamegraph, packageColor } from './flamegraph';
import type { Event, Lab, Profile, Report, Segment } from './model';
import { importJSON, modes, ns, saveFile, waitingTime } from './model';
import { applyMeta, labMeta } from './route-meta';
import { hostedModes, ToolEvidence, toolHelp } from './tooling';
import { CopyButton } from './ui/code-block';
import { animateFeedback, MotionPresence } from './ui/feedback-motion';
import { PatternList } from './ui/pattern-list';
import { ThemeToggle } from './ui/theme-toggle';
import { readWorkerPoolPair, WorkerPoolComparison } from './worker-pool-comparison';
import './style.css';

const categoryIcons: Record<string, typeof Layers> = {
  Foundations: Boxes,
  Channels: GitBranch,
  'Core Patterns': Layers,
  Synchronization: Unplug,
  Advanced: Braces,
  Runtime: MemoryStick,
  'Failure Modes': Activity,
  'Advanced Channels': GitBranch,
  Resilience: Monitor,
  'Distributed Workflows': Cloud,
  'Go Design Patterns': Boxes,
};

const waterfallColors: Record<string, string> = {
  Running: '#2563eb',
  Runnable: '#b45309',
  Waiting: '#0f766e',
  Syscall: '#7c3aed',
};
const waterfallColor = (state: string) => waterfallColors[state] ?? '#cbd5e1';
const goroutineColor = (id: number) => `hsl(${(id * 47) % 360} 55% 42%)`;
const laneLabel = 104;
const shortName = (name: string) => {
  const base = name.split('/').at(-1) ?? name;
  return base.startsWith('main.') ? base.slice(5) : base;
};
const laneStyle = { '--lane-label': `${laneLabel}px` } as React.CSSProperties;
const waitColors: Record<string, string> = {
  'chan receive': '#0f766e',
  'chan send': '#059669',
  select: '#4f46e5',
  sleep: '#64748b',
  sync: '#db2777',
  network: '#0891b2',
  preempted: '#ca8a04',
  'system goroutine wait': '#94a3b8',
};
const waitColor = (reason = '') => {
  let hash = 0;
  for (const char of reason) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  if (!reason) return waterfallColor('Waiting');
  return waitColors[reason] ?? `hsl(${hash % 360} 50% 38%)`;
};

const labFeedbackStyles = `
@media (min-width: 851px) {
  .app-shell .sidebar { overflow-x: hidden; }
  .app-shell .nav-item .sidebar-label { white-space: nowrap; }
  .app-shell .sidebar[data-collapsed="true"] .nav-item .sidebar-label { opacity: 0; pointer-events: none; }
}
@media (min-width: 851px) and (prefers-reduced-motion: no-preference) {
  .app-shell .sidebar { transition: width 300ms cubic-bezier(.32,.72,0,1), padding 300ms cubic-bezier(.32,.72,0,1); }
  .app-shell .main-shell { transition: width 300ms cubic-bezier(.32,.72,0,1), margin-left 300ms cubic-bezier(.32,.72,0,1); }
  .app-shell .nav-item .sidebar-label { transition: opacity 200ms ease; }
}
.app-shell .sidebar .nav-item.active > svg, .app-shell .category-toggle[aria-expanded=true] > svg:first-child { color: #0055ff; }
@media (prefers-reduced-motion: no-preference) {
  .pattern-folder {
    height: var(--collapsible-panel-height);
    overflow: hidden;
    transition: height 300ms cubic-bezier(.32,.72,0,1), opacity 200ms ease;
  }
  .pattern-folder[data-starting-style], .pattern-folder[data-ending-style] { height: 0; opacity: 0; }
}
.app-shell .profile-table td:first-child { padding-bottom: 12px; }
.app-shell .profile-table i { top: auto; bottom: 4px; height: 4px; border-radius: 4px; background: #5788fa; }
.app-shell .compact-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 16px 0; }
.app-shell .compact-actions .button { min-height: 32px; padding: 5px 10px !important; border-radius: 6px !important; font-size: 12px !important; gap: 6px !important; box-shadow: 0 1px 2px #0f172a08 !important; }
.app-shell .compiler-function { display: flex; align-items: center; gap: 8px; width: 100%; font-size: 12px; color: var(--lab-ink-4); margin-top: 4px; }
.app-shell .compiler-function input { width: 160px; min-width: 0; height: 32px; padding: 5px 8px; font: 12px var(--font-mono); }
.app-shell .compiler-output { max-width: 100%; max-height: none; min-height: 120px; margin-top: 12px; padding: 12px; white-space: pre; overflow: auto; overflow-wrap: normal; word-break: normal; font: 11px/1.7 var(--font-mono); tab-size: 4; border: 1px solid var(--lab-line); border-radius: 6px; background: var(--lab-surface-code); color: var(--lab-ink-2); }
.app-shell .compiler-output:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }

.app-shell { --font-sans: 'Inter Variable', sans-serif; font-family: var(--font-sans); }
.app-shell .run-experiment-action { width: 220px; max-width: 100%; justify-content: center; }
.app-shell .run-experiment-action.stop { border: 1px solid var(--lab-line-blue-strong); background: var(--lab-surface-blue-strong); color: var(--lab-blue-ink); box-shadow: 0 1px 2px #0f172a0a; }
@container (max-width: 400px) { .app-shell .trace-transport output { flex-basis: 100%; text-align: right; } }
.app-shell .trace-transport { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; width: 100%; }
.app-shell .trace-transport button { min-height: 36px; }
.app-shell .trace-transport .transport-step { display: grid; place-items: center; width: 36px; border: 1px solid var(--lab-line-strong); border-radius: 6px; background: var(--color-background); color: var(--lab-ink-3); }
.app-shell .trace-transport button:disabled { opacity: .4; cursor: default; }
.app-shell .trace-position { display: flex; align-items: center; gap: 6px; margin-left: auto; color: var(--lab-ink-4); font-size: 12px; }
.app-shell .trace-position input { width: 86px; height: 36px; padding: 6px 8px; border: 1px solid var(--lab-line-strong); border-radius: 6px; background: var(--color-background); color: var(--lab-ink); font: 12px var(--font-mono); text-align: right; }
.app-shell .trace-progress { width: 100%; height: 3px; border: 0; border-radius: 2px; overflow: hidden; background: var(--lab-line-slate); }
.app-shell .trace-progress::-webkit-progress-bar { background: var(--lab-line-slate); }
.app-shell .trace-progress::-webkit-progress-value { background: #2563eb; }
.app-shell .trace-progress::-moz-progress-bar { background: #2563eb; }
.app-shell .trace-transport button:focus-visible, .app-shell .trace-position input:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
@media (hover: hover) { .app-shell .trace-transport button:not(:disabled):hover { background: var(--lab-surface-blue-strong); border-color: #93c5fd; } }

.app-shell .source-pane > .cm-theme { min-width: 0; max-width: 100%; }
.app-shell .source-pane .cm-editor { min-width: 0; min-height: 0; max-width: 100%; max-height: 100%; }
.app-shell .source-pane .cm-scroller { min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: auto; }

.app-shell .observation-pane[data-has-results="true"] .memory-intro-icon,
.app-shell .observation-pane[data-has-results="true"] .section-intro > p,
.app-shell .observation-pane[data-has-results="true"] .timeline-guide > p { display: none; }
.app-shell .observation-pane[data-has-results="true"] .section-intro { margin-bottom: 16px !important; text-align: left; max-width: none; }
.app-shell .observation-pane[data-has-results="true"] .section-intro h2 { font-size: 18px !important; margin-bottom: 0 !important; }
.app-shell .result-table-scroll { position: relative; isolation: isolate; overflow: auto; max-height: 360px; border: 1px solid var(--lab-line); border-radius: 8px; margin-bottom: 20px; }
.app-shell .view-content table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 13px; line-height: 1.5; }
.app-shell .view-content table th { background: var(--lab-surface); color: var(--lab-ink-3); font-size: 12px; font-weight: 500; padding: 12px; border-bottom: 1px solid var(--lab-line); }
.app-shell .view-content table td { padding: 12px; color: var(--lab-ink-2); border-bottom: 1px solid var(--lab-surface-hover); vertical-align: top; }
.app-shell .view-content table td:not(:first-child) { font-variant-numeric: tabular-nums; }
.app-shell .view-content table tbody tr:last-child td { border-bottom: 0; }
.app-shell .result-table-scroll thead { position: sticky; top: 0; z-index: 5; background: var(--lab-surface); }
.app-shell .gmp-table { min-width: 340px; }
.app-shell .gmp-table :is(th,td):nth-child(2), .app-shell .gmp-table :is(th,td):nth-child(3) { text-align: right; }
.app-shell .gmp-table tr[data-selected="true"] td { background: var(--lab-surface-blue-strong); }
.app-shell .gmp-table td:last-child { overflow-wrap: anywhere; max-width: 180px; }
.app-shell .stats-grid { grid-template-columns: repeat(auto-fit,minmax(min(100%,140px),1fr)); }
.app-shell .stats-grid .metric { min-width: 0; }
.app-shell .stats-grid .metric strong { overflow-wrap: anywhere; }
.app-shell .metric-chart { height: 120px; padding: 12px 8px 0; border: 1px solid var(--lab-line-blue); border-radius: 8px; background: var(--lab-surface-blue); overflow-x: auto; gap: 3px; }
.app-shell .metric-chart button { background: linear-gradient(#3b82f6, #60a5fa); border-radius: 4px 4px 0 0; min-width: 4px; max-width: none; flex: 1 0 4px; }
.app-shell .metric-chart button[aria-pressed="true"] { background: #1e40af; box-shadow: inset 0 0 0 1px var(--lab-navy); }
.app-shell .metric-chart button:focus-visible { outline: 2px solid #1e40af; outline-offset: 2px; }
@media (hover: hover) { .app-shell .metric-chart button:hover { background: #2563eb; } }


.app-shell .trace-toolbar { flex-wrap: wrap; gap: 12px; }
.app-shell .trace-toolbar > input { flex: 1 1 160px; min-width: 120px; min-height: 36px; font-size: 13px; }
.app-shell .timeline-guide { margin-bottom: 18px; }
.app-shell .timeline-guide h3 { margin: 0 0 6px; font-size: 18px; font-weight: 500; color: var(--color-foreground); }
.app-shell .timeline-guide p, .app-shell .interval-detail p { margin: 0; font-size: 13px; line-height: 1.65; color: var(--color-secondary-foreground); }
.app-shell .interval-detail { margin-top: 12px; padding: 12px; border: 1px solid var(--lab-line-blue); border-radius: 8px; background: var(--lab-surface-blue); }
.app-shell .interval-detail strong { display: block; margin-bottom: 4px; font-size: 13px; font-weight: 500; }
.app-shell .timeline-footer { padding: 12px 0; border: 0; border-top: 1px solid var(--lab-line-slate); border-radius: 0; background: var(--color-background); gap: 12px; }
.app-shell .timeline-footer output { font-family: var(--font-mono); font-size: 11px; white-space: nowrap; }
.app-shell .timeline-footer .legend { font-size: 12px; color: var(--lab-ink-3); }
.app-shell .timeline-footer .legend i { width: 7px; height: 7px; border-radius: 50%; }
.app-shell .chart-summary { gap: 8px; border: 0; grid-template-columns: repeat(2,minmax(0,1fr)); }
.app-shell .chart-summary .metric { padding: 16px; border: 0; border-radius: 12px; background: var(--lab-surface-card); min-width: 0; }
.app-shell .chart-summary .metric small { font-family: var(--font-sans); text-transform: none; letter-spacing: 0; color: var(--lab-ink-4); font-size: 12px; }
.app-shell .chart-summary .metric strong { font-family: var(--font-sans); font-size: 19px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--lab-ink); }
.app-shell .chart-notes { margin: 12px 0; font-size: 12px; line-height: 1.6; color: var(--lab-ink-4); }
.app-shell .chart-notes summary { cursor: pointer; color: var(--lab-ink-3); }
.app-shell .chart-notes p { margin-top: 6px; }
.app-shell .memory-series { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.app-shell .memory-series > span { display: grid; grid-template-columns: 16px minmax(0,1fr); align-content: start; gap: 5px 7px; padding: 12px 0; border-bottom: 1px solid var(--lab-line-slate); }
.app-shell .memory-series > span strong { grid-column: 2; color: var(--lab-ink); font: 500 18px var(--font-sans); font-variant-numeric: tabular-nums; }
.app-shell .memory-axis { position: relative; margin: 24px 8px 0 48px; }
.app-shell .memory-axis-label { position: absolute; right: calc(100% + 10px); font-size: 10px; color: var(--lab-ink-4); white-space: nowrap; transform: translateY(-50%); }
.app-shell .memory-axis-label:first-child { top: 0; }
.app-shell .memory-axis-label:nth-child(2) { top: 50%; }
.app-shell .memory-axis-label:nth-child(3) { top: 100%; }
.app-shell .memory-plot { margin: 0; }
.app-shell .memory-time { margin: 10px 8px 0 48px; }
.app-shell .memory-reading { font-variant-numeric: tabular-nums; }

.app-shell .trace-toolbar .live-label { font-family: var(--font-sans); font-size: 12px; letter-spacing: 0; color: var(--lab-ink-3); }
.app-shell .timeline-footer .legend { flex-basis: 100%; gap: 12px; }

.app-shell .waterfall { --ease-out: cubic-bezier(0.23, 1, 0.32, 1); overflow: auto; max-height: 420px; border: 1px solid var(--lab-line); border-radius: 10px; background: var(--color-background); box-shadow: 0 1px 2px #0f172a0a; }
.app-shell .waterfall-line { display: grid; grid-template-columns: var(--lane-label) minmax(0,1fr); min-height: 28px; align-items: center; }
.app-shell .waterfall-axis { position: sticky; top: 0; z-index: 4; background: var(--lab-surface-axis); min-height: 30px; border-bottom: 1px solid var(--lab-line-soft); }
.app-shell .waterfall-label { position: sticky; left: 0; z-index: 3; height: 100%; display: flex; align-items: center; gap: 5px; padding: 0 8px; background: var(--color-background); border-right: 1px solid var(--lab-line-soft); overflow: hidden; }
.app-shell .waterfall-label strong { flex-shrink: 0; font: 500 11px var(--font-mono); color: var(--lab-ink); }
.app-shell .waterfall-label small { font-size: 10px; line-height: 1.5; color: #94a3b8; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.app-shell button.waterfall-label { width: 100%; text-align: left; cursor: pointer; border: 0; border-right: 1px solid var(--lab-line-soft); }
.app-shell button.waterfall-label:focus-visible { outline: 2px solid #2563eb; outline-offset: -2px; }
.app-shell .waterfall-axis .waterfall-label { background: var(--lab-surface-axis); font-size: 11px; color: var(--lab-ink-4); }
.app-shell .waterfall-line[data-selected="true"] .waterfall-label { background: var(--lab-surface-blue-strong); }
.app-shell .waterfall-track { position: relative; height: 28px; margin-right: 12px; background: repeating-linear-gradient(90deg,var(--lab-surface-muted) 0,var(--lab-surface-muted) 1px,transparent 1px,transparent 25%); }
.app-shell .waterfall-track .segment { top: 5px; height: 18px; min-width: 1px; opacity: 0.9; border-radius: 4px; box-shadow: inset 0 1px 0 #ffffff33, inset 0 0 0 1px #0f172a14; overflow: hidden; padding: 0; text-indent: 4px; color: #fff; font: 500 10px/18px var(--font-sans); text-align: left; white-space: nowrap; font-variant-numeric: tabular-nums; text-shadow: 0 1px 1px #0f172a33; }
.app-shell .waterfall-track .segment.chosen { outline: 2px solid var(--lab-navy); outline-offset: 1px; z-index: 2; }
.app-shell .waterfall-track .segment { container-type: inline-size; }
@container (max-width: 36px) { .app-shell .segment-label { visibility: hidden; } }
.app-shell .waterfall-track .segment:focus-visible { outline: 2px solid var(--lab-navy); outline-offset: 2px; }
.app-shell .waterfall-ticks { position: relative; height: 30px; margin-right: 12px; }
.app-shell .waterfall-ticks small { position: absolute; top: 8px; font-size: 10px; color: #94a3b8; font-variant-numeric: tabular-nums; white-space: nowrap; overflow-wrap: normal; }
.app-shell .waterfall-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 12px 0; }
.app-shell .waterfall-controls button { min-height: 32px; }
.app-shell .zoom-group { display: inline-flex; align-items: center; min-width: 0; margin: 0; padding: 2px; border: 1px solid var(--lab-line); border-radius: 9px; background: var(--color-background); box-shadow: 0 1px 2px #0f172a0a; }
.app-shell .zoom-group button { min-height: 28px; min-width: 28px; padding: 0 8px; border: 0; border-radius: 7px; background: none; color: var(--lab-ink-2); font-size: 12px; transition: transform 140ms var(--ease-out, ease-out), background-color 140ms ease; }
.app-shell .zoom-group button:disabled { color: var(--lab-line-strongest); }
.app-shell .zoom-group output { min-width: 32px; font-size: 12px; text-align: center; color: var(--lab-ink); font-variant-numeric: tabular-nums; }
.app-shell .zoom-group .zoom-reset { margin-left: 2px; border-left: 1px solid var(--lab-line-soft); border-radius: 0 7px 7px 0; }
.app-shell .zoom-group { --ease-out: cubic-bezier(0.23, 1, 0.32, 1); }
@media (prefers-reduced-motion: no-preference) { .app-shell .zoom-group button:not(:disabled):active { transform: scale(0.97); } }
@media (hover: hover) and (pointer: fine) { .app-shell .zoom-group button:not(:disabled):hover { background: var(--lab-surface-hover); } .app-shell .waterfall-line:not(.waterfall-axis):hover .waterfall-label { background: var(--lab-surface); } }
.app-shell .timeline-footer .legend > span { padding: 2px 8px 2px 6px; border: 1px solid var(--lab-line-soft); border-radius: 999px; background: var(--lab-surface-axis); font-size: 11px; }
.app-shell .timeline-footer .legend i { width: 6px; height: 6px; border-radius: 2px; }
.app-shell .runwait { display: flex; height: 4px; margin-top: 4px; overflow: hidden; border-radius: 999px; background: var(--lab-surface-hover); }
.app-shell .runwait i { display: block; height: 100%; }
.app-shell .waterfall-playhead { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--lab-navy); pointer-events: none; z-index: 2; }
.app-shell .timeline-footer { flex-wrap: wrap; }
.app-shell .waterfall-track .segment.chosen { opacity: 1; }
.app-shell .processor-lanes { margin-bottom: 16px; }
.app-shell .counter-track { background: radial-gradient(circle, var(--lab-line-stronger) 0.7px, transparent 0.9px) 0 0 / 10px 10px; }
.app-shell .counter-track svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.app-shell .interval-navigation { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--lab-line-blue); }
.app-shell .interval-navigation button { min-width: 32px; min-height: 32px; border: 1px solid var(--lab-line-blue); border-radius: 6px; background: var(--color-background); display: inline-flex; justify-content: center; align-items: center; }
.app-shell .interval-navigation button:disabled { opacity: 0.35; }
.app-shell .interval-navigation span { font-size: 11px; color: var(--lab-ink-3); font-variant-numeric: tabular-nums; }
.app-shell .memory-trend { margin: 12px 0; padding: clamp(14px, 2vw, 22px); border: 0; border-radius: 14px; background: var(--lab-surface-card); }
.app-shell .memory-trend h3 { font-size: 14px; font-weight: 500; margin: 0 0 4px; }
.app-shell .memory-trend p { color: var(--lab-ink-4); font-size: 12px; line-height: 1.6; margin: 0; }
.app-shell .memory-series { margin: 14px 0; }
.app-shell .memory-series > span { font-size: 12px; color: var(--lab-ink-3); }
.app-shell .memory-series i { width: 9px; height: 9px; margin-top: 3px; border-radius: 3px; background: var(--series-color); }
.app-shell .memory-series .target i { background: none; box-shadow: inset 0 0 0 1.5px var(--series-color); }
.app-shell .memory-plot { position: relative; height: 160px; margin: 0; background: radial-gradient(circle, var(--lab-line-strongest) 0.8px, transparent 1px) 0 0 / 14px 14px; }
.app-shell .memory-plot > svg { width: 100%; height: 100%; overflow: visible; }
.app-shell .memory-point { position: absolute; width: 12px; height: 12px; min-height: 0; padding: 0; border-radius: 50%; transform: translate(-50%, -50%); background: transparent; border: 0; }
.app-shell .memory-point::after { content: ''; position: absolute; inset: 3px; border: 1.5px solid var(--color-background); border-radius: 50%; background: var(--series-color); box-shadow: 0 1px 2px #0f172a33; }
.app-shell .memory-point[aria-pressed="true"]::after { inset: 1px; box-shadow: 0 0 0 3px var(--color-background),0 0 0 4px var(--series-color); }
.app-shell .memory-tip { position: absolute; bottom: calc(100% + 6px); right: 0; width: max-content; pointer-events: none; opacity: 0; transform: scale(0.97); transform-origin: bottom right; visibility: hidden; }
.app-shell .chart-tip { padding: 8px 10px; border: 1px solid var(--lab-line-slate-faint); border-radius: 10px; background: var(--lab-overlay); backdrop-filter: blur(10px) saturate(1.4); -webkit-backdrop-filter: blur(10px) saturate(1.4); box-shadow: 0 8px 24px #0f172a14, 0 1px 2px #0f172a0f; color: var(--lab-ink-5); font-size: 12px; }
.app-shell .chart-tip > span { display: flex; align-items: center; gap: 6px; }
.app-shell .chart-tip i { width: 8px; height: 8px; border-radius: 2px; }
.app-shell .chart-tip b { margin-left: 10px; font: 600 12px var(--font-mono); color: var(--lab-ink); font-variant-numeric: tabular-nums; }
.app-shell .memory-tip small { display: block; color: #586276; text-align: left; }
.app-shell .memory-point[data-align=start] .memory-tip { left: 0; right: auto; transform-origin: bottom left; }
.app-shell .memory-point:is(:hover,:focus-visible) { z-index: 3; }
.app-shell .memory-point:is(:hover,:focus-visible) .memory-tip { opacity: 1; transform: none; visibility: visible; }
@media (prefers-reduced-motion: no-preference) { .app-shell .memory-tip { transition: opacity 125ms ease-out, transform 125ms cubic-bezier(0.23, 1, 0.32, 1), visibility 125ms; } }
.app-shell .memory-point:focus-visible { outline: 2px solid var(--lab-navy); outline-offset: 2px; }
.app-shell .memory-scale { display: flex; justify-content: space-between; font-size: 11px; color: var(--lab-ink-4); font-variant-numeric: tabular-nums; white-space: nowrap; }
.app-shell .memory-reading { min-height: 38px; margin-top: 12px !important; padding-top: 10px; border-top: 1px solid var(--lab-surface-hover); }
@media (hover: hover) and (pointer: fine) {
  .app-shell .memory-point:hover::after { inset: 1px; box-shadow: 0 0 0 2px var(--color-background); }
  .app-shell .waterfall-track .segment:hover { opacity: 1; }
}
@media (prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine) {
  html[data-motion-input="pointer"] .app-shell .waterfall-track .segment { transition: opacity 100ms ease; }
}

.app-shell * { scrollbar-width: thin; scrollbar-color: #c4c8ce transparent; }
.app-shell *::-webkit-scrollbar { width: 8px; height: 8px; }
.app-shell *::-webkit-scrollbar-track, .app-shell *::-webkit-scrollbar-corner { background: transparent; }
.app-shell *::-webkit-scrollbar-thumb { background: #c4c8ce; border: 2px solid transparent; background-clip: padding-box; border-radius: 999px; }
.app-shell *::-webkit-scrollbar-thumb:hover { background-color: #9299a3; }
.app-shell .lab-scroll-viewport { min-width: 0; width: 100%; max-width: 100%; overflow: auto; }
.app-shell .lab-scroll-content { min-width: 0; width: 100%; overflow-wrap: anywhere; display: flow-root; }
.app-shell .lab-scroll-content > * { min-width: 0; max-width: 100%; }
@media (max-width: 850px) {
  .app-shell { display: block; }
  .app-shell .sidebar { position: relative; inset: auto; width: 100%; height: auto; padding: 12px 16px; }
  .app-shell .main-shell { margin-left: 0; width: 100%; }
  .app-shell .lab-scroll-viewport { flex: none; min-height: 0; max-height: none; }
  .app-shell .source-pane > .cm-theme { overflow: hidden; }
  .app-shell .run-controls label:nth-child(n) { display: flex; }
  .app-shell .catalog-scroll { flex: 0 1 auto; }
}
.app-shell .run-controls > .button { min-width: 190px; margin-left: auto; }
@media (max-width: 999px) {
  .app-shell .control-bar { flex-direction: column; align-items: stretch; }
  .app-shell .variant-group { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); width: 100%; min-width: 0; }
  .app-shell .variant-group button { min-width: 0; min-height: 44px; justify-content: center; padding: 6px; }
  .app-shell .run-controls { width: 100%; min-width: 0; justify-content: flex-start; }
  .app-shell .run-controls label { display: flex; flex-wrap: wrap; min-width: 0; }
}
@media (max-width: 600px) {
  .app-shell :is(.button, .text-button, .view-tabs button, .view-tabs a) { min-height: 44px; }
  .app-shell .run-controls > .button { flex-basis: 100%; width: 100%; min-width: 0; min-height: 44px; justify-content: center; }
  .app-shell .run-controls .shortcut { display: none; }
  .app-shell .source-pane > .cm-theme { height: clamp(240px,55dvh,440px) !important; }
  .app-shell .source-pane .panel-heading { column-gap: 8px; }
  .app-shell .source-actions { min-width: 0; margin-left: auto; }
}
@media (max-width: 380px) {
  .app-shell .variant-group button > svg { display: none; }
}

@media (prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine) {
  html[data-motion-input="pointer"] .app-shell :is(.button, .icon-button) {
    transition: transform 110ms cubic-bezier(.23,1,.32,1), background-color 100ms ease, border-color 120ms ease;
  }
  html[data-motion-input="pointer"] .app-shell :is(.button, .icon-button):active:not(:disabled) {
    transform: translateY(1px);
  }
  html[data-motion-input="pointer"] .app-shell :is(.event-list > button, .creation-graph > button, .nav-item, .pattern-link, .challenges nav button, .view-content tbody tr) {
    transition: background-color 100ms ease;
  }
  html[data-motion-input="pointer"] .app-shell :is(.event-list > button, .creation-graph > button):hover {
    background-color: var(--lab-surface-soft);
  }
  html[data-motion-input="pointer"] .app-shell :is(input:not(.cm-content), textarea, [role="combobox"]) {
    transition: border-color 120ms ease;
  }
  html[data-motion-input="pointer"] .app-shell hr[aria-label="Resize code editor"],
  html[data-motion-input="pointer"] .app-shell hr[aria-label="Resize code editor"]::before {
    transition: background-color 100ms ease;
  }
}
html[data-motion-input="keyboard"] .app-shell :is(button, a, input, textarea, [role="combobox"], hr),
html[data-motion-input="keyboard"] .app-shell hr::before {
  transition: none !important;
}
html[data-motion-input="keyboard"] .app-shell :is(.button, .icon-button):active {
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .app-shell :is(.button, .icon-button):active { transform: none !important; }
}
.app-shell .results-layout { display: grid; grid-template-columns: minmax(0,1fr); gap: 20px; align-items: start; }
.app-shell .results-primary { min-width: 0; }
.app-shell .observation-pane[data-has-results="true"] .results-layout .section-intro h2 { font-size: 16px !important; line-height: 1.4 !important; font-weight: 550 !important; letter-spacing: -.015em !important; }
.app-shell .observation-pane[data-has-results="true"] .results-layout .section-intro { margin-bottom: 12px !important; }
.app-shell .results-layout .gmp-table td:last-child { font-size: 11px; }

.app-shell .results-layout .inspector { min-height: 0; min-width: 0; padding: 0; border: 1px solid var(--lab-line); border-radius: 8px; background: var(--color-background); overflow-wrap: anywhere; }
.app-shell .results-layout .inspector .panel-heading { padding: 10px 12px; margin: 0; font: 500 11px var(--font-sans); letter-spacing: 0; border-bottom: 1px solid var(--lab-line); }
.app-shell .inspector-toggle { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border: 0; border-radius: 4px; background: transparent; color: var(--lab-ink-4); }
.app-shell .results-layout .inspector .event-title { padding: 12px; margin: 0; gap: 8px; flex-wrap: wrap; font-size: 12px; }
.app-shell .results-layout .inspector > p { padding: 0 12px; font-size: 12px; line-height: 1.6; }
.app-shell .results-layout .inspector .stack-list { margin: 12px; }
.app-shell .results-layout .inspector details { margin: 12px; font-size: 12px; }
.app-shell .event-context { margin: 0 12px 12px; padding: 10px 0; border-block: 1px solid var(--lab-line); display: grid; gap: 8px; }
.app-shell .event-context > div { display: flex; justify-content: space-between; gap: 12px; font-size: 11px; }
.app-shell .event-context dt { color: var(--lab-ink-3); display: flex; align-items: center; gap: 8px; }
.app-shell .context-mark { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 5px; background: var(--lab-surface-blue-strong); color: #2563eb; font: 500 11px var(--font-mono); }
.app-shell [data-context="P"] .context-mark { background: var(--lab-surface-violet); color: var(--lab-violet-ink); }
.app-shell [data-context="M"] .context-mark { background: var(--lab-surface-teal); color: var(--lab-teal-ink); }
.app-shell .results-layout .inspector .state-chip { border-radius: 5px; font-size: 11px; font-weight: 500; padding: 4px 7px; }
.app-shell .results-layout .inspector .event-title time { font-size: 11px; color: var(--lab-ink-4); }
.app-shell .inspector-stack { margin: 16px 12px; min-width: 0; }
.app-shell .inspector-stack h3 { display: flex; justify-content: space-between; gap: 8px; margin: 0 0 8px; font-size: 12px; font-weight: 550; }
.app-shell .inspector-stack h3 span, .app-shell .inspector-stack > p { color: var(--lab-ink-4); font-size: 11px; font-weight: 400; }
.app-shell .stack-frame { border-top: 1px solid var(--lab-surface-hover); }
.app-shell .stack-frame-trigger { display: flex; align-items: center; width: 100%; gap: 8px; padding: 10px 0; border: 0; background: none; text-align: left; color: var(--lab-ink-3); }
.app-shell .frame-index { color: #94a3b8; font: 10px var(--font-mono); flex-shrink: 0; }
.app-shell .frame-summary { min-width: 0; flex: 1; display: grid; gap: 4px; }
.app-shell .frame-summary code { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font: 11px var(--font-mono); color: var(--lab-ink-2); }
.app-shell .frame-summary > span { font: 11px var(--font-mono); color: var(--lab-ink-4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.app-shell .stack-frame-trigger > svg { flex-shrink: 0; }
.app-shell .stack-frame-trigger[data-panel-open] > svg { transform: rotate(180deg); }
.app-shell .stack-frame-trigger:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; border-radius: 4px; }
.app-shell .stack-frame-detail { padding: 8px; background: var(--lab-surface); border-radius: 5px; font: 11px/1.7 var(--font-mono); overflow-wrap: anywhere; }
.app-shell .stack-frame-detail code, .app-shell .stack-frame-detail span { display: block; }
.app-shell .stack-frame-detail span { margin-top: 6px; color: var(--lab-ink-4); }
@media (hover: hover) { .app-shell .stack-frame-trigger:hover { color: #2563eb; background: var(--lab-surface); } }
.app-shell .event-context dd { margin: 0; color: var(--lab-ink-2); font-family: var(--font-mono); overflow-wrap: anywhere; }
.app-shell .results-layout .result-table-scroll { max-height: none; margin: 0; border-radius: 6px; }
.app-shell .results-layout .gmp-table { min-width: 340px; table-layout: fixed; }
.app-shell .gmp-table .observed-ids { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.app-shell .results-layout .gmp-table :is(th,td) { padding: 7px 10px; font-size: 12px; vertical-align: middle; }
.app-shell .results-layout .gmp-table th { font-size: 11px; color: var(--lab-ink-4); background: var(--color-subtle); }
.app-shell .results-layout .gmp-table td button { min-height: 22px; font: 500 12px var(--font-mono); }
.app-shell .results-layout .gmp-table tr[data-selected=true] td { background: var(--lab-surface-blue-strong); }
.app-shell .results-layout .gmp-table tr[data-selected=true] td:first-child { box-shadow: inset 2px 0 #2563eb; }
.app-shell .goroutine-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--lab-ink-4); }
.app-shell .mobile-inspector-link { display: none; }
@container (max-width: 699px) { .app-shell .mobile-inspector-link { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; margin: 0 0 10px; padding: 0; border: 0; background: none; color: var(--lab-blue-ink); font-size: 12px; } }
.app-shell .scheduler-toolbar { display: flex; align-items: center; gap: 12px; margin: 0 0 12px; }
.app-shell .scheduler-toolbar input { width: 100%; min-width: 0; height: 32px; padding: 6px 10px; font-size: 12px; border: 1px solid var(--lab-line); border-radius: 6px; }
.app-shell .scheduler-toolbar > span { flex-shrink: 0; font-size: 11px; color: var(--lab-ink-4); }
.app-shell .result-pagination { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 10px 0; font-size: 11px; color: var(--lab-ink-4); }
.app-shell .result-pagination > span { margin-right: auto; }
.app-shell .result-pagination button { width: 28px; height: 28px; display: grid; place-items: center; border: 1px solid var(--lab-line); border-radius: 5px; background: var(--color-background); }
.app-shell .result-pagination button:disabled { opacity: .35; }
.app-shell .result-disclosure { border-top: 1px solid var(--lab-line); padding: 12px 0; font-size: 12px; }
.app-shell .result-disclosure summary { font-size: 12px; color: var(--lab-ink-3); }
.app-shell .results-layout .event-list { max-height: none; overflow: visible; }
.app-shell .results-layout .event-list > button { padding: 8px 0; font-size: 11px; gap: 8px; flex-wrap: wrap; }
.app-shell .results-layout .event-list > button time { font-size: 11px; }
.app-shell .playback-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 76px; min-height: 32px; padding: 6px 10px; border: 1px solid var(--lab-line-strong); border-radius: 6px; background: var(--color-background); color: var(--lab-ink-2); font-size: 12px; }
@container (min-width: 700px) {
  .app-shell .results-layout[data-inspecting=true] { grid-template-columns: minmax(0,1fr) 220px; gap: 16px; }
  .app-shell .results-layout[data-inspecting=true] .inspector { position: sticky; top: 0; }
}

`;

function LabScrollArea({ children }: { children: React.ReactNode }) {
  return (
    <section
      className="view-content lab-scroll-viewport"
      aria-label="Experiment results"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need focus to scroll this region
      tabIndex={0}
    >
      <div className="lab-scroll-content">{children}</div>
    </section>
  );
}

const starter = `package main

import (
    "fmt"
    "time"
)

func main() {
    ch := make(chan int)

    go func() {
        time.Sleep(100 * time.Millisecond)
        ch <- 42
    }()

    fmt.Println(<-ch)
}
`;
const views = [
  'Timeline',
  'G-M-P',
  'Memory & GC',
  'Profiles',
  'Compiler',
  'Learn',
  'Compare',
  'Interview',
  'Repository',
  'Distributed',
  'Challenges',
  'Tools',
] as const;
type View = (typeof views)[number];
const viewPaths: Record<View, string> = {
  Timeline: 'timeline',
  'G-M-P': 'scheduler',
  'Memory & GC': 'memory',
  Profiles: 'profiles',
  Compiler: 'compiler',
  Learn: 'learn',
  Compare: 'compare',
  Interview: 'interview',
  Repository: 'repository',
  Distributed: 'distributed',
  Challenges: 'challenges',
  Tools: 'tools',
};
const viewURL = (view: View) => `/lab${viewPaths[view] ? `/${viewPaths[view]}` : ''}`;
const editorStyles = {
  '&': {
    fontSize: '14px',
    color: 'var(--color-foreground)',
    backgroundColor: 'var(--color-background)',
  },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.7' },
  '.cm-gutters': {
    backgroundColor: 'var(--color-background)',
    color: 'var(--color-muted-foreground)',
    border: 'none',
  },
  '.cm-activeLine': { backgroundColor: 'var(--color-muted)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--color-muted)' },
  '.cm-content': { padding: '14px 0', caretColor: 'var(--color-foreground)' },
  '.cm-cursor': { borderLeftColor: 'var(--color-foreground)' },
};
// Token colours are CSS variables from style.css, so one highlight style serves both themes.
const editorSyntax = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.meta, color: 'var(--syntax-meta)' },
    { tag: tags.keyword, color: 'var(--syntax-keyword)' },
    { tag: [tags.atom, tags.bool, tags.labelName], color: 'var(--syntax-atom)' },
    { tag: tags.literal, color: 'var(--syntax-literal)' },
    { tag: tags.string, color: 'var(--syntax-string)' },
    { tag: [tags.regexp, tags.escape, tags.special(tags.string)], color: 'var(--syntax-escape)' },
    { tag: tags.definition(tags.variableName), color: 'var(--syntax-definition)' },
    { tag: tags.local(tags.variableName), color: 'var(--syntax-local)' },
    { tag: [tags.typeName, tags.namespace], color: 'var(--syntax-type)' },
    { tag: tags.className, color: 'var(--syntax-class)' },
    { tag: [tags.special(tags.variableName), tags.macroName], color: 'var(--syntax-special)' },
    { tag: tags.definition(tags.propertyName), color: 'var(--syntax-property)' },
    { tag: tags.comment, color: 'var(--syntax-comment)' },
    { tag: tags.invalid, color: 'var(--syntax-invalid)' },
  ]),
);
const goLanguage = go();
// The dark flag switches CodeMirror's own selection, cursor and panel colours.
const editorExtensions = {
  light: [goLanguage, EditorView.theme(editorStyles), editorSyntax],
  dark: [goLanguage, EditorView.theme(editorStyles, { dark: true }), editorSyntax],
};
const editorSetup = { foldGutter: true, highlightActiveLine: true };

// Tab-scoped, so going back or reloading keeps the runner pairing and recent runs.
const pairingKey = 'gofunc:pairing';
const runsKey = 'gofunc:runs';
const loopbackHosts = ['127.0.0.1', 'localhost', '[::1]'];
function readSession<T>(key: string, parse: (value: unknown) => T | undefined) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? parse(JSON.parse(raw)) : undefined;
  } catch {
    return undefined;
  }
}
function parsePairing(value: unknown) {
  const { url, token } = (value ?? {}) as Record<string, unknown>;
  if (typeof url !== 'string' || typeof token !== 'string' || token.length < 24) return undefined;
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'http:' ||
    parsed.origin !== url ||
    !loopbackHosts.includes(parsed.hostname)
  )
    return undefined;
  return { url, token };
}
function parseRuns(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  return value.slice(-10).flatMap((run) => {
    try {
      return [importJSON(run)];
    } catch {
      return [];
    }
  });
}

export default function App() {
  const [editorShare, setEditorShare] = useState(58);
  const splitBounds = useRef<{ left: number; width: number } | null>(null);
  const [commandCopy, setCommandCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { resolvedTheme } = useTheme();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [catalog, setCatalog] = useState<Lab[]>([]),
    [lab, setLab] = useState<Lab>(),
    [variant, setVariant] = useState('minimal');
  const [restoredRuns] = useState(() => readSession(runsKey, parseRuns) ?? []);
  const [source, setSource] = useState(restoredRuns.at(-1)?.source ?? starter),
    [mode, setMode] = useState<string>('trace');
  const { view: viewParam = '', labId, challengeId } = useParams();
  const slug = challengeId ? 'challenges' : labId ? 'learn' : viewParam;
  const navigate = useNavigate();
  const isHome = slug === '';
  const view = views.find((item) => viewPaths[item] === slug) ?? 'Timeline';
  const setView = (next: View) => {
    setMobileNavigationOpen(false);
    navigate(viewURL(next));
  };
  const heading = useRef<HTMLHeadingElement>(null);
  const previousSlug = useRef(slug);
  useEffect(() => {
    if (previousSlug.current !== slug) {
      heading.current?.focus({ preventScroll: true });
      previousSlug.current = slug;
    }
  }, [slug]);
  const [report, setReport] = useState<Report | undefined>(restoredRuns.at(-1)),
    [previous, setPrevious] = useState<Report | undefined>(restoredRuns.at(-2)),
    [event, setEvent] = useState<Event>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [demo, setDemo] = useState<ReturnType<typeof readWorkerPoolPair>>();
  useEffect(() => {
    if (
      window.location.pathname !== '/lab/compare' ||
      new URLSearchParams(window.location.search).get('demo') !== 'worker-pool'
    )
      return;
    const request = new AbortController();
    void fetch('/api/demo/worker-pool', { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Worker Pool captures unavailable');
        return response.json();
      })
      .then(readWorkerPoolPair)
      .then((pair) => {
        if (request.signal.aborted) return;
        setDemo(pair);
        setPrevious(pair[0].report);
        setReport(pair[1].report);
        setRuns(pair.map((run) => run.report));
        setSource(pair[1].report.source ?? starter);
        setProgress(100);
      })
      .catch((err) => {
        if (!request.signal.aborted) setError(String(err));
      });
    return () => request.abort();
  }, []);
  const [sameOriginLocal, setLocal] = useState(false),
    [settings, setSettings] = useState(false),
    [endpoint, setEndpoint] = useState(''),
    [token, setToken] = useState('');
  const [paired, setPaired] = useState(() => readSession(pairingKey, parsePairing)),
    [runnerKind, setRunnerKind] = useState('local'),
    [connecting, setConnecting] = useState(false);
  const local = sameOriginLocal || !!paired;
  const canPairLocal = window.location.protocol === 'https:';
  const localRunnerCommand = canPairLocal
    ? `gofunc serve -allow-origin ${window.location.origin}`
    : './bin/gofunc serve';
  async function connectLocal() {
    setConnecting(true);
    setError('');
    try {
      if (!canPairLocal) {
        if (!loopbackHosts.includes(window.location.hostname))
          throw new Error('Open the localhost UI or use an HTTPS website to pair a runner.');
        const response = await fetch('/api/health', {
          signal: AbortSignal.timeout(5000),
          redirect: 'error',
        });
        if (!response.ok)
          throw new Error('Start ./bin/gofunc serve without -allow-origin, then try again.');
        const health = await response.json();
        if (health.ok !== true || health.hosted !== false)
          throw new Error('The local development proxy is not connected to a local runner.');
        setLocal(true);
        setPaired(undefined);
        setToken('');
        setSettings(false);
        return;
      }
      const url = new URL(endpoint || 'http://127.0.0.1:7070');
      if (
        url.protocol !== 'http:' ||
        !loopbackHosts.includes(url.hostname) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
      )
        throw new Error('Use a loopback runner URL such as http://127.0.0.1:7070.');
      if (token.length < 24)
        throw new Error('Paste the session token printed by your local runner.');
      const response = await fetch(`${url.origin}/api/health`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok)
        throw new Error(
          'Runner rejected the connection. Check the token and paired website origin.',
        );
      const health = await response.json();
      if (health.ok !== true || health.hosted !== false)
        throw new Error('This endpoint is not a local gofunc runner.');
      setPaired({ url: url.origin, token });
      setSettings(false);
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "Cannot reach the local runner. Check that it is running with this site as its allowed origin. If your browser blocked local network access, allow it in this site's settings and try again."
          : String(e),
      );
    } finally {
      setConnecting(false);
    }
  }
  const [params, setParams] = useState({ jobs: 8, workers: 3, buffer: 2, delayMS: 8 }),
    [procs, setProcs] = useState(2),
    [gogc, setGogc] = useState(100),
    [fn, setFn] = useState('main');
  const [prediction, setPrediction] = useState(''),
    [showAnswer, setShowAnswer] = useState(false),
    [repo, setRepo] = useState(''),
    [command, setCommand] = useState('["go", "test", "."]'),
    [entry, setEntry] = useState('.');
  const [filter, setFilter] = useState(''),
    [runtimeRows, setRuntimeRows] = useState(false),
    [progress, setProgress] = useState(100),
    [playing, setPlaying] = useState(false),
    [runs, setRuns] = useState<Report[]>(restoredRuns);
  useEffect(() => {
    try {
      if (paired) sessionStorage.setItem(pairingKey, JSON.stringify(paired));
      else sessionStorage.removeItem(pairingKey);
    } catch {}
  }, [paired]);
  useEffect(() => {
    // ponytail: large traces can exceed the ~5 MB quota, so the oldest runs are dropped until the rest fit.
    for (let kept = runs; kept.length; kept = kept.slice(1))
      try {
        sessionStorage.setItem(runsKey, JSON.stringify(kept));
        return;
      } catch {}
    try {
      sessionStorage.removeItem(runsKey);
    } catch {}
  }, [runs]);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [schedulerPage, setSchedulerPage] = useState(0);
  const waterfallViewport = useRef<HTMLDivElement>(null);
  const processorViewport = useRef<HTMLElement>(null);
  const [waterfallWidth, setWaterfallWidth] = useState(0);
  const [distributed, setDistributed] = useState<{ name: string; report: Report }[]>([]);
  const controller = useRef<AbortController | null>(null),
    file = useRef<HTMLInputElement>(null),
    editor = useRef<EditorView | null>(null),
    importTarget = useRef('main');
  useEffect(() => {
    void fetch('/labs.json')
      .then((r) => {
        if (!r.ok) throw new Error('Catalog unavailable');
        return r.json();
      })
      .then(setCatalog)
      .catch((e) => setError(String(e)));
    void fetch('/api/health')
      .then((r) => r.json())
      .then((r) => setLocal(r.ok && !r.hosted))
      .catch(() => {});
    return () => controller.current?.abort();
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Check a restored pairing once; a restarted runner has revoked its token.
  useEffect(() => {
    if (!paired) return;
    void fetch(`${paired.url}/api/health`, {
      headers: { Authorization: `Bearer ${paired.token}` },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => {
        if (!r.ok) throw new Error('Runner rejected the restored token');
      })
      .catch(() => setPaired(undefined));
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Load a linked lab only when the URL or catalog changes.
  useEffect(() => {
    if (!labId || !catalog.length) return;
    const item = catalog.find((entry) => entry.id === labId);
    if (!item) {
      navigate('/lab', { replace: true });
      return;
    }
    if (lab?.id !== item.id) choose(item);
    applyMeta(labMeta(item));
  }, [labId, catalog]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () =>
        setProgress((p) => {
          if (p >= 100) {
            setPlaying(false);
            return 100;
          }
          return p + 1;
        }),
      50,
    );
    return () => clearInterval(timer);
  }, [playing]);
  const accept = (r: Report) => {
    setDemo(undefined);
    if (isHome) setView(r.trace ? 'Timeline' : r.profiles ? 'Profiles' : 'Tools');
    setPrevious(report);
    setReport(r);
    setRuns((old) => [...old.slice(-9), r]);
    setEvent(undefined);
    setProgress(100);
    if (r.source) setSource(r.source);
  };
  function clearCapture() {
    setDemo(undefined);
    controller.current?.abort();
    setReport(undefined);
    setEvent(undefined);
    setPlaying(false);
  }
  function startExperiment() {
    clearCapture();
    setLab(undefined);
    setSource(starter);
    setMode('trace');
    setError('');
    setFilter('');
    setPrediction('');
    setShowAnswer(false);
    setProgress(100);
    setView('Timeline');
  }
  function choose(item: Lab, version = 'minimal') {
    setMobileNavigationOpen(false);
    if (labId && labId !== item.id) navigate(`/labs/${item.id}`);
    if (isHome) setView('Timeline');
    else if (view === 'Challenges') setView('Learn');
    clearCapture();
    setParams({ jobs: 8, workers: 3, buffer: 2, delayMS: 8 });
    setLab(item);
    setVariant(version);
    setSource(item.variants[version]);
    setShowAnswer(false);
    setPrediction('');
    setError('');
  }
  async function run(overrides: Record<string, unknown> = {}) {
    if (busy) return;
    if (!local && !hostedModes.has(String(overrides.mode ?? mode))) {
      setError('This tool requires local execution.');
      return;
    }
    if (!local && (runnerKind === 'local' || !endpoint)) {
      setSettings(true);
      setError(
        'To execute, start the local server or configure your invited lab runner. Imported artifacts stay in this browser.',
      );
      return;
    }
    if (!local && !lab) {
      setError('The hosted runner only executes curated labs. Select a pattern first.');
      return;
    }
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      let request: Record<string, unknown> = {
        mode,
        gomaxprocs: procs,
        gogc,
        timeoutMs: 120000,
        function: mode === 'ssa' ? fn : mode === 'fuzz' ? fn : undefined,
      };
      if (local) {
        if (view === 'Repository' || (view === 'Tools' && repo)) {
          request = {
            ...request,
            dir: repo,
            command:
              view === 'Tools' && mode !== 'tool' && mode !== 'run'
                ? undefined
                : JSON.parse(command),
            entry,
          };
        } else {
          request = { ...request, source };
        }
      } else {
        delete request.function;
        request = { ...request, lab: lab!.id, variant, params };
      }
      request = { ...request, ...overrides };
      const base =
        paired?.url ?? (local ? '' : endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint);
      const response = await fetch(`${base}/api/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(local
            ? {
                'X-Gofunc-Local': '1',
                ...(paired ? { Authorization: `Bearer ${paired.token}` } : {}),
              }
            : { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(request),
        signal: controller.current.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      accept(importJSON(data));
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === 'AbortError' ? 'Experiment canceled.' : String(e),
      );
    } finally {
      setBusy(false);
      controller.current = null;
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isHome && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  function selectEvent(e: Event) {
    setEvent(e);
    setInspectorOpen(true);
    const frame = [...e.stack, ...(e.resourceStack ?? [])].find((f) => f.file.endsWith('/main.go'));
    if (
      report?.source === source &&
      frame &&
      editor.current &&
      frame.line <= editor.current.state.doc.lines
    ) {
      const line = editor.current.state.doc.line(frame.line);
      editor.current.dispatch({
        selection: { anchor: line.from, head: line.to },
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      });
    }
  }
  async function loadFile(f: File) {
    setBusy(true);
    setError('');
    try {
      if (f.size > 64 * 1024 * 1024)
        throw new Error('Artifact exceeds 64 MiB. Capture a shorter interval.');
      let r: Report;
      if (f.name.endsWith('.json')) r = importJSON(JSON.parse(await f.text()));
      else {
        const kind = f.name.endsWith('.pprof') || f.name.endsWith('.prof') ? 'profile' : 'trace';
        const worker = new Worker(new URL('./parser.worker.ts', import.meta.url), {
          type: 'module',
        });
        const data = await f.arrayBuffer();
        const parsed = await new Promise<unknown>((resolve, reject) => {
          const timer = setTimeout(() => {
            worker.terminate();
            reject(new Error('Parser exceeded 30 seconds; use a smaller artifact'));
          }, 30000);
          worker.onmessage = (e) => {
            clearTimeout(timer);
            worker.terminate();
            e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.result);
          };
          worker.onerror = (e) => {
            clearTimeout(timer);
            worker.terminate();
            reject(new Error(e.message));
          };
          worker.postMessage({ kind, data }, [data]);
        });
        r =
          kind === 'trace'
            ? importJSON(parsed)
            : {
                schema: 1,
                mode: 'profile',
                command: [],
                output: 'Profile parsed in this browser.',
                exitCode: 0,
                durationMs: 0,
                warnings: [],
                profiles: { [f.name]: parsed as Profile },
              };
      }
      if (importTarget.current === 'distributed')
        setDistributed((old) => [...old, { name: f.name, report: r }]);
      else accept(r);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  }
  function changeParam(key: keyof typeof params, value: number) {
    setParams({ ...params, [key]: value });
    if (local && lab)
      setSource((old) =>
        old
          .split('\n')
          .map((line) => (line.startsWith(`const ${key} = `) ? `const ${key} = ${value}` : line))
          .join('\n'),
      );
  }
  const feedbackRoot = useRef<HTMLDivElement>(null);
  const runAction = useRef<HTMLButtonElement>(null);
  const previousBusy = useRef(busy);
  useEffect(() => {
    if (previousBusy.current === busy) return;
    previousBusy.current = busy;
    if (!runAction.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = animateFeedback(runAction.current, [{ opacity: 0.65 }, { opacity: 1 }], 110);
    return () => animation?.cancel();
  }, [busy]);

  const categories = [...new Set(catalog.map((l) => l.category))];
  const trace = report?.trace;
  const playbackEvents = useMemo(
    () => [...(trace?.events ?? [])].sort((a, b) => a.time - b.time),
    [trace],
  );
  const playbackTime = Math.round(((trace?.duration ?? 0) * progress) / 100);
  const previousPlaybackEvent = playbackEvents.reduce<Event | undefined>(
    (previous, item) => (item.time < playbackTime ? item : previous),
    undefined,
  );
  const nextPlaybackEvent = playbackEvents.find((item) => item.time > playbackTime);
  const stepPlayback = (item: Event | undefined) => {
    if (!item || !trace) return;
    selectEvent(item);
    setPlaying(false);
    setProgress(Math.min(100, (item.time / Math.max(1, trace.duration)) * 100));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: A new capture resets timeline navigation.
  useEffect(() => {
    setTimelineZoom(1);
    setPlaying(false);
    setProgress(100);
    if (waterfallViewport.current) waterfallViewport.current.scrollLeft = 0;
  }, [trace]);
  const zoomTimeline = (zoom: number) => {
    setTimelineZoom(zoom);
    if (zoom > 1) return;
    for (const viewport of [waterfallViewport.current, processorViewport.current])
      if (viewport) viewport.scrollLeft = 0;
  };
  useEffect(() => {
    if (!trace || (view !== 'Timeline' && view !== 'G-M-P')) return;
    const viewport = view === 'Timeline' ? waterfallViewport.current : processorViewport.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => setWaterfallWidth(entry.contentRect.width));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [trace, view]);
  const tickCount =
    (waterfallWidth - laneLabel) * timelineZoom >= 420
      ? 5
      : (waterfallWidth - laneLabel) * timelineZoom >= 200
        ? 3
        : 2;
  const eventsById = useMemo(() => new Map(trace?.events.map((item) => [item.id, item])), [trace]);
  const visible = useMemo(
    () =>
      trace?.goroutines.filter(
        (g) =>
          (runtimeRows ||
            !(g.name.startsWith('runtime.') || g.name.startsWith('internal/runtime/'))) &&
          (!filter || `${g.id} ${g.name}`.toLowerCase().includes(filter.toLowerCase())),
      ) ?? [],
    [trace, runtimeRows, filter],
  );
  const selectedInterval = useMemo(
    () =>
      event
        ? trace?.goroutines
            .find((g) => g.id === event.g)
            ?.segments.find((segment) => segment.event === event.id)
        : undefined,
    [trace, event],
  );
  const selectedSegments =
    trace?.goroutines
      .find((g) => g.id === event?.g)
      ?.segments.filter(
        (segment) =>
          segment.end > segment.start &&
          segment.state !== 'NotExist' &&
          eventsById.has(segment.event),
      ) ?? [];
  const selectedSegmentIndex = selectedSegments.findIndex((segment) => segment.event === event?.id);
  const schedulerRows = (trace?.goroutines ?? []).filter((g) =>
    `${g.id} ${g.name}`.toLowerCase().includes(filter.toLowerCase()),
  );
  const processorRows = useMemo(() => {
    const rows = new Map<number, { g: number; segment: Segment }[]>();
    for (const g of trace?.goroutines ?? [])
      for (const segment of g.segments)
        if (segment.state === 'Running' && segment.p >= 0 && segment.end > segment.start)
          rows.set(segment.p, [...(rows.get(segment.p) ?? []), { g: g.id, segment }]);
    return [...rows]
      .sort(([a], [b]) => a - b)
      .map(([p, runs]) => ({ p, runs, goroutines: new Set(runs.map(({ g }) => g)).size }));
  }, [trace]);
  const schedulerPages = Math.max(1, Math.ceil(schedulerRows.length / 10));
  const schedulerCurrentPage = Math.min(schedulerPage, schedulerPages - 1);
  const metricEvents = trace?.events.filter((e) => e.kind === 'Metric') ?? [];
  const metricPoints = (category: string) =>
    metricEvents
      .filter((e) => e.category === category)
      .map((e): [number, number] => [e.time, e.value ?? 0]);
  const heapPoints = metricPoints(memorySeries[0].category);
  const heapGoalPoints = metricPoints(memorySeries[1].category);
  const waitReasons = [
    ...new Set(trace?.events.filter((e) => e.to === 'Waiting').map((e) => e.reason ?? '') ?? []),
  ].sort();
  const goroutineCounts = useMemo(() => {
    const changes: [number, number][] = [];
    for (const g of trace?.goroutines ?? []) {
      const first = g.segments.find((s) => s.state !== 'NotExist');
      const last = g.segments[g.segments.length - 1];
      if (!first) continue;
      changes.push([first.start, 1]);
      if (last.state === 'NotExist' && last.start > first.start) changes.push([last.start, -1]);
    }
    const counts: [number, number][] = [];
    let count = 0;
    for (const [time, change] of changes.sort(([a], [b]) => a - b)) {
      count += change;
      counts.push([time, count]);
    }
    return counts;
  }, [trace]);
  const annotations = distributed.flatMap((p, index) =>
    (p.report.trace?.events ?? [])
      .filter((e) => e.category === 'request')
      .map((e) => ({ process: p.name, index, event: e })),
  );

  if (!isHome && !Object.values(viewPaths).includes(slug)) return <Navigate to="/lab" replace />;
  return (
    <div
      ref={feedbackRoot}
      className="app-shell min-[851px]:bg-[#ececee] dark:min-[851px]:bg-sidebar [&_.view-content_.section-intro]:grid [&_.view-content_.section-intro]:gap-y-2 [&_.view-content_.section-intro>.tag]:justify-self-center [&_.view-content_.section-intro]:mx-auto! [&_.view-content_.section-intro]:max-w-[640px] [&_.view-content_.section-intro]:text-center [&_.lab-scroll-content>.flex]:justify-center! [&_.view-content_.section-intro_h2]:m-0! [&_.view-content_.section-intro_h2]:font-medium! [&_.view-content_.section-intro_h2]:text-neutral-800! dark:[&_.view-content_.section-intro_h2]:text-neutral-200! [&_.view-content_.section-intro_h2]:[overflow-wrap:anywhere] [&_.view-content_.section-intro_h2]:leading-[1.3]! [&_.view-content_.section-intro_h2]:tracking-[-0.025em]! [&_.view-content_.section-intro_p]:m-0! [&_.view-content_.section-intro_p]:text-[15px]! [&_.view-content_.section-intro_p]:leading-[1.7]! [&_.view-content_.section-intro_p]:text-neutral-600! dark:[&_.view-content_.section-intro_p]:text-neutral-400! [&_.run-controls>.button.primary]:rounded-lg! [&_.run-controls>.button.primary]:border-[#004be0]! [&_.run-controls>.button.primary]:shadow-[0_1px_2px_#17213a12]! [&_.button]:rounded-lg! [&_.button]:gap-2! [&_.button]:px-3! [&_.button]:text-[14px]! [&_.button]:font-medium! [&_.button]:shadow-[0_1px_2px_#00000008]! [&_.button.primary]:border-blue-700! [&_.button.primary]:bg-[#0055ff]! [&_.button.primary]:text-white! [&_.button.primary_.shortcut]:text-white! [&_.button.primary]:shadow-[inset_0_1px_0_#ffffff30,0_1px_2px_#00000016]! [&_.icon-button]:rounded-lg! [&_.icon-button]:text-neutral-500! dark:[&_.icon-button]:text-neutral-400! [&_.icon-button:hover]:bg-neutral-200/60! dark:[&_.icon-button:hover]:bg-neutral-800! [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-blue-600 [&_button>svg]:shrink-0 [&_button>svg]:size-4 [&_.variant-group_button]:inline-flex [&_.variant-group_button]:items-center [&_.variant-group_button]:gap-2"
    >
      <style>{labFeedbackStyles}</style>
      <aside
        aria-label="Workspace navigation"
        data-collapsed={sidebarCollapsed}
        className={`sidebar border-r-0! bg-[#ececee]! dark:bg-sidebar! pt-4! ${mobileNavigationOpen ? 'max-[850px]:fixed! max-[850px]:inset-0! max-[850px]:z-50! max-[850px]:h-dvh! max-[850px]:w-full! max-[850px]:overflow-y-auto! max-[850px]:overscroll-contain max-[850px]:bg-white! dark:max-[850px]:bg-neutral-900! max-[850px]:[&_.nav-item.active]:bg-neutral-100! dark:max-[850px]:[&_.nav-item.active]:bg-neutral-800! max-[850px]:[&_.section-label_span]:bg-neutral-100! dark:max-[850px]:[&_.section-label_span]:bg-neutral-800! ' : ''}[&_.sidebar-bottom]:border-t-0! [&_.category-toggle]:border-transparent! [&_.category-toggle]:shadow-none! [&_.nav-item]:min-h-9! [&_.nav-item]:rounded-lg! [&_.nav-item]:py-2! [&_.nav-item]:text-[13px]! [&_.nav-item]:font-medium! [&_.nav-item]:text-neutral-600! dark:[&_.nav-item]:text-neutral-400! [&_.nav-item.active]:bg-white! dark:[&_.nav-item.active]:bg-neutral-800! [&_.nav-item.active]:text-neutral-950! dark:[&_.nav-item.active]:text-neutral-50! [&_.nav-item:not(.active):hover]:bg-black/[0.04]! dark:[&_.nav-item:not(.active):hover]:bg-white/[0.06]! [&_.nav-item>svg]:text-neutral-500 dark:[&_.nav-item>svg]:text-neutral-400 [&_.category-toggle]:font-sans! [&_.category-toggle]:text-[13px]! [&_.category-toggle]:min-h-8! [&_.category-toggle]:text-neutral-600! dark:[&_.category-toggle]:text-neutral-400! [&_.sidebar-divider]:my-4! [&_.workspace-label]:font-sans! [&_.workspace-label]:font-medium! [&_.workspace-label]:text-[11px]! [&_.workspace-label]:tracking-normal! [&_.workspace-label]:text-neutral-400! dark:[&_.workspace-label]:text-neutral-500! [&_.section-label]:font-sans! [&_.section-label]:font-medium! [&_.section-label]:text-[11px]! [&_.section-label]:tracking-normal! [&_.section-label]:text-neutral-400! dark:[&_.section-label]:text-neutral-500! ${
          sidebarCollapsed
            ? 'min-[851px]:w-[52px]! min-[851px]:px-2! min-[851px]:[&_.sidebar-bottom]:px-0! min-[851px]:[&_.sidebar-label:not(.nav-item>span)]:hidden! min-[851px]:[&_.sidebar-detail]:hidden! '
            : ''
        }`}
      >
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 min-[851px]:mb-6">
          <div className="sidebar-label">
            <Link
              className="brand mb-0! flex-row! items-center! gap-2! px-2!"
              to="/"
              aria-label="gofunc home"
            >
              <img
                src="/landing/stovepipe-hat.svg"
                alt=""
                width={20}
                height={30}
                className="h-[30px] w-[20px] shrink-0 object-contain"
              />
            </Link>
          </div>
          <button
            type="button"
            className="icon-button hidden! min-[851px]:inline-flex! hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            aria-controls="workspace-navigation"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            type="button"
            className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-md border-0 bg-transparent! p-0 text-neutral-600! dark:text-neutral-400! min-[851px]:hidden! [@media(hover:hover)]:hover:bg-neutral-100! dark:[@media(hover:hover)]:hover:bg-neutral-800! active:bg-neutral-100! dark:active:bg-neutral-800!"
            aria-label={mobileNavigationOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileNavigationOpen}
            aria-controls="workspace-navigation"
            onClick={() => setMobileNavigationOpen((open) => !open)}
          >
            {mobileNavigationOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
        <WorkspaceSelect
          className={isHome ? 'hidden!' : 'mt-3 w-full min-[851px]:hidden!'}
          label="Choose a lab"
          value={lab?.id ?? ''}
          onChange={(value) => {
            const item = catalog.find((l) => l.id === value);
            if (item) choose(item);
            else {
              clearCapture();
              setLab(undefined);
              setSource(starter);
              setView('Timeline');
            }
          }}
          options={[
            { value: '', label: 'Scratch experiment' },
            ...catalog.map((l) => ({ value: l.id, label: l.title })),
          ]}
        />
        <div
          id="workspace-navigation"
          className={`min-h-0 flex-1 flex-col min-[851px]:flex ${mobileNavigationOpen ? 'flex max-[850px]:mt-5 motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)] max-[850px]:starting:-translate-y-1 max-[850px]:starting:opacity-0 [&_.nav-item]:flex! [&_.catalog-scroll]:block! [&_.section-label]:flex! [&_.sidebar-bottom]:flex! [&_.workspace-label]:block! [&_.sidebar-divider]:block!' : 'hidden'}`}
        >
          <Link
            to="/lab"
            aria-label="Home"
            title="Home"
            className={`nav-item ${isHome ? 'active' : ''}`}
          >
            <House size={16} />
            <span className="sidebar-label">Home</span>
          </Link>
          <div className="workspace-label sidebar-detail mt-5">Workspace</div>
          <button
            type="button"
            aria-label="Scratch experiment"
            title="Scratch experiment"
            className={`nav-item ${!isHome && !lab && view !== 'Challenges' ? 'active' : ''}`}
            onClick={startExperiment}
          >
            <FlaskConical size={16} />
            <span className="sidebar-label">Scratch experiment</span>
          </button>
          <button
            type="button"
            aria-label="Import artifact"
            title="Import artifact"
            className="nav-item"
            onClick={() => {
              importTarget.current = 'main';
              file.current?.click();
            }}
          >
            <Upload size={16} />
            <span className="sidebar-label">Import artifact</span>
          </button>
          <Link
            className={`nav-item challenge-nav ${view === 'Challenges' ? 'active' : ''}`}
            aria-label="Challenges"
            title="Challenges"
            to={viewURL('Challenges')}
          >
            <BookOpen size={16} />
            <span className="sidebar-label">Challenges</span>
          </Link>
          {sidebarCollapsed && (
            <button
              type="button"
              className="nav-item hidden! min-[851px]:flex!"
              aria-label="Expand concurrency patterns"
              title="Concurrency patterns"
              onClick={() => setSidebarCollapsed(false)}
            >
              <Layers size={16} />
            </button>
          )}
          <div className="sidebar-detail h-6 shrink-0" aria-hidden="true" />
          <div className="section-label sidebar-detail">
            Patterns <span>{catalog.length}</span>
          </div>
          <div className="catalog-scroll sidebar-detail">
            {categories.map((category) => {
              const items = catalog.filter((l) => l.category === category);
              const CategoryIcon = categoryIcons[category] ?? Layers;
              if (!items.length) return null;
              return (
                <Collapsible.Root className="pattern-category" key={category}>
                  <Collapsible.Trigger className="category-toggle group gap-2! hover:bg-neutral-100 dark:hover:bg-neutral-800">
                    <CategoryIcon size={17} strokeWidth={1.6} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left">{category}</span>
                    <span className="category-count">{items.length}</span>
                    <ChevronRight
                      size={14}
                      aria-hidden="true"
                      className="text-neutral-400 dark:text-neutral-500 transition-transform duration-200 group-aria-expanded:rotate-90 motion-reduce:transition-none"
                    />
                  </Collapsible.Trigger>
                  <Collapsible.Panel className="pattern-folder">
                    <PatternList items={items} selected={lab?.id} onSelect={choose} />
                  </Collapsible.Panel>
                </Collapsible.Root>
              );
            })}
          </div>
          <div className="sidebar-bottom mt-auto min-[851px]:gap-2">
            <span
              className={`status-dot sidebar-detail shrink-0 border-[1.5px] motion-safe:transition-[background-color,border-color,box-shadow] motion-safe:duration-200 motion-safe:ease-out ${local ? 'border-[#0055ff] bg-[#0055ff] shadow-[0_0_0_3px_#0055ff26] dark:border-blue-500 dark:bg-blue-500 dark:shadow-[0_0_0_3px_#3b82f633]' : 'border-neutral-400 bg-transparent dark:border-neutral-500'}`}
            />
            <div className="sidebar-label min-w-0 flex-1 text-[12px] font-medium leading-5 text-neutral-800 dark:text-neutral-200 [&>small]:mt-1! [&>small]:text-[11px]! [&>small]:font-normal [&>small]:leading-4 [&>small]:text-neutral-500! dark:[&>small]:text-neutral-400!">
              {local ? 'Local runtime connected' : 'Browser workspace'}
              <small>
                {paired
                  ? 'Paired with your machine'
                  : local
                    ? 'Your code runs on your machine'
                    : 'Captures stored on this device'}
              </small>
            </div>
            <ThemeToggle className="sidebar-detail size-8 text-neutral-500 dark:text-neutral-400" />
            <Tooltip.Provider>
              <Tooltip.Root>
                <Tooltip.Trigger
                  aria-label="Runner settings"
                  className="icon-button shrink-0 hover:bg-blue-50! dark:hover:bg-neutral-800! hover:text-blue-700! dark:hover:text-neutral-100!"
                  onClick={() => setSettings(true)}
                >
                  <Settings2 size={16} />
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Positioner side="top" sideOffset={8} className="z-50">
                    <Tooltip.Popup className="rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-2 text-[12px] font-medium text-neutral-800 dark:text-neutral-200 shadow-sm">
                      Runner settings
                    </Tooltip.Popup>
                  </Tooltip.Positioner>
                </Tooltip.Portal>
              </Tooltip.Root>
            </Tooltip.Provider>
          </div>
        </div>
      </aside>
      <main
        className={`main-shell max-w-none! min-w-0 px-4! min-[1101px]:px-6! min-[851px]:mt-1.5 min-[851px]:min-h-[calc(100dvh-6px)] min-[851px]:rounded-tl-[20px] min-[851px]:bg-white dark:min-[851px]:bg-neutral-900 ${sidebarCollapsed ? 'min-[851px]:ml-[52px]! min-[851px]:w-[calc(100%-52px)]!' : ''}`}
      >
        <header className={isHome ? 'sr-only' : 'topbar mb-3! min-h-16! border-b-0! py-3!'}>
          <div className="flex min-w-0 items-center gap-3">
            <h1
              ref={heading}
              tabIndex={-1}
              className="m-0 truncate text-base font-medium tracking-normal focus:outline-none"
            >
              {isHome
                ? 'Home'
                : view === 'Challenges'
                  ? 'Challenges'
                  : demo?.some((run) => run.report === report)
                    ? 'Worker Pool'
                    : (lab?.title ?? 'Scratch experiment')}
            </h1>
          </div>
          {!isHome && report && (
            <button
              type="button"
              className="button small"
              onClick={() => saveFile('experiment.gofunc.json', JSON.stringify(report, null, 2))}
            >
              <Download size={14} />
              Export
            </button>
          )}
        </header>
        {view === 'Compare' && demo && (
          <WorkerPoolComparison
            runs={demo}
            inspect={(capture) => {
              setReport(capture);
              setSource(capture.source ?? starter);
              setEvent(undefined);
              setProgress(100);
              setView('Timeline');
            }}
          />
        )}
        {isHome ? (
          <WorkspaceHome
            catalog={catalog}
            runs={runs}
            local={local}
            error={error}
            onStart={startExperiment}
            onImport={() => {
              importTarget.current = 'main';
              file.current?.click();
            }}
            onChoose={choose}
            onConnect={() => setSettings(true)}
            onRepository={() => setView('Repository')}
            onOpenRun={(capture) => {
              setReport(capture);
              setEvent(undefined);
              if (capture.source) setSource(capture.source);
              setView(capture.trace ? 'Timeline' : capture.profiles ? 'Profiles' : 'Tools');
            }}
          />
        ) : (
          <>
            <div
              className={`control-bar justify-start! border-0! px-0! pt-0! pb-3! ${view === 'Challenges' ? 'hidden!' : ''}`}
            >
              {lab && (
                <div className="variant-group">
                  {['minimal', 'production', 'broken'].map((v) => (
                    <button
                      type="button"
                      className={variant === v ? 'current' : ''}
                      key={v}
                      onClick={() => choose(lab, v)}
                    >
                      <FlaskConical size={14} aria-hidden="true" />
                      {v === 'production' ? 'Realistic' : v[0].toUpperCase() + v.slice(1)}
                    </button>
                  ))}
                </div>
              )}
              <div className="run-controls min-w-0 flex-1! gap-3! [&>button]:ml-auto! [&>label]:gap-2! [&>label]:font-sans! [&>label]:text-[11px]! [&>label]:tracking-normal! [&>label]:text-neutral-500! dark:[&>label]:text-neutral-400! [&>label_button]:min-h-[32px] [&>label_button]:rounded-md [&>label_button]:px-2 [&>label_button]:py-1 [&>label_button]:font-sans! [&>label_button]:text-[12px]! [&>label_button]:shadow-none [&>label_button]:gap-2">
                <label htmlFor="runner-tool">
                  Tool{' '}
                  <WorkspaceSelect
                    id="runner-tool"
                    label="Tool"
                    value={mode}
                    onChange={setMode}
                    options={modes.map((m) => ({
                      value: m,
                      label:
                        m === 'trace' ? 'Run + trace' : m === 'profile' ? 'Collect profiles' : m,
                      disabled: !local && !hostedModes.has(m),
                    }))}
                  />
                </label>
                <label htmlFor="runner-procs">
                  P{' '}
                  <WorkspaceSelect
                    id="runner-procs"
                    label="GOMAXPROCS"
                    value={String(procs)}
                    onChange={(value) => setProcs(Number(value))}
                    options={[1, 2, 4, 8].map((n) => ({ value: String(n), label: String(n) }))}
                  />
                </label>
                <label htmlFor="runner-gogc">
                  GOGC{' '}
                  <WorkspaceSelect
                    id="runner-gogc"
                    label="GOGC"
                    value={String(gogc)}
                    onChange={(value) => setGogc(Number(value))}
                    options={[20, 100, 500].map((n) => ({ value: String(n), label: String(n) }))}
                  />
                </label>
                {busy ? (
                  <button
                    type="button"
                    className="button stop run-experiment-action"
                    ref={runAction}
                    onClick={() => controller.current?.abort()}
                  >
                    <Square size={13} />
                    Stop experiment
                  </button>
                ) : (
                  <button
                    ref={runAction}
                    type="button"
                    className="button primary run-experiment-action"
                    onClick={() => void run()}
                  >
                    <Play size={14} fill="currentColor" />
                    Run experiment
                    <span
                      aria-hidden="true"
                      className="shortcut border-0! ml-3! pl-0! text-[11px]! font-normal! leading-none! opacity-65"
                    >
                      ⌘ ↵
                    </span>
                  </button>
                )}
              </div>
            </div>
            {error && (
              <div
                role="alert"
                className="fixed right-4 bottom-4 z-40 flex w-[400px] max-w-[calc(100vw-32px)] items-start gap-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-[0_4px_20px_#17213a12,0_1px_3px_#17213a08]"
              >
                <CircleHelp
                  size={18}
                  className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="m-0! text-[13px]! font-medium! leading-5! text-neutral-900! dark:text-neutral-100!">
                    {error.startsWith('To execute,')
                      ? 'Connect a runner to execute Go'
                      : 'Could not complete this action'}
                  </p>
                  <p className="m-0! mt-1! text-[12px]! leading-5! text-neutral-500! dark:text-neutral-400! [overflow-wrap:anywhere]">
                    {error.startsWith('To execute,')
                      ? 'Use your local runner or an invited runner. Imported captures stay in this browser.'
                      : error}
                  </p>
                  {error.startsWith('To execute,') && (
                    <button
                      type="button"
                      className="mt-3 inline-flex min-h-[32px] items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-1 text-[12px]! font-medium! text-blue-600! dark:text-neutral-100! shadow-sm hover:bg-blue-50 dark:hover:bg-neutral-800"
                      onClick={() => {
                        setError('');
                        setSettings(true);
                      }}
                    >
                      <Monitor size={14} />
                      Connect runner
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-0 bg-transparent text-neutral-500! dark:text-neutral-400! hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  onClick={() => setError('')}
                >
                  <X size={14} />
                </button>
              </div>
            )}
            {report && !report.source && (
              <div className="notice">
                This capture has no attached source. The editor is a separate scratch program.
              </div>
            )}
            {report?.source && report.source !== source && (
              <div className="notice">
                Source has changed since this capture. Run again to update the evidence.
              </div>
            )}
            {busy && (
              <div className="notice">
                <Loader2 className="spin" size={15} />
                Collecting evidence from the real toolchain…
              </div>
            )}
            <section
              style={
                {
                  '--editor-columns': `minmax(0, ${editorShare}fr) 6px minmax(0, ${100 - editorShare}fr)`,
                } as React.CSSProperties
              }
              className={`workbench min-w-0 min-h-0! rounded-lg! border-t! border-t-neutral-200! ${view === 'Challenges' ? 'challenge-workbench' : 'grid-cols-1! min-[1000px]:grid-cols-[var(--editor-columns)]!'} [&>.source-pane]:min-w-0 [&>.observation-pane]:min-w-0 [&_.cm-theme]:w-full [&_.cm-scroller]:max-w-full`}
            >
              <div className="source-pane border-r-0! [&>.cm-theme]:h-[clamp(300px,calc(100dvh-290px),760px)]!">
                <div className="panel-heading min-h-[40px]! flex-wrap! gap-2 border-b-0! px-3! py-1! font-normal! tracking-normal! [&>span:first-child]:font-medium!">
                  <span>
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
                    main.go
                  </span>
                  <div className="source-actions flex-wrap!">
                    <CopyButton
                      code={source}
                      className="size-[28px]! [--cb-accent:#0055ff] [--cb-gutter:var(--color-muted-foreground)] [--cb-hover-wash:var(--color-muted)] [--cb-plain:var(--color-foreground)] pointer-coarse:size-[40px]! dark:[--cb-accent:#60a5fa] [&_svg]:size-[15px]!"
                    />
                  </div>
                </div>
                <CodeMirror
                  className="cm-theme"
                  value={source}
                  height="100%"
                  theme="none"
                  extensions={editorExtensions[resolvedTheme === 'dark' ? 'dark' : 'light']}
                  onCreateEditor={(v) => {
                    editor.current = v;
                  }}
                  onChange={setSource}
                  readOnly={!local && !!lab}
                  basicSetup={editorSetup}
                />
                {lab && (
                  <div className="parameters">
                    {Object.entries(params).map(([key, value]) => (
                      <label key={key}>
                        {key}
                        <input
                          aria-label={key}
                          type="number"
                          min={key === 'workers' || key === 'jobs' ? 1 : 0}
                          max={key === 'delayMS' ? 100 : 64}
                          value={value}
                          onChange={(e) => changeParam(key as keyof typeof params, +e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                )}
                <details className="prediction">
                  <summary className="flex cursor-pointer items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
                    <CircleHelp size={14} />
                    Predict the outcome
                  </summary>
                  <textarea
                    aria-label="Prediction"
                    placeholder={lab?.question ?? 'Which goroutine do you expect to block first?'}
                    value={prediction}
                    onChange={(e) => setPrediction(e.target.value)}
                  />
                </details>
              </div>
              {view !== 'Challenges' && (
                <hr
                  tabIndex={0}
                  aria-label="Resize code editor"
                  aria-orientation="vertical"
                  aria-valuemin={30}
                  aria-valuemax={75}
                  aria-valuenow={Math.round(editorShare)}
                  aria-valuetext={`Code editor ${Math.round(editorShare)} percent`}
                  title="Drag to resize. Arrow keys adjust width; double-click resets."
                  className="relative m-0! h-auto! w-full! self-stretch border-0! hidden touch-none cursor-col-resize select-none bg-transparent min-[1000px]:block before:absolute before:inset-y-0 before:left-1/2 before:w-px before:bg-neutral-200/50 hover:bg-blue-50 dark:hover:bg-neutral-800 hover:before:bg-blue-500 focus-visible:bg-blue-50 dark:focus-visible:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-blue-500"
                  onDoubleClick={() => setEditorShare(58)}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    const bounds = event.currentTarget.parentElement?.getBoundingClientRect();
                    if (!bounds) return;
                    event.preventDefault();
                    splitBounds.current = { left: bounds.left, width: bounds.width };
                    event.currentTarget.focus();
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={(event) => {
                    if (
                      !event.currentTarget.hasPointerCapture(event.pointerId) ||
                      !splitBounds.current
                    )
                      return;
                    const { left, width } = splitBounds.current;
                    if (width > 0)
                      setEditorShare(
                        Math.max(30, Math.min(75, ((event.clientX - left) / width) * 100)),
                      );
                  }}
                  onPointerUp={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId))
                      event.currentTarget.releasePointerCapture(event.pointerId);
                    splitBounds.current = null;
                  }}
                  onLostPointerCapture={() => {
                    splitBounds.current = null;
                  }}
                  onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                    event.preventDefault();
                    setEditorShare((value) =>
                      event.key === 'Home'
                        ? 30
                        : event.key === 'End'
                          ? 75
                          : Math.max(
                              30,
                              Math.min(75, value + (event.key === 'ArrowRight' ? 2 : -2)),
                            ),
                    );
                  }}
                />
              )}
              <div
                className="observation-pane [container-type:inline-size]"
                data-has-results={Boolean(
                  view === 'Timeline' || view === 'G-M-P'
                    ? trace
                    : view === 'Profiles'
                      ? Object.keys(report?.profiles ?? {}).length
                      : view === 'Memory & GC'
                        ? Object.keys(report?.stats ?? {}).length ||
                          metricEvents.length ||
                          Object.keys(report?.profiles ?? {}).length
                        : view === 'Compare'
                          ? previous && report
                          : view === 'Distributed'
                            ? distributed.length
                            : view === 'Learn' || view === 'Challenges'
                              ? false
                              : report && !report.error,
                )}
              >
                <div className="view-tabs">
                  {views.slice(0, 4).map((v) => (
                    <Link
                      className={view === v ? 'active' : ''}
                      aria-current={view === v ? 'page' : undefined}
                      key={v}
                      to={viewURL(v)}
                    >
                      {v}
                    </Link>
                  ))}
                  <WorkspaceViewMenu view={view} onSelect={setView} />
                </div>
                <LabScrollArea>
                  <div className="results-layout" data-inspecting={Boolean(event && inspectorOpen)}>
                    <div className="results-primary">
                      {view === 'Challenges' && (
                        <Challenges
                          challengeId={challengeId}
                          repo={repo}
                          setRepo={setRepo}
                          local={local}
                          onPrepare={(path, trace) => {
                            setCommand(
                              JSON.stringify([
                                'go',
                                'test',
                                ...(trace ? [] : ['-race']),
                                `./${path}`,
                              ]),
                            );
                            setEntry('.');
                            setMode(trace ? 'trace' : 'run');
                            setView('Repository');
                          }}
                        />
                      )}
                      {view === 'Timeline' &&
                        (trace ? (
                          <>
                            <div className="timeline-guide">
                              <h3>Goroutine activity</h3>
                              <p>Select an interval to inspect its state, duration, and stack.</p>
                            </div>
                            <div className="trace-toolbar">
                              <span className="live-label">
                                <span />
                                Captured trace
                              </span>
                              <input
                                aria-label="Filter goroutines"
                                placeholder="Filter goroutines…"
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                              />
                              <label className="checkbox">
                                <input
                                  type="checkbox"
                                  checked={runtimeRows}
                                  onChange={(e) => setRuntimeRows(e.target.checked)}
                                />
                                Include runtime rows
                              </label>
                            </div>
                            <div className="waterfall-controls">
                              <span className="mr-auto text-[12px] text-neutral-600 dark:text-neutral-400">
                                {visible.length} of {trace.goroutines.length} goroutines
                              </span>
                              <TimelineZoom zoom={timelineZoom} onZoom={zoomTimeline} />
                            </div>
                            <section
                              className="waterfall"
                              style={laneStyle}
                              ref={waterfallViewport}
                              aria-label="Goroutine waterfall"
                              // biome-ignore lint/a11y/noNoninteractiveTabindex: The scrollable waterfall needs keyboard access.
                              tabIndex={0}
                            >
                              <div
                                style={{
                                  width: `calc(var(--lane-label) + (100% - var(--lane-label)) * ${timelineZoom})`,
                                  minWidth: 360,
                                }}
                              >
                                <div className="waterfall-line waterfall-axis">
                                  <span className="waterfall-label text-[12px]">Goroutine</span>
                                  <WaterfallTicks count={tickCount} duration={trace.duration} />
                                </div>
                                <CounterRow
                                  label="Heap"
                                  series={[
                                    { points: heapPoints, color: memorySeries[0].color },
                                    {
                                      points: heapGoalPoints,
                                      color: memorySeries[1].color,
                                      dashed: true,
                                    },
                                  ]}
                                  format={memorySize}
                                  duration={trace.duration}
                                  end={(trace.duration * progress) / 100}
                                />
                                <CounterRow
                                  label="Goroutines"
                                  series={[{ points: goroutineCounts, color: '#059669' }]}
                                  format={String}
                                  duration={trace.duration}
                                  end={(trace.duration * progress) / 100}
                                />
                                {visible.map((g) => (
                                  <div
                                    className="waterfall-line"
                                    key={g.id}
                                    data-selected={event?.g === g.id}
                                  >
                                    <button
                                      type="button"
                                      className="waterfall-label"
                                      title={g.name}
                                      aria-label={`Inspect intervals for G${g.id}`}
                                      onClick={() => {
                                        const first = g.segments.find(
                                          (segment) =>
                                            segment.end > segment.start &&
                                            segment.state !== 'NotExist' &&
                                            eventsById.has(segment.event),
                                        );
                                        const recorded = first && eventsById.get(first.event);
                                        if (recorded) {
                                          setPlaying(false);
                                          selectEvent(recorded);
                                        }
                                      }}
                                    >
                                      <strong>G{g.id}</strong>
                                      <small>{shortName(g.name) || 'Unnamed goroutine'}</small>
                                    </button>
                                    <div className="waterfall-track">
                                      {g.segments
                                        .filter(
                                          (s) =>
                                            s.start < (trace.duration * progress) / 100 &&
                                            s.end > s.start &&
                                            s.state !== 'NotExist',
                                        )
                                        .map((s, i) => {
                                          const recorded = eventsById.get(s.event);
                                          const label = `G${g.id}: ${s.state}${recorded?.reason ? ` (${recorded.reason})` : ''}, ${ns(s.start)} to ${ns(s.end)}, duration ${ns(s.end - s.start)}${s.open ? ', capture boundary' : ''}`;
                                          return (
                                            <button
                                              type="button"
                                              key={i}
                                              className={`segment ${event?.id === s.event ? 'chosen' : ''}`}
                                              style={{
                                                left: `${(s.start / Math.max(1, trace.duration)) * 100}%`,
                                                width: `${((Math.min(s.end, (trace.duration * progress) / 100) - s.start) / Math.max(1, trace.duration)) * 100}%`,
                                                background:
                                                  s.state === 'Waiting'
                                                    ? waitColor(recorded?.reason)
                                                    : waterfallColor(s.state),
                                              }}
                                              title={label}
                                              aria-label={label}
                                              aria-pressed={event?.id === s.event}
                                              disabled={!recorded}
                                              onClick={() => {
                                                setPlaying(false);
                                                if (recorded) selectEvent(recorded);
                                              }}
                                            >
                                              <span className="segment-label">
                                                {s.state === 'Waiting'
                                                  ? recorded?.reason || 'waiting'
                                                  : s.state === 'Syscall'
                                                    ? 'syscall'
                                                    : ''}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      {progress < 100 && (
                                        <span
                                          className="waterfall-playhead"
                                          style={{ left: `${progress}%` }}
                                        />
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                              {!visible.length && (
                                <p className="p-4 text-[13px] text-neutral-600 dark:text-neutral-400">
                                  No goroutines match these filters.
                                </p>
                              )}
                            </section>
                            <div className="interval-detail">
                              {event && selectedInterval ? (
                                <>
                                  <strong>
                                    G{event.g} · {selectedInterval.state} ·{' '}
                                    {ns(selectedInterval.end - selectedInterval.start)}
                                  </strong>
                                  <p>
                                    {ns(selectedInterval.start)} to {ns(selectedInterval.end)}
                                    {selectedInterval.open ? ' · Ends at the capture boundary' : ''}
                                  </p>
                                  {event.reason && <p>{event.reason}</p>}
                                </>
                              ) : (
                                <p>Select an interval or goroutine to inspect its activity.</p>
                              )}
                              {selectedSegmentIndex >= 0 && (
                                <div className="interval-navigation">
                                  <button
                                    type="button"
                                    aria-label="Previous interval"
                                    disabled={selectedSegmentIndex === 0}
                                    onClick={() => {
                                      setPlaying(false);
                                      selectEvent(
                                        eventsById.get(
                                          selectedSegments[selectedSegmentIndex - 1].event,
                                        )!,
                                      );
                                    }}
                                  >
                                    <ArrowLeft size={14} />
                                  </button>
                                  <span>
                                    Interval {selectedSegmentIndex + 1} of {selectedSegments.length}{' '}
                                    · G{event?.g}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Next interval"
                                    disabled={selectedSegmentIndex === selectedSegments.length - 1}
                                    onClick={() => {
                                      setPlaying(false);
                                      selectEvent(
                                        eventsById.get(
                                          selectedSegments[selectedSegmentIndex + 1].event,
                                        )!,
                                      );
                                    }}
                                  >
                                    <ArrowRight size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="timeline-footer">
                              <div className="legend">
                                {['Running', 'Runnable', 'Syscall'].map((s) => (
                                  <span key={s}>
                                    <i style={{ background: waterfallColor(s) }} />
                                    {s}
                                  </span>
                                ))}
                                {waitReasons.map((reason) => (
                                  <span key={reason}>
                                    <i style={{ background: waitColor(reason) }} />
                                    {reason ? `Waiting: ${reason}` : 'Waiting'}
                                  </span>
                                ))}
                              </div>
                              <div className="trace-transport">
                                <button
                                  type="button"
                                  className="transport-step"
                                  aria-label="Previous recorded event"
                                  title="Previous recorded event"
                                  disabled={!previousPlaybackEvent}
                                  onClick={() => stepPlayback(previousPlaybackEvent)}
                                >
                                  <ArrowLeft size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="playback-button"
                                  title={
                                    playing ? 'Pause captured timeline' : 'Play captured timeline'
                                  }
                                  aria-label={
                                    playing ? 'Pause captured timeline' : 'Play captured timeline'
                                  }
                                  aria-pressed={playing}
                                  onClick={() => {
                                    if (progress >= 100) setProgress(0);
                                    setPlaying(!playing);
                                  }}
                                >
                                  {playing ? <Pause size={14} /> : <Play size={14} />}
                                  <span>
                                    {playing ? 'Pause' : progress >= 100 ? 'Replay' : 'Play'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="transport-step"
                                  aria-label="Next recorded event"
                                  title="Next recorded event"
                                  disabled={!nextPlaybackEvent}
                                  onClick={() => stepPlayback(nextPlaybackEvent)}
                                >
                                  <ArrowRight size={14} />
                                </button>
                                <NumberField.Root
                                  className="trace-position"
                                  min={0}
                                  max={trace.duration / 1000}
                                  step="any"
                                  value={playbackTime / 1000}
                                  format={{ maximumFractionDigits: 3, useGrouping: false }}
                                  onValueChange={(value) => {
                                    if (value === null) return;
                                    setPlaying(false);
                                    setProgress(
                                      Math.max(
                                        0,
                                        Math.min(
                                          100,
                                          (value * 100000) / Math.max(1, trace.duration),
                                        ),
                                      ),
                                    );
                                  }}
                                >
                                  <NumberField.Input aria-label="Playback time in microseconds" />
                                  <span>µs</span>
                                </NumberField.Root>
                                <output aria-label="Capture duration">
                                  of {ns(trace.duration)}
                                </output>
                                <progress
                                  className="trace-progress"
                                  aria-label="Trace playback progress"
                                  max={100}
                                  value={progress}
                                />
                              </div>
                            </div>
                            <div className="stats-strip chart-summary">
                              <Metric label="Goroutines" value={String(trace.goroutines.length)} />
                              <Metric label="Trace duration" value={ns(trace.duration)} />
                              <Metric label="Events" value={trace.events.length.toLocaleString()} />
                              <Metric label="Total waiting" value={ns(waitingTime(trace))} />
                            </div>
                            <details className="chart-notes">
                              <summary>How totals are calculated</summary>
                              <p>
                                Totals include hidden rows. Waiting is summed across goroutines and
                                can exceed the capture duration. Waiting alone does not indicate a
                                leak.
                              </p>
                            </details>
                            {trace.incomplete && (
                              <div className="notice error">
                                Partial capture. Missing intervals cannot be reconstructed reliably.
                              </div>
                            )}
                          </>
                        ) : (
                          <Empty
                            icon={<Activity size={30} />}
                            title="No execution captured"
                            text="Capture a run to see when each goroutine runs, waits, or becomes ready. Filter the timeline by goroutine and select an interval to inspect the recorded event. Playback follows the captured run."
                            action={
                              <button
                                type="button"
                                className="button"
                                onClick={() => void run({ mode: 'trace' })}
                              >
                                <Play size={14} />
                                Capture a trace
                              </button>
                            }
                          />
                        ))}
                      {view === 'G-M-P' &&
                        (trace ? (
                          <>
                            <div className="section-intro">
                              <h2>Scheduler</h2>
                              <p>
                                Each row is a runtime processor (P). A bar shows which goroutine ran
                                on it and when; hover to see the thread (M). Select a bar or a
                                goroutine below to inspect its recorded events and stack. These IDs
                                describe observations during this capture, not permanent
                                assignments.
                              </p>
                            </div>
                            {processorRows.length > 0 && (
                              <>
                                <div className="waterfall-controls">
                                  <span className="mr-auto text-[12px] text-neutral-600 dark:text-neutral-400">
                                    {processorRows.length} processors
                                  </span>
                                  <TimelineZoom zoom={timelineZoom} onZoom={zoomTimeline} />
                                </div>
                                <section
                                  className="waterfall processor-lanes"
                                  style={laneStyle}
                                  ref={processorViewport}
                                  aria-label="Goroutines running on each processor"
                                  // biome-ignore lint/a11y/noNoninteractiveTabindex: The scrollable processor lanes need keyboard access.
                                  tabIndex={0}
                                >
                                  <div
                                    style={{
                                      width: `calc(var(--lane-label) + (100% - var(--lane-label)) * ${timelineZoom})`,
                                      minWidth: 360,
                                    }}
                                  >
                                    <div className="waterfall-line waterfall-axis">
                                      <span className="waterfall-label text-[12px]">Processor</span>
                                      <WaterfallTicks count={tickCount} duration={trace.duration} />
                                    </div>
                                    {processorRows.map(({ p, runs, goroutines }) => (
                                      <div
                                        className="waterfall-line"
                                        key={p}
                                        data-selected={runs.some(
                                          ({ segment }) => segment.event === event?.id,
                                        )}
                                      >
                                        <span className="waterfall-label">
                                          <strong>P{p}</strong>
                                          <small>
                                            {goroutines}{' '}
                                            {goroutines === 1 ? 'goroutine' : 'goroutines'}
                                          </small>
                                        </span>
                                        <div className="waterfall-track">
                                          {runs.map(({ g, segment }) => {
                                            const recorded = eventsById.get(segment.event);
                                            const label = `P${p}: G${g} running on M${segment.m}, ${ns(segment.start)} to ${ns(segment.end)}, duration ${ns(segment.end - segment.start)}`;
                                            return (
                                              <button
                                                type="button"
                                                key={segment.event}
                                                className={`segment ${event?.id === segment.event ? 'chosen' : ''}`}
                                                style={{
                                                  left: `${(segment.start / Math.max(1, trace.duration)) * 100}%`,
                                                  width: `${((segment.end - segment.start) / Math.max(1, trace.duration)) * 100}%`,
                                                  background: goroutineColor(g),
                                                }}
                                                title={label}
                                                aria-label={label}
                                                aria-pressed={event?.id === segment.event}
                                                disabled={!recorded}
                                                onClick={() => recorded && selectEvent(recorded)}
                                              >
                                                <span className="segment-label">G{g}</span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </section>
                              </>
                            )}
                            <div className="scheduler-toolbar">
                              <input
                                aria-label="Filter scheduler goroutines"
                                placeholder="Find a goroutine…"
                                value={filter}
                                onChange={(e) => {
                                  setFilter(e.target.value);
                                  setSchedulerPage(0);
                                }}
                              />
                              <span>{schedulerRows.length} goroutines</span>
                            </div>
                            {event && (
                              <button
                                type="button"
                                className="mobile-inspector-link"
                                onClick={() => {
                                  setInspectorOpen(true);
                                  const toggle =
                                    feedbackRoot.current?.querySelector<HTMLButtonElement>(
                                      '.inspector-toggle',
                                    );
                                  toggle?.focus();
                                  toggle?.scrollIntoView({ block: 'start', behavior: 'instant' });
                                }}
                              >
                                Inspect selected event <ArrowRight size={14} />
                              </button>
                            )}

                            <section
                              className="result-table-scroll"
                              aria-label="Goroutine runtime observations"
                              // biome-ignore lint/a11y/noNoninteractiveTabindex: Allow keyboard scrolling of the results table.
                              tabIndex={0}
                            >
                              <table className="gmp-table text-left">
                                <caption className="sr-only">
                                  Recorded running and waiting time per goroutine, with observed
                                  processors; hover a processor list for thread IDs
                                </caption>
                                <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400">
                                  <tr>
                                    {['Goroutine', 'Run · wait', 'P'].map((label) => (
                                      <th
                                        scope="col"
                                        key={label}
                                        className="px-3 py-3 font-medium whitespace-nowrap"
                                      >
                                        {label}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {schedulerRows
                                    .slice(
                                      schedulerCurrentPage * 10,
                                      (schedulerCurrentPage + 1) * 10,
                                    )
                                    .map((goroutine) => {
                                      const running = goroutine.segments.filter(
                                        (segment) => segment.state === 'Running',
                                      );
                                      const waiting = goroutine.segments.filter(
                                        (segment) => segment.state === 'Waiting',
                                      );
                                      const duration = (segments: typeof running) =>
                                        segments.reduce(
                                          (total, segment) =>
                                            total + Math.max(0, segment.end - segment.start),
                                          0,
                                        );
                                      const processors = [
                                        ...new Set(
                                          running
                                            .map((segment) => segment.p)
                                            .filter((id) => id >= 0),
                                        ),
                                      ];
                                      const threads = [
                                        ...new Set(
                                          running
                                            .map((segment) => segment.m)
                                            .filter((id) => id >= 0),
                                        ),
                                      ];
                                      const firstRecorded =
                                        running[0] ??
                                        goroutine.segments.find((segment) =>
                                          eventsById.has(segment.event),
                                        );
                                      const recorded = firstRecorded
                                        ? eventsById.get(firstRecorded.event)
                                        : undefined;
                                      return (
                                        <tr
                                          key={goroutine.id}
                                          data-selected={event?.g === goroutine.id}
                                          className={
                                            event?.g === goroutine.id
                                              ? 'bg-neutral-100 dark:bg-neutral-800'
                                              : 'border-t border-neutral-100 dark:border-neutral-800'
                                          }
                                        >
                                          <td className="px-3 py-3">
                                            <button
                                              type="button"
                                              disabled={!recorded}
                                              className="inline-flex min-h-[32px] items-center gap-2 rounded text-left hover:underline"
                                              onClick={() => recorded && selectEvent(recorded)}
                                              title={goroutine.name || `Goroutine ${goroutine.id}`}
                                            >
                                              <span className="goroutine-dot" aria-hidden="true" />G
                                              {goroutine.id}
                                            </button>
                                          </td>
                                          <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                                            {ns(duration(running))} · {ns(duration(waiting))}
                                            <span className="runwait" aria-hidden="true">
                                              {[running, waiting].map((segments, i) => (
                                                <i
                                                  key={i}
                                                  style={{
                                                    width: `${(duration(segments) / Math.max(1, trace.duration)) * 100}%`,
                                                    background: waterfallColor(
                                                      i ? 'Waiting' : 'Running',
                                                    ),
                                                  }}
                                                />
                                              ))}
                                            </span>
                                          </td>
                                          <td className="px-3 py-3 text-neutral-500 dark:text-neutral-400">
                                            <span
                                              className="observed-ids"
                                              title={`Threads: ${threads.map((id) => `M${id}`).join(', ') || 'none recorded'}`}
                                            >
                                              {processors.map((id) => `P${id}`).join(', ') || '—'}
                                            </span>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                </tbody>
                              </table>
                            </section>
                            {trace.incomplete && (
                              <p className="callout">
                                Partial capture: totals include only recorded intervals.
                              </p>
                            )}
                            <nav className="result-pagination" aria-label="Goroutine pages">
                              <span>
                                Page {schedulerCurrentPage + 1} of {schedulerPages}
                              </span>
                              <button
                                type="button"
                                aria-label="Previous goroutine page"
                                disabled={schedulerCurrentPage === 0}
                                onClick={() => setSchedulerPage(schedulerCurrentPage - 1)}
                              >
                                <ArrowLeft size={14} />
                              </button>
                              <button
                                type="button"
                                aria-label="Next goroutine page"
                                disabled={schedulerCurrentPage + 1 >= schedulerPages}
                                onClick={() => setSchedulerPage(schedulerCurrentPage + 1)}
                              >
                                <ArrowRight size={14} />
                              </button>
                            </nav>
                            <details className="result-disclosure">
                              <summary className="cursor-pointer text-sm font-medium">
                                Recorded running events
                              </summary>
                              <EventList
                                events={trace.events.filter((e) => e.to === 'Running')}
                                select={selectEvent}
                              />
                            </details>
                            <details className="result-disclosure">
                              <summary className="cursor-pointer text-sm font-medium">
                                Goroutine creation relationships
                              </summary>
                              <div className="creation-graph">
                                {trace.goroutines
                                  .filter((g) => g.parent >= 0)
                                  .map((g) => (
                                    <button
                                      type="button"
                                      key={g.id}
                                      onClick={() => {
                                        const e = trace.events.find(
                                          (e) => e.g === g.id && e.from === 'NotExist',
                                        );
                                        if (e) selectEvent(e);
                                      }}
                                    >
                                      G{g.parent}
                                      <ArrowRight size={13} />G{g.id}
                                    </button>
                                  ))}
                              </div>
                            </details>
                          </>
                        ) : (
                          <Empty
                            icon={<Boxes size={30} />}
                            title="See how Go schedules goroutines"
                            text="G means goroutine, M means operating-system thread, and P is the runtime resource a thread needs to execute Go code. Capture a trace to inspect running and waiting times and the thread and processor IDs recorded for each goroutine."
                            action={
                              <button
                                type="button"
                                className="button"
                                onClick={() => void run({ mode: 'trace' })}
                              >
                                <Play size={14} />
                                Capture a scheduler trace
                              </button>
                            }
                          />
                        ))}
                      {view === 'Memory & GC' && (
                        <>
                          <div className="section-intro">
                            <div
                              className="memory-intro-icon mx-auto mb-2 flex size-10 items-center justify-center text-[#0055ff]"
                              aria-hidden="true"
                            >
                              <MemoryStick size={30} />
                            </div>
                            <h2>Memory & garbage collection</h2>
                            <p>
                              Collect profiles to find functions that allocate memory, or run with
                              GC diagnostics to inspect collection activity. Change GOGC and repeat
                              the run to compare results. Use escape analysis to inspect
                              heap-allocation decisions. Profiling adds overhead.
                            </p>
                          </div>
                          {metricEvents.length > 0 && (
                            <>
                              <MemoryTrend
                                events={metricEvents}
                                duration={trace!.duration}
                                selected={event?.id}
                                onSelect={selectEvent}
                              />
                              <EventList
                                events={trace!.events.filter(
                                  (e) => e.kind.includes('Range') && e.detail.includes('GC'),
                                )}
                                select={selectEvent}
                              />
                            </>
                          )}
                          {report && (
                            <details className="chart-notes">
                              <summary>Run statistics</summary>
                              <div className="stats-grid chart-summary">
                                {Object.entries(report?.stats ?? {}).map(([key, value]) => (
                                  <Metric
                                    key={key}
                                    label={key}
                                    value={
                                      typeof value === 'number' ? value.toLocaleString() : value
                                    }
                                  />
                                ))}
                              </div>
                            </details>
                          )}
                          <div className="memory-actions compact-actions">
                            <button
                              type="button"
                              className="button"
                              onClick={() => void run({ mode: 'profile' })}
                            >
                              <Layers size={15} aria-hidden="true" />
                              Collect memory profiles
                            </button>
                            <button
                              type="button"
                              className="button"
                              onClick={() => void run({ mode: 'gc' })}
                            >
                              <Activity size={15} aria-hidden="true" />
                              Run with GC diagnostics
                            </button>
                            <button
                              type="button"
                              className="button"
                              onClick={() => {
                                setMode('escape');
                                setView('Compiler');
                              }}
                            >
                              <Braces size={15} aria-hidden="true" />
                              Inspect escape analysis
                            </button>
                          </div>
                        </>
                      )}
                      {view === 'Tools' && (
                        <>
                          <div className="section-intro">
                            <h2>Go engineering tools</h2>
                            <p>
                              Choose a Go tool, read its command description, then run it against
                              the editor or a local repository. Inspect the output and any generated
                              artifacts below. Available tools depend on the connected runner and
                              its Go version.
                            </p>
                          </div>
                          <div className="mt-6 flex flex-wrap items-center justify-start gap-2 [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg! [&>button]:px-4! [&>button]:text-[14px]! [&>button:disabled]:border-neutral-200! dark:[&>button:disabled]:border-neutral-800! [&>button:disabled]:bg-neutral-100! dark:[&>button:disabled]:bg-neutral-800! [&>button:disabled]:text-neutral-500! dark:[&>button:disabled]:text-neutral-400! [&>button:disabled]:opacity-100!">
                            {modes.map((m) => (
                              <button
                                type="button"
                                key={m}
                                className={`button ${mode === m ? 'primary' : ''}`}
                                disabled={!local && !hostedModes.has(m)}
                                onClick={() => setMode(m)}
                              >
                                <Settings2 size={14} aria-hidden="true" />
                                {m}
                              </button>
                            ))}
                          </div>
                          <p className="callout">{toolHelp[mode]}</p>
                          {local && (
                            <div className="form-stack">
                              <label>
                                Repository directory · leave empty to use the editor
                                <input
                                  value={repo}
                                  onChange={(e) => setRepo(e.target.value)}
                                  placeholder="/absolute/path/to/repository"
                                />
                              </label>
                              <label>
                                Package entry
                                <input value={entry} onChange={(e) => setEntry(e.target.value)} />
                              </label>
                              {mode === 'tool' && (
                                <label>
                                  Explicit go tool command · JSON argument array
                                  <input
                                    value={command}
                                    onChange={(e) => setCommand(e.target.value)}
                                    placeholder={'["go","tool","pprof","-top","cpu.pprof"]'}
                                  />
                                </label>
                              )}
                              {(mode === 'fuzz' || mode === 'ssa') && (
                                <label>
                                  {mode === 'fuzz' ? 'Fuzz target' : 'SSA function'}
                                  <input value={fn} onChange={(e) => setFn(e.target.value)} />
                                </label>
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            className="button primary"
                            disabled={busy}
                            onClick={() => void run()}
                          >
                            <Play size={15} aria-hidden="true" />
                            Run {mode}
                          </button>
                          <ToolEvidence report={report} />
                        </>
                      )}
                      {view === 'Profiles' && (
                        <ProfileView
                          profiles={report?.profiles}
                          onRun={() => void run({ mode: 'profile' })}
                        />
                      )}
                      {view === 'Compiler' && (
                        <>
                          <div className="section-intro">
                            <h2>Inspect compiler output</h2>
                            <p>
                              Use escape analysis to see which values move to the heap and which
                              functions Go can inline. View assembly for generated instructions, or
                              enter a function name to inspect SSA. Results depend on your Go
                              version and build flags.
                            </p>
                          </div>
                          <div className="compiler-actions compact-actions">
                            {['escape', 'asm', 'ssa'].map((m) => (
                              <button
                                type="button"
                                key={m}
                                className="button"
                                onClick={() => void run({ mode: m, function: fn })}
                              >
                                <Braces size={14} aria-hidden="true" />
                                {m === 'escape'
                                  ? 'Escape + inlining'
                                  : m === 'asm'
                                    ? 'Assembly'
                                    : 'SSA'}
                              </button>
                            ))}
                            <label className="compiler-function">
                              SSA function
                              <input
                                aria-label="SSA function"
                                value={fn}
                                onChange={(e) => setFn(e.target.value)}
                                placeholder="main"
                              />
                            </label>
                          </div>
                          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Horizontal compiler output must be scrollable with the keyboard. */}
                          <pre className="tool-output compiler-output" tabIndex={0}>
                            {report?.output || 'Run a compiler tool to inspect its output.'}
                          </pre>
                          {report?.artifacts?.['ssa.html'] && (
                            <button
                              type="button"
                              className="button"
                              onClick={() =>
                                saveFile(
                                  'ssa.html',
                                  atob(report.artifacts!['ssa.html']),
                                  'text/html',
                                )
                              }
                            >
                              Download compiler SSA document
                              <Download size={14} />
                            </button>
                          )}
                        </>
                      )}
                      {(view === 'Learn' || view === 'Interview') &&
                        (lab ? (
                          <>
                            <div className="section-intro">
                              <span className="tag">{lab.category}</span>
                              <h2>{view === 'Interview' ? lab.question : lab.title}</h2>
                              <p>{lab.description}</p>
                            </div>
                            <div className="concept-diagram">
                              <GitBranch size={20} />
                              <span>{lab.diagram}</span>
                              <small>Conceptual structure, not a runtime observation</small>
                            </div>
                            {variant === 'production' && (
                              <p className="callout">{lab.productionNote}</p>
                            )}
                            <div className="lesson [&_h3]:text-[15px] [&_h3]:leading-snug [&_li+li]:mt-1 [&_textarea]:mt-2 [&_textarea]:text-[16px]">
                              <h3>Try an experiment</h3>
                              <ol>
                                {lab.experiments.map((s) => (
                                  <li key={s}>{s}</li>
                                ))}
                              </ol>
                              <h3>Explain what you observed</h3>
                              <p>{lab.exercise}</p>
                              <textarea
                                aria-label="Interview answer"
                                placeholder="Your reasoning, evidence, and remaining uncertainty…"
                                value={prediction}
                                onChange={(e) => setPrediction(e.target.value)}
                              />
                              <button
                                type="button"
                                className="button"
                                onClick={() => setShowAnswer(!showAnswer)}
                              >
                                {showAnswer ? 'Hide explanation' : 'Reveal explanation'}
                                <ChevronDown size={14} />
                              </button>
                              <MotionPresence present={showAnswer} kind="answer" className="answer">
                                {lab.answer}
                              </MotionPresence>
                              <h3>Break this pattern</h3>
                              <button
                                type="button"
                                className="button"
                                onClick={() => choose(lab, 'broken')}
                              >
                                Load the broken variant
                                <ArrowUpRight size={14} />
                              </button>
                              <h3>Prerequisites</h3>
                              <div className="flex flex-wrap items-center justify-start gap-2 [&>a]:min-h-[44px] [&>a]:justify-center [&>a]:gap-2 [&>a]:rounded-lg! [&>a]:px-4! [&>a]:text-[14px]!">
                                {lab.prerequisites.map((id) => (
                                  <Link
                                    key={id}
                                    to={`/labs/${id}`}
                                    className="text-button inline-flex items-center gap-2"
                                  >
                                    <BookOpen size={14} aria-hidden="true" />
                                    {catalog.find((l) => l.id === id)?.title ?? id}
                                  </Link>
                                ))}
                              </div>
                              <h3>Primary references</h3>
                              {lab.references.map((url) => (
                                <a
                                  className="reference-link"
                                  href={url}
                                  key={url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {new URL(url).hostname + new URL(url).pathname}
                                  <ArrowUpRight size={12} />
                                </a>
                              ))}
                            </div>
                          </>
                        ) : (
                          <Empty
                            icon={<BookOpen size={30} />}
                            title="Try a concurrency pattern"
                            text="Choose a concurrency pattern to read its Go code and explanation. Run the suggested experiments, change the example, and compare the trace. Use the questions to explain what happened and check your understanding."
                            action={
                              catalog[0] && (
                                <button
                                  type="button"
                                  className="button"
                                  onClick={() => choose(catalog[0])}
                                >
                                  <FileCode2 size={14} />
                                  Open the first example
                                </button>
                              )
                            }
                          />
                        ))}
                      {view === 'Compare' && (
                        <>
                          <div className="section-intro">
                            <h2>Compare experiment results</h2>
                            <p>
                              Run an experiment twice or import a second report to compare durations
                              and goroutine counts. Change the processor count to test parallelism.
                              Timing includes instrumentation overhead, and waiting time sums across
                              goroutines. These results are not a controlled benchmark.
                            </p>
                          </div>
                          {previous && report ? (
                            <table>
                              <thead>
                                <tr>
                                  <th>Measurement</th>
                                  <th>Previous</th>
                                  <th>Current</th>
                                </tr>
                              </thead>
                              <tbody>
                                {[
                                  [
                                    'Wall time',
                                    `${previous.durationMs.toFixed(1)} ms`,
                                    `${report.durationMs.toFixed(1)} ms`,
                                  ],
                                  [
                                    'Trace duration',
                                    ns(previous.trace?.duration ?? 0),
                                    ns(report.trace?.duration ?? 0),
                                  ],
                                  [
                                    'Goroutines',
                                    previous.trace?.goroutines.length ?? 'n/a',
                                    report.trace?.goroutines.length ?? 'n/a',
                                  ],
                                  [
                                    'Waiting sum',
                                    ns(waitingTime(previous.trace)),
                                    ns(waitingTime(report.trace)),
                                  ],
                                  [
                                    'Allocations',
                                    previous.stats?.allocObjects ?? 'n/a',
                                    report.stats?.allocObjects ?? 'n/a',
                                  ],
                                  [
                                    'GC cycles',
                                    previous.stats?.gcCycles ?? 'n/a',
                                    report.stats?.gcCycles ?? 'n/a',
                                  ],
                                ].map(([label, a, b]) => (
                                  <tr key={label}>
                                    <td>{label}</td>
                                    <td>{a}</td>
                                    <td>{b}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            <p className="callout">
                              Run at least two experiments or import a second report.
                            </p>
                          )}
                          <div className="mt-6 flex flex-wrap items-center justify-start gap-2 [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg! [&>button]:px-4! [&>button]:text-[14px]! [&>button:disabled]:border-neutral-200! dark:[&>button:disabled]:border-neutral-800! [&>button:disabled]:bg-neutral-100! dark:[&>button:disabled]:bg-neutral-800! [&>button:disabled]:text-neutral-500! dark:[&>button:disabled]:text-neutral-400! [&>button:disabled]:opacity-100!">
                            {[1, 2, 4, 8].map((n) => (
                              <button
                                type="button"
                                key={n}
                                disabled={busy}
                                className="button"
                                onClick={() => void run({ gomaxprocs: n })}
                              >
                                <Play size={14} aria-hidden="true" />
                                Run with P={n}
                              </button>
                            ))}
                          </div>
                          <h3 className="subheading">Session captures</h3>
                          {runs.map((r, i) => (
                            <button
                              type="button"
                              className="run-entry"
                              key={i}
                              onClick={() => {
                                setPrevious(report);
                                setReport(r);
                              }}
                            >
                              <span>
                                <Activity
                                  size={14}
                                  className="mr-2 inline-block"
                                  aria-hidden="true"
                                />
                                #{i + 1} · {r.mode}
                              </span>
                              <span>
                                {r.durationMs.toFixed(1)} ms · {r.error ? 'failed' : 'completed'}
                              </span>
                            </button>
                          ))}
                        </>
                      )}
                      {view === 'Repository' && (
                        <>
                          <div className="section-intro">
                            <h2>Run a local Go project</h2>
                            <p>
                              Connect a local runner, enter your repository path, and supply a Go
                              command as a JSON argument array. The runner instruments and executes
                              a disposable copy with your user permissions. Start any required
                              services before running the experiment.
                            </p>
                          </div>
                          <div className="form-stack">
                            <label>
                              Repository directory
                              <input
                                placeholder="/absolute/path/to/repository"
                                value={repo}
                                onChange={(e) => setRepo(e.target.value)}
                              />
                            </label>
                            <label>
                              Command arguments · JSON array
                              <input value={command} onChange={(e) => setCommand(e.target.value)} />
                            </label>
                            <label>
                              Main package directory · for automatic instrumentation
                              <input value={entry} onChange={(e) => setEntry(e.target.value)} />
                            </label>
                          </div>
                          <p className="callout">
                            For tests, trace/profile flags are added automatically. For a main
                            package, a deferred collector is inserted in the copy. Start external
                            services yourself. Symlinks and external workspace modules currently
                            require a self-contained checkout.
                          </p>
                          <button
                            type="button"
                            disabled={!local || busy}
                            className="button primary"
                            onClick={() => void run()}
                          >
                            <Play size={14} />
                            Run repository experiment
                          </button>
                        </>
                      )}
                      {view === 'Distributed' && (
                        <>
                          <div className="section-intro">
                            <h2>Compare traces across processes</h2>
                            <p>
                              Import one trace or report per process. Matching{' '}
                              <code>runtime/trace.Log(ctx, "request", requestID)</code> annotations
                              link events with the same request ID. Select a process capture to
                              inspect its timeline. Add these annotations in your code before
                              recording. The viewer does not align clocks across processes.
                            </p>
                          </div>
                          <button
                            type="button"
                            className="button"
                            onClick={() => {
                              importTarget.current = 'distributed';
                              file.current?.click();
                            }}
                          >
                            <Plus size={14} />
                            Add process capture
                          </button>
                          <div className="process-list">
                            {distributed.map((p, i) => (
                              <div key={i}>
                                <FileCode2 size={16} />
                                <span>{p.name}</span>
                                <small>{p.report.trace?.events.length ?? 0} events</small>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Open ${p.name} capture`}
                                  onClick={() => {
                                    setReport(p.report);
                                    setView('Timeline');
                                  }}
                                >
                                  <ArrowUpRight size={15} />
                                </button>
                              </div>
                            ))}
                          </div>
                          {[...new Set(annotations.map((a) => a.event.message))].map((id) => (
                            <div className="correlation" key={id}>
                              <h3>Request {id}</h3>
                              {annotations
                                .filter((a) => a.event.message === id)
                                .map((a, i) => (
                                  <button
                                    type="button"
                                    key={i}
                                    onClick={() => {
                                      setReport(distributed[a.index].report);
                                      setEvent(a.event);
                                    }}
                                  >
                                    {a.process}
                                    <ArrowRight size={14} />G{a.event.g} at {ns(a.event.time)}
                                  </button>
                                ))}
                              <small>
                                Correlation by application-provided ID. Temporal order and causality
                                across processes are not inferred.
                              </small>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                    <aside className="inspector" hidden={!event}>
                      <div className="panel-heading">
                        <span>
                          <Search size={13} />
                          Event details
                        </span>
                        <button
                          type="button"
                          className="inspector-toggle"
                          aria-label={
                            inspectorOpen ? 'Collapse event inspector' : 'Expand event inspector'
                          }
                          aria-expanded={inspectorOpen}
                          onClick={() => setInspectorOpen(!inspectorOpen)}
                        >
                          <ChevronDown
                            size={14}
                            style={{ transform: inspectorOpen ? 'none' : 'rotate(-90deg)' }}
                          />
                        </button>
                      </div>
                      {event && inspectorOpen ? (
                        <>
                          <div className="event-title">
                            <span
                              className="state-chip"
                              style={{
                                background: `${waterfallColor(event.to ?? '')}14`,
                                color: waterfallColor(event.to ?? ''),
                              }}
                            >
                              {event.to ?? event.kind}
                            </span>
                            <strong>
                              G{event.g} {event.reason && `· ${event.reason}`}
                            </strong>
                            <time>{ns(event.time)}</time>
                          </div>
                          <dl className="event-context">
                            {[
                              ['Goroutine', 'G', event.g],
                              ['Processor', 'P', event.p],
                              ['OS thread', 'M', event.m],
                            ].map(([label, prefix, id]) => (
                              <div key={String(label)} data-context={prefix}>
                                <dt>
                                  <span className="context-mark" aria-hidden="true">
                                    {prefix}
                                  </span>
                                  {label}
                                </dt>
                                <dd>
                                  {typeof id === 'number' && id >= 0
                                    ? `${prefix}${id}`
                                    : 'Not recorded'}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <p>{event.explanation}</p>
                          <section className="inspector-stack" aria-label="Captured stack frames">
                            <h3>
                              Call stack <span>{event.stack.length} frames</span>
                            </h3>
                            {event.stack.length === 0 && <p>No stack recorded for this event.</p>}
                            {event.stack.map((f, i) => (
                              <Collapsible.Root key={`${event.id}-${i}`} className="stack-frame">
                                <Collapsible.Trigger className="stack-frame-trigger">
                                  <span className="frame-index">{i + 1}</span>
                                  <span className="frame-summary">
                                    <code>{f.function}</code>
                                    <span>
                                      {f.file.split('/').at(-1)}:{f.line}
                                    </span>
                                  </span>
                                  <ChevronDown size={13} aria-hidden="true" />
                                </Collapsible.Trigger>
                                <Collapsible.Panel className="stack-frame-detail">
                                  <code>{f.function}</code>
                                  <span>
                                    {f.file}:{f.line}
                                  </span>
                                </Collapsible.Panel>
                              </Collapsible.Root>
                            ))}
                          </section>
                          <details>
                            <summary>Raw event evidence</summary>
                            <pre>{event.detail}</pre>
                          </details>
                        </>
                      ) : null}
                    </aside>
                  </div>
                </LabScrollArea>
              </div>
            </section>
            <section className="console" hidden={view === 'Challenges'}>
              <div className="panel-heading">
                <span>
                  <Terminal size={14} />
                  OUTPUT
                </span>
                <span>
                  {report
                    ? `${report.error ? 'FAILED' : `EXIT ${report.exitCode}`} · ${report.durationMs.toFixed(0)} ms`
                    : 'READY'}
                </span>
              </div>
              <pre>
                {report?.output || 'Your program’s output will appear here.'}
                {report?.error && `\n\n${report.error}`}
              </pre>
            </section>
            {report && (
              <details className="evidence-notes">
                <summary>
                  Collection notes & evidence boundaries{' '}
                  <span>{report.warnings.length + (report.trace?.warnings.length ?? 0)}</span>
                </summary>
                {[...report.warnings, ...(report.trace?.warnings ?? [])].map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
                {report.artifacts && (
                  <div className="mt-6 flex flex-wrap items-center justify-start gap-2 [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg! [&>button]:px-4! [&>button]:text-[14px]! [&>button:disabled]:border-neutral-200! dark:[&>button:disabled]:border-neutral-800! [&>button:disabled]:bg-neutral-100! dark:[&>button:disabled]:bg-neutral-800! [&>button:disabled]:text-neutral-500! dark:[&>button:disabled]:text-neutral-400! [&>button:disabled]:opacity-100!">
                    {Object.entries(report.artifacts).map(([name, data]) => (
                      <button
                        type="button"
                        className="button small"
                        key={name}
                        onClick={() =>
                          saveFile(
                            name,
                            Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
                            'application/octet-stream',
                          )
                        }
                      >
                        <Download size={12} />
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </details>
            )}
          </>
        )}
      </main>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json,.trace,.out,.pprof,.prof"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
        }}
      />
      <Dialog.Root
        open={settings}
        onOpenChange={(open) => {
          setSettings(open);
          setCommandCopy('idle');
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-white/65 backdrop-blur-[3px]" />
          <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[760px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-[20px] text-[14px] text-neutral-700 dark:text-neutral-300 shadow-[0_12px_32px_#17171712,0_2px_6px_#17171708] outline-none sm:p-8 [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-blue-600 [&_svg]:shrink-0 [&_input]:w-full [&_input]:min-h-[44px] [&_input]:rounded-lg [&_input]:text-[14px] [&_input]:focus:border-[#0055ff]! [&_input]:focus:outline-2 [&_input]:focus:outline-offset-1 [&_input]:focus:outline-[#0055ff]/20 [&_.button.primary]:bg-[#0055ff]! [&_.button.primary]:text-white! [&_.button.primary]:border-[#0045cf]! [&_.button.primary]:shadow-[inset_0_1px_0_#ffffff35,0_1px_2px_#17213a20] [&_.button.primary]:enabled:hover:bg-[#004be0]!">
            <button
              type="button"
              aria-label="Close runner settings"
              className="icon-button close"
              onClick={() => setSettings(false)}
            >
              <X size={18} />
            </button>
            <div className="grid items-center gap-4 sm:grid-cols-[minmax(110px,1fr)_minmax(0,3fr)] sm:gap-8">
              <div
                aria-hidden="true"
                className="grid size-14 place-items-center rounded-full bg-blue-50 dark:bg-blue-500/10 sm:mx-auto sm:size-28"
              >
                <img src="/landing/stovepipe-hat.svg" alt="" className="h-12 w-auto sm:h-24" />
              </div>
              <div className="min-w-0">
                <Dialog.Title className="mb-2 pr-7 text-[clamp(24px,3vw,32px)] font-semibold tracking-tight text-neutral-950 dark:text-neutral-50">
                  {local ? 'Runner settings' : 'Connect a runner'}
                </Dialog.Title>
                <Dialog.Description className="mb-5 text-[14px] leading-6 text-neutral-500 dark:text-neutral-400">
                  Connect your computer to capture a Go run, or enter an invitation from your lab
                  host.
                </Dialog.Description>
                <div className="mb-6 grid grid-cols-2 gap-1 rounded-[10px] bg-neutral-100 dark:bg-neutral-800 p-1 [&>button]:inline-flex [&>button]:min-h-[42px] [&>button]:items-center [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg [&>button]:border-0 [&>button]:px-2 [&>button]:py-2 [&>button]:text-[13px] [&>button]:font-medium [&>button]:aria-pressed:bg-white dark:[&>button]:aria-pressed:bg-neutral-900 [&>button]:aria-pressed:text-neutral-950 dark:[&>button]:aria-pressed:text-neutral-50 [&>button]:aria-pressed:shadow-sm [&>button]:not-aria-pressed:bg-transparent [&>button]:not-aria-pressed:text-neutral-500 dark:[&>button]:not-aria-pressed:text-neutral-400 [&>button]:not-aria-pressed:hover:text-neutral-900 dark:[&>button]:not-aria-pressed:hover:text-neutral-100">
                  <button
                    type="button"
                    className={runnerKind === 'local' ? 'current' : ''}
                    aria-pressed={runnerKind === 'local'}
                    onClick={() => {
                      setRunnerKind('local');
                      setError('');
                    }}
                  >
                    <Monitor size={15} aria-hidden="true" />
                    My computer
                  </button>
                  <button
                    type="button"
                    className={runnerKind === 'hosted' ? 'current' : ''}
                    aria-pressed={runnerKind === 'hosted'}
                    onClick={() => {
                      setRunnerKind('hosted');
                      setError('');
                    }}
                  >
                    <Cloud size={15} aria-hidden="true" />
                    Invited runner
                  </button>
                </div>
                {runnerKind === 'local' ? (
                  sameOriginLocal ? (
                    <p className="mb-5 flex items-center gap-2 rounded-lg bg-blue-50 dark:bg-blue-500/10 p-3 text-blue-700 dark:text-blue-300">
                      <Check size={16} />
                      Already connected to this computer.
                    </p>
                  ) : (
                    <div className="mb-5">
                      <p className="mb-2 font-medium text-neutral-900 dark:text-neutral-100">
                        1. Start the runner in your terminal
                      </p>
                      <div className="min-w-0 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
                        <div className="flex items-center justify-between gap-3 px-3 pt-2">
                          <span className="inline-flex items-center gap-2 text-[12px] text-neutral-500 dark:text-neutral-400">
                            <Terminal size={14} />
                            Terminal
                          </span>
                          <button
                            type="button"
                            className="inline-flex min-h-[36px] min-w-[52px] shrink-0 items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-2 py-1 text-[12px] font-medium shadow-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(localRunnerCommand);
                                setCommandCopy('copied');
                              } catch {
                                setCommandCopy('failed');
                              }
                            }}
                          >
                            {commandCopy === 'copied' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <pre className="m-0! min-w-0 border-0! bg-transparent! p-3! text-[12px]! leading-6! whitespace-pre-wrap! [overflow-wrap:anywhere]">
                          <code>{localRunnerCommand}</code>
                        </pre>
                      </div>
                      {!canPairLocal && (
                        <p className="mt-3 text-[13px] leading-6 text-neutral-600 dark:text-neutral-400">
                          Stop any paired runner first, then run this command and leave the terminal
                          open. Local development connects through the API proxy without a token.
                          You can also open{' '}
                          <a href="http://127.0.0.1:7070/lab">the localhost lab</a>. Website pairing
                          requires an HTTPS page with the exact allowed origin.
                        </p>
                      )}
                      <span
                        role="status"
                        className="text-[12px] text-neutral-500 dark:text-neutral-400 [overflow-wrap:anywhere]"
                      >
                        {commandCopy === 'failed'
                          ? 'Could not copy. Select the command and copy it manually.'
                          : commandCopy === 'copied'
                            ? 'Command copied.'
                            : canPairLocal
                              ? 'Install it first: go install github.com/atharvamhaske/gofunc/cmd/gofunc@latest'
                              : 'Run from your gofunc checkout after building.'}
                      </span>
                    </div>
                  )
                ) : (
                  <p className="mb-5 text-[14px] leading-6 text-neutral-500 dark:text-neutral-400">
                    Use the URL and invitation token from your host. Hosted runners support curated
                    labs.
                  </p>
                )}
                {((!sameOriginLocal && canPairLocal) || runnerKind === 'hosted') && (
                  <div className="form-stack rounded-xl bg-neutral-100 dark:bg-neutral-800 p-4 [&_input]:bg-white dark:[&_input]:bg-neutral-900">
                    <details
                      open={runnerKind === 'hosted'}
                      className="order-2 text-[13px] text-neutral-500 dark:text-neutral-400"
                    >
                      <summary className="mb-2 cursor-pointer">
                        {runnerKind === 'local' ? 'Runner address (optional)' : 'Runner address'}
                      </summary>
                      <label>
                        {runnerKind === 'local' ? 'Local runner URL' : 'Invited runner URL'}
                        <input
                          value={endpoint}
                          placeholder={
                            runnerKind === 'local'
                              ? 'http://127.0.0.1:7070'
                              : 'https://your-runner.example'
                          }
                          onChange={(e) => setEndpoint(e.target.value)}
                        />
                      </label>
                    </details>
                    <label>
                      {runnerKind === 'local' ? '2. Paste your session token' : 'Invitation token'}
                      <input
                        type="password"
                        autoComplete="off"
                        placeholder={
                          runnerKind === 'hosted'
                            ? 'Token from your host'
                            : 'Token from your terminal'
                        }
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                      />
                    </label>
                  </div>
                )}
                <p className="my-4 text-[12px] leading-5 text-neutral-500 dark:text-neutral-400">
                  {canPairLocal || runnerKind === 'hosted' ? 'The token stays in this tab. ' : ''}A
                  connected local runner executes code with your user permissions.
                </p>
                {error && (
                  <p role="alert" className="notice error">
                    {error}
                  </p>
                )}
                <div className="mt-6 flex flex-wrap items-center justify-end gap-2 [&>.primary]:order-2 [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg! [&>button]:px-4! [&>button]:text-[14px]! [&>button:disabled]:border-neutral-200! dark:[&>button:disabled]:border-neutral-800! [&>button:disabled]:bg-neutral-100! dark:[&>button:disabled]:bg-neutral-800! [&>button:disabled]:text-neutral-500! dark:[&>button:disabled]:text-neutral-400! [&>button:disabled]:opacity-100!">
                  <button
                    type="button"
                    className="border-0 bg-transparent py-2 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    onClick={() => setSettings(false)}
                  >
                    Cancel
                  </button>
                  {runnerKind === 'local' && !sameOriginLocal ? (
                    <button
                      type="button"
                      className="button primary"
                      disabled={connecting || busy || (canPairLocal && token.trim().length < 24)}
                      onClick={() => void connectLocal()}
                    >
                      {connecting ? <Loader2 size={15} className="spin" /> : <Monitor size={15} />}
                      {connecting
                        ? 'Connecting…'
                        : canPairLocal
                          ? 'Connect local runner'
                          : 'Check local runner'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => {
                        if (runnerKind === 'hosted') setPaired(undefined);
                        setSettings(false);
                      }}
                    >
                      Done
                    </button>
                  )}
                  {paired && (
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() => {
                        setPaired(undefined);
                        setToken('');
                        setEndpoint('');
                        setError('');
                      }}
                    >
                      <Unplug size={15} aria-hidden="true" />
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function WorkspaceHome({
  catalog,
  runs,
  local,
  error,
  onStart,
  onImport,
  onChoose,
  onConnect,
  onRepository,
  onOpenRun,
}: {
  catalog: Lab[];
  runs: Report[];
  local: boolean;
  error: string;
  onStart: () => void;
  onImport: () => void;
  onChoose: (lab: Lab) => void;
  onConnect: () => void;
  onRepository: () => void;
  onOpenRun: (report: Report) => void;
}) {
  const featured = ['worker-pool', 'fan-in', 'pipeline']
    .map((id) => catalog.find((item) => item.id === id))
    .filter((item): item is Lab => Boolean(item));
  const suggestions = featured.length ? featured : catalog.slice(0, 3);
  return (
    <section className="@container mt-3 sm:mt-4 min-h-[calc(100dvh-100px)] rounded-xl border border-neutral-200/70 bg-white dark:bg-neutral-900 min-[851px]:rounded-none min-[851px]:border-0 px-[clamp(20px,4vw,72px)] py-[clamp(28px,4vh,48px)]">
      <div className="mx-auto w-full max-w-[1040px]">
        <div className="mb-7 flex items-center gap-2" role="img" aria-label="gofunc.xyz">
          <span
            className="text-[30px] leading-none font-normal tracking-[-1px] text-neutral-950 dark:text-neutral-50"
            style={{ fontFamily: '"Geist Pixel", var(--font-mono)' }}
            aria-hidden="true"
          >
            gofunc<span className="text-neutral-500 dark:text-neutral-400">.xyz</span>
          </span>
        </div>
        <h2 className="mb-5 max-w-[900px] text-[clamp(26px,2.3vw,34px)] leading-[1.2] font-medium! tracking-[-0.035em] text-neutral-950 dark:text-neutral-50 text-balance">
          Understand how your Go code runs.
        </h2>
        <p className="max-w-[780px] text-[15px] leading-[1.7] text-neutral-600 dark:text-neutral-400">
          Follow goroutines as they run, wait, and wake. Explore concurrency patterns, inspect
          traces and profiles, or investigate your own code locally.
        </p>
        <div className="mt-7 grid grid-cols-1 gap-3 @min-[480px]:flex @min-[480px]:flex-wrap [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-[10px] [&>button]:px-[18px] [&>button]:py-[10px] [&>button]:text-[14px] [&>button]:leading-5 [&>button]:focus-visible:outline-2 [&>button]:focus-visible:outline-offset-2 [&>button]:focus-visible:outline-blue-600 [&_svg]:shrink-0">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex min-h-11 items-center gap-3 rounded-xl border border-[#0045cf] bg-[#0055ff] px-5 py-3 text-[15px] font-medium text-white! shadow-[inset_0_1px_0_#ffffff35,0_1px_2px_#17213a20,0_2px_4px_#17213a12] hover:bg-[#004be0] active:translate-y-px motion-reduce:transform-none"
          >
            <FlaskConical size={16} />
            Start an experiment
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            onClick={onImport}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-5 py-3 text-[15px] font-medium text-neutral-700 dark:text-neutral-300 shadow-sm hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            <Upload size={16} />
            Import a capture
          </button>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 p-4 text-[14px]">
          <img src="/landing/stovepipe-hat.svg" width="26" height="38" alt="" />
          <p className="m-0! flex-1 basis-64 leading-[1.6] text-neutral-600 dark:text-neutral-400">
            {local
              ? 'Local runner connected. Your code runs on this machine.'
              : 'Connect a local runner to execute Go. You can inspect existing captures without one.'}
          </p>
          <button
            type="button"
            onClick={onConnect}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white dark:bg-neutral-900 px-4 py-2 font-medium text-blue-700 dark:text-neutral-100 hover:bg-blue-50 dark:hover:bg-neutral-700"
          >
            <Settings2 size={15} />
            {local ? 'Runner settings' : 'Connect runner'}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-[15px] text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="mt-12 grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-x-8 gap-y-9 @min-[800px]:mt-16 [&>section]:min-w-0 [&_h3]:mb-3! [&_h3]:text-[16px]! [&_h3]:leading-[1.4]! [&_h3]:font-medium! [&_h3]:tracking-[-0.01em] [&_p]:max-w-[45ch] [&_p]:text-[15px]! [&_p]:leading-[1.65]! [&_p]:text-neutral-600! dark:[&_p]:text-neutral-400! [&_button]:min-h-[44px] [&_button]:rounded-lg [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-blue-600 [&_svg]:shrink-0">
          <section>
            <h3 className="mb-5 text-[15px] font-semibold text-neutral-900 dark:text-neutral-100">
              Recent experiments
            </h3>
            {runs.length ? (
              <div className="space-y-2">
                {runs
                  .slice(-4)
                  .reverse()
                  .map((capture, index) => (
                    <button
                      key={runs.length - index}
                      type="button"
                      onClick={() => onOpenRun(capture)}
                      className="flex w-full items-center gap-3 rounded-lg p-2 text-left text-[15px] leading-[1.5] hover:bg-neutral-50 dark:hover:bg-neutral-900"
                    >
                      <Activity size={16} className="text-blue-600 dark:text-blue-400" />
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        {capture.mode}
                        <small className="block text-[13px] leading-[1.6] text-neutral-600 dark:text-neutral-400">
                          {capture.error ? 'Failed' : 'Completed'} · {capture.durationMs.toFixed(1)}{' '}
                          ms
                        </small>
                      </span>
                      <ArrowUpRight size={14} />
                    </button>
                  ))}
              </div>
            ) : (
              <p className="text-[15px] leading-[1.65] text-neutral-500 dark:text-neutral-400">
                Your captures from this session will appear here after your first run.
              </p>
            )}
          </section>
          <section>
            <h3 className="mb-3 text-[15px] font-semibold text-neutral-900 dark:text-neutral-100">
              Explore a pattern
            </h3>
            <p className="mb-4 text-[15px] leading-[1.65] text-neutral-500 dark:text-neutral-400">
              Open a Go example, change its code or parameters, and run it to inspect goroutine
              activity.
            </p>
            <div className="space-y-1">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChoose(item)}
                  className="flex w-full items-center gap-3 rounded-lg py-2 text-left text-[15px] leading-[1.5] text-neutral-700 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-neutral-50"
                >
                  <GitBranch size={16} className="text-blue-600 dark:text-blue-400" />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.title}</span>
                  <ChevronRight
                    size={14}
                    className="ml-auto text-neutral-500 dark:text-neutral-400"
                  />
                </button>
              ))}
              {!catalog.length && (
                <p className="text-[15px] text-neutral-500 dark:text-neutral-400">
                  Patterns will appear when the catalog loads.
                </p>
              )}
            </div>
          </section>
          <section>
            <h3 className="mb-3 text-[15px] font-semibold text-neutral-900 dark:text-neutral-100">
              Use your own code
            </h3>
            <p className="mb-4 text-[15px] leading-[1.65] text-neutral-500 dark:text-neutral-400">
              Work with a private repository or inspect a trace you already have.
            </p>
            <button
              type="button"
              onClick={onRepository}
              className="flex items-center gap-3 py-2 text-left text-[15px] leading-[1.5] text-neutral-700 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-neutral-50"
            >
              <FileCode2 size={16} className="text-blue-600 dark:text-blue-400" />
              Open a repository
            </button>
            <button
              type="button"
              onClick={onImport}
              className="flex items-center gap-3 py-2 text-left text-[15px] leading-[1.5] text-neutral-700 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-neutral-50"
            >
              <Upload size={16} className="text-blue-600 dark:text-blue-400" />
              Inspect a trace or profile
            </button>
          </section>
        </div>
        <p className="mt-12 text-[13px] leading-[1.65] text-neutral-500 dark:text-neutral-400">
          Imported captures are parsed in your browser. Repository execution uses your local runner.
        </p>
      </div>
    </section>
  );
}

function WorkspaceViewMenu({ view, onSelect }: { view: View; onSelect: (view: View) => void }) {
  const secondaryViews = views.slice(4);
  const selected = secondaryViews.some((item) => item === view);
  const icons = {
    Compiler: Braces,
    Learn: BookOpen,
    Compare: GitBranch,
    Interview: CircleHelp,
    Repository: FileCode2,
    Distributed: Boxes,
    Challenges: FlaskConical,
    Tools: Settings2,
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={`group inline-flex shrink-0 items-center gap-2 outline-offset-4 hover:text-neutral-900! dark:hover:text-neutral-100! ${selected ? 'active' : ''}`}
        aria-label={selected ? `More workspace views, ${view} selected` : 'More workspace views'}
      >
        {selected ? view : 'More views'}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className="transition-transform duration-150 group-data-[popup-open]:rotate-180 motion-reduce:transition-none"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Positioner sideOffset={8} align="end" className="z-50">
          <DropdownMenu.Popup className="max-h-[var(--available-height)] w-56 max-w-[calc(100vw-24px)] origin-[var(--transform-origin)] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-1.5 text-sm text-neutral-700 dark:text-neutral-300 shadow-lg shadow-black/10 outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none">
            <DropdownMenu.RadioGroup value={view} onValueChange={(value: View) => onSelect(value)}>
              {secondaryViews.map((item) => {
                const Icon = icons[item as keyof typeof icons];
                return (
                  <DropdownMenu.RadioItem
                    key={item}
                    value={item}
                    closeOnClick
                    className="flex min-h-9 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 outline-none select-none data-[highlighted]:bg-neutral-100 dark:data-[highlighted]:bg-neutral-800 data-[highlighted]:text-neutral-950 dark:data-[highlighted]:text-neutral-50 data-[checked]:font-medium"
                  >
                    <Icon
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-neutral-500 dark:text-neutral-400"
                    />
                    <span className="flex-1">{item}</span>
                    <DropdownMenu.RadioItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </DropdownMenu.RadioItemIndicator>
                  </DropdownMenu.RadioItem>
                );
              })}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Popup>
        </DropdownMenu.Positioner>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}
function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col items-center py-[clamp(32px,6vh,72px)] text-center">
      <div
        className="mb-6 flex size-10 items-center justify-center text-[#0055ff]"
        aria-hidden="true"
      >
        {icon}
      </div>
      <div className="section-intro">
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      {action && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">{action}</div>
      )}
    </div>
  );
}
function EventList({ events, select }: { events: Event[]; select: (e: Event) => void }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(events.length / 12);
  return (
    <>
      <div className="event-list">
        {events
          .slice(
            Math.min(page, Math.max(0, pages - 1)) * 12,
            (Math.min(page, Math.max(0, pages - 1)) + 1) * 12,
          )
          .map((e) => (
            <button type="button" key={e.id} onClick={() => select(e)}>
              <time>
                <Activity size={14} className="mr-2 inline-block" aria-hidden="true" />
                {ns(e.time)}
              </time>
              <span>G{e.g}</span>
              <strong>{e.to ?? e.kind}</strong>
              <small>{e.reason ?? e.category}</small>
              <span>
                P{e.p} · M{e.m}
              </span>
            </button>
          ))}
      </div>
      {pages > 1 && (
        <div className="mt-6 flex flex-wrap items-center justify-start gap-2 [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg! [&>button]:px-4! [&>button]:text-[14px]! [&>button:disabled]:border-neutral-200! dark:[&>button:disabled]:border-neutral-800! [&>button:disabled]:bg-neutral-100! dark:[&>button:disabled]:bg-neutral-800! [&>button:disabled]:text-neutral-500! dark:[&>button:disabled]:text-neutral-400! [&>button:disabled]:opacity-100!">
          <button
            type="button"
            className="button small"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Previous
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            type="button"
            className="button small"
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            <ArrowRight size={15} aria-hidden="true" />
            Next
          </button>
        </div>
      )}
    </>
  );
}
function WaterfallTicks({ count, duration }: { count: number; duration: number }) {
  return (
    <div className="waterfall-ticks">
      {Array.from({ length: count }, (_, index) => index / (count - 1)).map((n) => (
        <small
          key={n}
          style={{
            left: `${n * 100}%`,
            transform: `translateX(${n === 0 ? 0 : n === 1 ? -100 : -50}%)`,
          }}
        >
          {ns(duration * n)}
        </small>
      ))}
    </div>
  );
}

function TimelineZoom({ zoom, onZoom }: { zoom: number; onZoom: (zoom: number) => void }) {
  return (
    <fieldset className="zoom-group" aria-label="Timeline zoom">
      <button
        type="button"
        aria-label="Zoom out timeline"
        disabled={zoom === 1}
        onClick={() => onZoom(Math.max(1, zoom / 2))}
      >
        −
      </button>
      <output aria-label="Timeline zoom level">{zoom}×</output>
      <button
        type="button"
        aria-label="Zoom in timeline"
        disabled={zoom === 8}
        onClick={() => onZoom(Math.min(8, zoom * 2))}
      >
        +
      </button>
      <button type="button" className="zoom-reset" disabled={zoom === 1} onClick={() => onZoom(1)}>
        Reset
      </button>
    </fieldset>
  );
}

function CounterRow({
  label,
  series,
  format,
  duration,
  end,
}: {
  label: string;
  series: { points: [number, number][]; color: string; dashed?: boolean }[];
  format: (value: number) => string;
  duration: number;
  end: number;
}) {
  const gradient = useId();
  const all = series.flatMap(({ points }) => points);
  if (!series[0]?.points.length) return null;
  const maximum = Math.max(1, ...all.map(([, value]) => value));
  const peak = Math.max(...series[0].points.map(([, value]) => value));
  const x = (time: number) =>
    (Math.min(duration, Math.max(0, time)) / Math.max(1, duration)) * 1000;
  const y = (value: number) => 28 - (value / maximum) * 24;
  const line = (points: [number, number][]) => {
    const path = points
      .filter(([time]) => time <= end)
      .map(([time, value], i) => (i ? `H ${x(time)} V ${y(value)}` : `M ${x(time)} ${y(value)}`))
      .join(' ');
    return path && `${path} H ${x(end)}`;
  };
  const summary = `${label}: peak ${format(peak)}`;
  return (
    <div className="waterfall-line">
      <span className="waterfall-label" title={summary}>
        <strong>{label}</strong>
        <small style={{ color: series[0].color }}>{format(peak)}</small>
      </span>
      <div className="waterfall-track counter-track">
        <svg viewBox="0 0 1000 30" preserveAspectRatio="none" role="img" aria-label={summary}>
          {series.map(({ points, color, dashed }, i) => {
            const path = line(points);
            const start = points.find(([time]) => time <= end);
            return (
              <React.Fragment key={color}>
                {i === 0 && path && start && (
                  <>
                    <defs>
                      <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                        <stop offset="100%" stopColor={color} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <path d={`${path} V 30 H ${x(start[0])} Z`} fill={`url(#${gradient})`} />
                  </>
                )}
                <path
                  d={path}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.25"
                  strokeDasharray={dashed ? '4 3' : undefined}
                  vectorEffect="non-scaling-stroke"
                />
              </React.Fragment>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

const memorySeries = [
  { category: '/memory/classes/heap/objects:bytes', label: 'Heap in use', color: '#2563eb' },
  { category: '/gc/heap/goal:bytes', label: 'GC target', color: '#7c3aed' },
];
const memorySize = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;

function MemoryTrend({
  events,
  duration,
  selected,
  onSelect,
}: {
  events: Event[];
  duration: number;
  selected?: number;
  onSelect: (event: Event) => void;
}) {
  const gradientId = useId();
  const series = memorySeries.map((item) => ({
    ...item,
    points: events.filter(
      (event) => event.category === item.category && Number.isFinite(event.value),
    ),
  }));
  const maximum =
    series.reduce(
      (max, item) => item.points.reduce((value, point) => Math.max(value, point.value ?? 0), max),
      1,
    ) * 1.1;
  const x = (time: number) => Math.max(0, Math.min(1, time / Math.max(1, duration)));
  const y = (value: number) => 1 - Math.max(0, value) / maximum;
  const active = events.find(
    (event) =>
      event.id === selected && memorySeries.some((item) => item.category === event.category),
  );
  if (!series.some((item) => item.points.length)) return null;
  return (
    <section className="memory-trend" aria-label="Heap usage and GC target over time">
      <h3>Heap memory</h3>
      <p>Heap in use and the last recorded GC target.</p>
      <div className="memory-series">
        {series
          .filter((item) => item.points.length)
          .map((item) => (
            <span
              key={item.category}
              className={item.category === '/gc/heap/goal:bytes' ? 'target' : ''}
              style={{ '--series-color': item.color } as React.CSSProperties}
            >
              <i aria-hidden="true" />
              {item.label}
              <strong>{memorySize(item.points[item.points.length - 1].value ?? 0)}</strong>
            </span>
          ))}
      </div>
      <div className="memory-axis">
        <span className="memory-axis-label">{(maximum / 1048576).toFixed(1)}</span>
        <span className="memory-axis-label">{(maximum / 2097152).toFixed(1)}</span>
        <span className="memory-axis-label">0 MiB</span>
        <div className="memory-plot">
          <svg viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden="true">
            <line
              x1="0"
              x2="1000"
              y1="160"
              y2="160"
              stroke="#e2e8f0"
              vectorEffect="non-scaling-stroke"
            />
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
              </linearGradient>
            </defs>
            {series.map((item, index) => {
              if (!item.points.length) return null;
              const points = item.points.map((point) => [
                x(point.time) * 1000,
                y(point.value ?? 0) * 160,
              ]);
              const path =
                points
                  .map(([left, top], i) =>
                    i === 0
                      ? `M ${left} ${top}`
                      : index === 1
                        ? `H ${left} V ${top}`
                        : `L ${left} ${top}`,
                  )
                  .join(' ') + (index === 1 ? ' H 1000' : '');
              return (
                <React.Fragment key={item.category}>
                  {index === 0 && (
                    <path
                      d={`${path} L ${points[points.length - 1][0]} 160 L ${points[0][0]} 160 Z`}
                      fill={`url(#${gradientId})`}
                    />
                  )}
                  <path
                    d={path}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="1.25"
                    strokeDasharray={index === 1 ? '4 4' : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                </React.Fragment>
              );
            })}
          </svg>
          {series.flatMap((item) =>
            item.points.map((point) => (
              <button
                key={point.id}
                type="button"
                className="memory-point"
                style={
                  {
                    left: `${x(point.time) * 100}%`,
                    top: `${y(point.value ?? 0) * 100}%`,
                    '--series-color': item.color,
                  } as React.CSSProperties
                }
                aria-label={`${item.label}: ${memorySize(point.value ?? 0)} at ${ns(point.time)}`}
                data-align={x(point.time) < 0.4 ? 'start' : 'end'}
                aria-pressed={point.id === selected}
                onClick={() => onSelect(point)}
              >
                <span className="memory-tip chart-tip" aria-hidden="true">
                  <small>{ns(point.time)}</small>
                  <span>
                    <i style={{ background: item.color }} />
                    {item.label}
                    <b>{memorySize(point.value ?? 0)}</b>
                  </span>
                </span>
              </button>
            )),
          )}
        </div>
      </div>
      <div className="memory-scale memory-time">
        <span>{ns(0)}</span>
        <span>{ns(duration)}</span>
      </div>
      <p className="memory-reading">
        {active
          ? `${memorySeries.find((item) => item.category === active.category)?.label}: ${memorySize(active.value ?? 0)} at ${ns(active.time)}`
          : 'Select a sample to inspect its value and time.'}
      </p>
    </section>
  );
}

function ProfileView({
  profiles,
  onRun,
}: {
  profiles?: Record<string, Profile>;
  onRun: () => void;
}) {
  const [chosen, setChosen] = useState(''),
    [sample, setSample] = useState(0),
    [search, setSearch] = useState('');
  const keys = Object.keys(profiles ?? {});
  const profile = profiles?.[chosen] ?? profiles?.[keys[0]];
  const index = Math.min(sample, (profile?.types.length ?? 1) - 1);
  if (!profile)
    return (
      <Empty
        icon={<Layers size={30} />}
        title="No profiles collected"
        text="Collect CPU and memory profiles to find where your program spends time or allocates memory. Choose a profile and sample type, then filter the function list. You can also import an existing pprof file."
        action={
          <button type="button" className="button" onClick={onRun}>
            <Layers size={15} aria-hidden="true" />
            Collect profiles
          </button>
        }
      />
    );
  const rows = [...profile.functions]
    .filter((f) => f.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (b.cumulative[index] ?? 0) - (a.cumulative[index] ?? 0));
  const total = profile.total[index] || 1;
  return (
    <>
      <div className="section-intro">
        <h2>Inspect function samples</h2>
        <p>
          Choose a profile and sample type, then filter by function name. Flat values describe
          samples attributed to the function itself. Cumulative values include functions it calls.
          Cumulative rows overlap, so adding them together would count some samples more than once.
        </p>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-start gap-2 [&>button]:min-h-[44px] [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg! [&>button]:px-4! [&>button]:text-[14px]! [&>button:disabled]:border-neutral-200! dark:[&>button:disabled]:border-neutral-800! [&>button:disabled]:bg-neutral-100! dark:[&>button:disabled]:bg-neutral-800! [&>button:disabled]:text-neutral-500! dark:[&>button:disabled]:text-neutral-400! [&>button:disabled]:opacity-100!">
        <WorkspaceSelect
          label="Profile"
          value={chosen || keys[0]}
          onChange={(value) => {
            setChosen(value);
            setSample(0);
          }}
          options={keys.map((k) => ({ value: k, label: k }))}
        />
        <WorkspaceSelect
          label="Sample type"
          value={String(index)}
          onChange={(value) => setSample(Number(value))}
          options={profile.types.map((t, i) => ({
            value: String(i),
            label: `${t} · ${profile.units[i]}`,
          }))}
        />
        <input
          aria-label="Filter profile functions"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter functions…"
        />
      </div>
      {profile.samples.length === 0 && (
        <p className="callout">
          No samples were recorded. Short programs may finish before a CPU sample is taken.
        </p>
      )}
      <Flamegraph profile={profile} index={index} search={search} />
      <table className="profile-table">
        <thead>
          <tr>
            <th>Function</th>
            <th>Flat</th>
            <th>Cumulative</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f, i) => (
            <tr key={i}>
              <td title={f.file}>
                <span>{f.name}</span>
                <i
                  style={{
                    width: `${Math.min(100, Math.max(0, (f.cumulative[index] / total) * 100))}%`,
                    background: packageColor(f.name, 60),
                  }}
                />
              </td>
              <td>{f.flat[index]?.toLocaleString()}</td>
              <td>{f.cumulative[index]?.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="subheading">Sampled call stacks</h3>
      <div className="sample-stacks">
        {profile.samples.slice(0, 100).map((s, i) => (
          <details key={i}>
            <summary>
              {s.values[index]?.toLocaleString()} {profile.units[index]} ·{' '}
              {s.stack[0] ?? 'unresolved'}
            </summary>
            {s.stack.map((f, j) => (
              <div key={j} style={{ marginLeft: j * 8 }}>
                {f}
              </div>
            ))}
          </details>
        ))}
        {profile.samples.length > 100 && (
          <small>
            Showing 100 of {profile.samples.length} stacks. All samples remain in the exported
            artifact.
          </small>
        )}
      </div>
    </>
  );
}

function WorkspaceSelect({
  id,
  label,
  value,
  onChange,
  options,
  className = '',
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  className?: string;
}) {
  return (
    <Select.Root
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      items={options}
    >
      <Select.Trigger
        id={id}
        aria-label={label}
        className={`inline-flex min-h-[36px] min-w-0 items-center justify-between gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-2 text-[13px]! font-normal! tracking-normal! text-neutral-800! dark:text-neutral-200! shadow-sm hover:bg-neutral-50 dark:hover:bg-neutral-900 data-popup-open:border-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${className}`}
      >
        <Select.Value className="truncate" />
        <Select.Icon>
          <ChevronDown size={14} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          sideOffset={6}
          align="start"
          alignItemWithTrigger={false}
          className="z-[60] outline-none"
        >
          <Select.Popup className="max-h-[min(280px,var(--available-height))] overscroll-contain [scrollbar-width:thin] [scrollbar-color:#d4d4d4_transparent] [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-300 min-w-[var(--anchor-width)] max-w-[calc(100vw-24px)] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-1 shadow-[0_8px_24px_#17171712,0_2px_6px_#17171708] outline-none">
            <Select.List>
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className="flex min-h-[30px] cursor-default items-center gap-2 rounded-md px-3 py-1.5 text-[13px] text-neutral-700 dark:text-neutral-300 outline-none select-none data-highlighted:bg-blue-50 dark:data-highlighted:bg-blue-500/10 data-highlighted:text-blue-800 dark:data-highlighted:text-blue-200 data-disabled:text-neutral-400 dark:data-disabled:text-neutral-500 data-disabled:cursor-not-allowed"
                >
                  <span className="flex w-4 shrink-0">
                    <Select.ItemIndicator>
                      <Check size={14} />
                    </Select.ItemIndicator>
                  </span>
                  <Select.ItemText>{option.label}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
