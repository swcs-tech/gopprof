import { Tooltip } from '@base-ui/react/tooltip';
import { useMemo, useState } from 'react';
import type { Profile } from './model';

type Node = { name: string; value: number; children: Map<string, Node> };
export function profileTree(profile: Profile, index: number): Node {
  const root: Node = { name: 'All samples', value: 0, children: new Map() };
  for (const sample of profile.samples) {
    const value = sample.values[index] ?? 0;
    if (value <= 0) continue;
    root.value += value;
    let node = root;
    for (const name of [...sample.stack].reverse()) {
      let child = node.children.get(name);
      if (!child) {
        child = { name, value: 0, children: new Map() };
        node.children.set(name, child);
      }
      child.value += value;
      node = child;
    }
  }
  return root;
}

export function packageOf(name: string) {
  const slash = name.lastIndexOf('/');
  const dot = name.indexOf('.', slash + 1);
  return dot < 0 ? name : name.slice(0, dot);
}

const hash = (text: string) => {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
};

export const packageColor = (name: string, lightness: number | string = 80) =>
  `hsl(${hash(packageOf(name)) % 360} 70% ${typeof lightness === 'number' ? `${lightness}%` : lightness})`;

function findNode(node: Node, name: string): Node | undefined {
  if (node.name === name) return node;
  for (const child of node.children.values()) {
    const found = findNode(child, name);
    if (found) return found;
  }
}

function pathTo(node: Node, target: Node): Node[] | undefined {
  if (node === target) return [node];
  for (const child of node.children.values()) {
    const path = pathTo(child, target);
    if (path) return [node, ...path];
  }
}

function neighbours(root: Node, name: string) {
  const callers = new Map<string, number>();
  const callees = new Map<string, number>();
  const visit = (node: Node, parent?: Node) => {
    if (node.name === name) {
      if (parent && parent !== root)
        callers.set(parent.name, (callers.get(parent.name) ?? 0) + node.value);
      for (const child of node.children.values())
        callees.set(child.name, (callees.get(child.name) ?? 0) + child.value);
    }
    for (const child of node.children.values()) visit(child, node);
  };
  visit(root);
  const top = (weights: Map<string, number>) =>
    [...weights].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { callers: top(callers), callees: top(callees) };
}

export function Flamegraph({
  profile,
  index,
  search = '',
}: {
  profile: Profile;
  index: number;
  search?: string;
}) {
  const root = useMemo(() => profileTree(profile, index), [profile, index]);
  const [selection, setSelection] = useState<{ root: Node; node: Node }>();
  const [zoom, setZoom] = useState<{ root: Node; path: Node[] }>();
  const selected = selection?.root === root ? selection.node : undefined;
  const zoomPath = zoom?.root === root ? zoom.path : [root];
  const zoomTo = (node: Node) => setZoom({ root, path: pathTo(root, node) ?? [root] });
  const query = search.trim().toLowerCase();
  const matches = (name: string) => query !== '' && name.toLowerCase().includes(query);
  const matched = query
    ? profile.samples.reduce(
        (sum, sample) =>
          sum + (sample.stack.some(matches) ? Math.max(0, sample.values[index] ?? 0) : 0),
        0,
      )
    : 0;
  const related = useMemo(() => selected && neighbours(root, selected.name), [root, selected]);
  const unit = profile.units[index] ?? '';
  const weight = (value: number) => {
    if (unit === 'nanoseconds') {
      if (value >= 1e9)
        return `${(value / 1e9).toLocaleString(undefined, { maximumFractionDigits: 2 })} s`;
      if (value >= 1e6)
        return `${(value / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 })} ms`;
      if (value >= 1e3)
        return `${(value / 1e3).toLocaleString(undefined, { maximumFractionDigits: 2 })} µs`;
      return `${value.toLocaleString()} ns`;
    }
    if (unit === 'bytes') {
      const scale = value >= 1048576 ? 1048576 : value >= 1024 ? 1024 : 1;
      return `${(value / scale).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${scale === 1048576 ? 'MiB' : scale === 1024 ? 'KiB' : 'B'}`;
    }
    return `${value.toLocaleString()} ${unit}`;
  };
  const self = (node: Node) =>
    Math.max(
      0,
      node.value - [...node.children.values()].reduce((sum, child) => sum + child.value, 0),
    );
  const label = (name: string) => name.split('/').at(-1) ?? name;
  const percent = (value: number) => `${((value / root.value) * 100).toFixed(1)}%`;
  const share = (node: Node) => percent(node.value);
  // Frame lightness comes from CSS so dark mode can use deep hues with light text.
  const color = (name: string) =>
    packageColor(name, hash(name) % 2 ? 'var(--lab-flame-a)' : 'var(--lab-flame-b)');
  const packages = [
    ...profile.functions.reduce(
      (weights, f) =>
        weights.set(
          packageOf(f.name),
          (weights.get(packageOf(f.name)) ?? 0) + (f.flat[index] ?? 0),
        ),
      new Map<string, number>(),
    ),
  ]
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const blocks: { node: Node; x: number; width: number; depth: number }[] = [];
  function layout(node: Node, x: number, width: number, depth: number) {
    blocks.push({ node, x, width, depth });
    let offset = x;
    for (const child of [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      const childWidth = (width * child.value) / node.value;
      layout(child, offset, childWidth, depth + 1);
      offset += childWidth;
    }
  }
  if (!root.value) return null;
  for (const [depth, node] of zoomPath.slice(0, -1).entries())
    blocks.push({ node, x: 0, width: 1000, depth });
  layout(zoomPath[zoomPath.length - 1], 0, 1000, zoomPath.length - 1);
  const height = (blocks.reduce((max, b) => Math.max(max, b.depth), 0) + 1) * 34;
  return (
    <section className="flamegraph profile-flame" aria-label="Sampled flamegraph">
      <style>{`
        .profile-flame { margin: 16px 0; padding: 0; border: 0; border-radius: 0; background: var(--color-background); min-width: 0; }
        .profile-flame header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
        .profile-flame h3 { margin: 0; font: 550 14px var(--font-sans); color: var(--lab-ink); }
        .profile-flame header span { color: var(--lab-ink-3); font: 12px var(--font-sans); font-variant-numeric: tabular-nums; }
        .profile-flame p { font: 12px/1.6 var(--font-sans); color: var(--lab-ink-4); margin: 6px 0 14px; }
        .profile-flame-scroll { overflow: auto; max-height: 380px; border: 1px solid var(--lab-line-slate); border-radius: 8px; background: var(--lab-surface); padding: 6px; }
        .profile-flame-scroll:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
        .profile-flame-canvas { position: relative; min-width: 400px; }
        .profile-flame .profile-frame { position: absolute; height: 32px; container-type: inline-size; display: flex; align-items: center; gap: 8px; padding: 0 8px; min-height: 0; border: 1px solid var(--lab-overlay-soft); border-radius: 4px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: left; color: var(--lab-flame-ink); font: 500 12px/30px var(--font-mono); cursor: pointer; }
        .profile-flame .profile-frame[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--lab-blue-deep); z-index: 2; }
        .profile-frame-name { visibility: hidden; min-width: 0; overflow: hidden; text-overflow: ellipsis; flex: 1; }
        .profile-frame-share { display: none; flex-shrink: 0; font: 500 10px var(--font-sans); color: var(--lab-flame-share); font-variant-numeric: tabular-nums; }
        @container (min-width: 56px) { .profile-frame-name { visibility: visible; } }
        @container (min-width: 180px) { .profile-frame-share { display: inline; } }
        .profile-flame-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; font: 11px var(--font-sans); color: var(--lab-ink-4); margin: 10px 0; }
        .profile-flame-legend span { display: inline-flex; align-items: center; gap: 4px; font-family: var(--font-mono); }
        .profile-flame-legend span:first-child { font-family: var(--font-sans); }
        .profile-flame-legend i { width: 8px; height: 8px; border-radius: 2px; }
        .profile-frame-tooltip dl, .profile-flame-selection dl { display: grid; grid-template-columns: 1fr auto; gap: 6px 16px; margin: 10px 0 0; font: 12px/1.5 var(--font-sans); font-variant-numeric: tabular-nums; }
        .profile-frame-tooltip dt, .profile-flame-selection dt { color: var(--lab-ink-4); }
        .profile-frame-tooltip dd, .profile-flame-selection dd { margin: 0; color: var(--lab-ink); text-align: right; }
        .profile-flame-selection .selection-label { display: block; font: 11px var(--font-sans); color: var(--lab-ink-4); margin-bottom: 6px; }

        .profile-flame .profile-frame:focus-visible { outline: 2px solid var(--lab-ink); outline-offset: -2px; z-index: 1; }
        .profile-frame-tooltip { max-width: min(400px,calc(100vw - 32px)); padding: 12px; border: 1px solid var(--lab-line-slate-faint); border-radius: 10px; background: var(--lab-overlay); backdrop-filter: blur(10px) saturate(1.4); -webkit-backdrop-filter: blur(10px) saturate(1.4); box-shadow: 0 8px 24px #0f172a14, 0 1px 2px #0f172a0f; color: var(--lab-ink-2); font: 12px/1.6 var(--font-sans); overflow-wrap: anywhere; }
        .profile-frame-tooltip strong { display: block; font-family: var(--font-mono); font-weight: 500; color: var(--lab-ink); margin-bottom: 5px; }
        .profile-frame-tooltip span { display: block; font-variant-numeric: tabular-nums; }
        .profile-flame-selection { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--lab-line-slate); min-height: 60px; }
        .profile-flame-selection strong { display: block; overflow-wrap: anywhere; font: 500 12px/1.6 var(--font-mono); color: var(--lab-ink); }
        .profile-flame-selection p { margin: 4px 0 0; font-variant-numeric: tabular-nums; }
        .profile-flame .profile-frame[data-dim=true] { opacity: 0.3; }
        .profile-flame .profile-frame[data-match=true] { box-shadow: inset 0 0 0 2px var(--lab-amber-ink); }
        .profile-flame-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 0; }
        .profile-flame-actions button { min-height: 30px; padding: 0 10px; border: 1px solid var(--lab-line-slate); border-radius: 8px; background: var(--color-background); box-shadow: 0 1px 2px #0f172a0a; font: 500 12px var(--font-sans); color: var(--lab-ink); transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1), background-color 140ms ease; }
        @media (prefers-reduced-motion: no-preference) { .profile-flame-actions button:active { transform: scale(0.97); } }
        @media (hover: hover) and (pointer: fine) { .profile-flame-actions button:hover { background: var(--lab-surface); } .profile-flame-related button:hover span:first-child { text-decoration: underline; } }
        .profile-flame-related { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-top: 12px; }
        .profile-flame-related h4 { margin: 0 0 4px; font: 500 11px var(--font-sans); color: var(--lab-ink-4); }
        .profile-flame-related button { display: flex; width: 100%; justify-content: space-between; gap: 12px; padding: 3px 0; border: 0; background: none; text-align: left; font: 12px/1.5 var(--font-mono); color: var(--lab-ink); cursor: pointer; }
        .profile-flame-related button span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .profile-flame-related button span:last-child { flex-shrink: 0; font-family: var(--font-sans); color: var(--lab-ink-3); font-variant-numeric: tabular-nums; }
        @media (hover:hover) and (pointer:fine) { .profile-flame .profile-frame:hover { filter: brightness(0.96); } .dark .profile-flame .profile-frame:hover { filter: brightness(1.2); } }
      `}</style>
      <header>
        <h3>Sampled flamegraph</h3>
        <span>
          {profile.types[index]?.split('_').join(' ')} · {weight(root.value)}
        </span>
      </header>
      <p>
        Width shows sample weight, not elapsed time. Select a frame to inspect it; double-click to
        zoom into it.
        {query && ` Frames matching "${search.trim()}" appear in ${percent(matched)} of samples.`}
      </p>
      {zoomPath.length > 1 && (
        <div className="profile-flame-actions">
          <button type="button" onClick={() => setZoom(undefined)}>
            Reset zoom
          </button>
        </div>
      )}
      <div className="profile-flame-legend">
        <span>Colour shows the package:</span>
        {packages.map(([name]) => (
          <span key={name}>
            <i style={{ background: packageColor(name) }} aria-hidden="true" />
            {name}
          </span>
        ))}
      </div>
      <Tooltip.Provider delay={200}>
        <section
          className="profile-flame-scroll"
          aria-label="Scrollable function stacks"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the graph.
          tabIndex={0}
        >
          <div className="profile-flame-canvas" style={{ height }}>
            {blocks.map(({ node, x, width, depth }, i) => (
              <Tooltip.Root key={i}>
                <Tooltip.Trigger
                  className="profile-frame"
                  style={{
                    left: `${x / 10}%`,
                    bottom: depth * 34,
                    width: `${width / 10}%`,
                    background: depth === 0 ? 'var(--lab-flame-root)' : color(node.name),
                    paddingInline: width < 20 ? 0 : 6,
                  }}
                  data-match={matches(node.name)}
                  data-dim={query !== '' && depth > 0 && !matches(node.name)}
                  aria-label={`${node.name}: ${weight(node.value)}, ${share(node)} of total`}
                  aria-pressed={selected === node}
                  onClick={() => setSelection({ root, node })}
                  onDoubleClick={() => zoomTo(node)}
                >
                  {width > 20 && <span className="profile-frame-name">{label(node.name)}</span>}
                  {width > 220 && <span className="profile-frame-share">{share(node)}</span>}
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Positioner side="top" sideOffset={8} style={{ zIndex: 100 }}>
                    <Tooltip.Popup className="profile-frame-tooltip">
                      <strong>{node.name}</strong>
                      <span>{share(node)} of total</span>
                      <dl>
                        <dt>Including callees</dt>
                        <dd>{weight(node.value)}</dd>
                        <dt>Self</dt>
                        <dd>{weight(self(node))}</dd>
                      </dl>
                    </Tooltip.Popup>
                  </Tooltip.Positioner>
                </Tooltip.Portal>
              </Tooltip.Root>
            ))}
          </div>
        </section>
      </Tooltip.Provider>
      <div className="profile-flame-selection">
        <span className="selection-label">{selected ? 'Selected frame' : 'Frame details'}</span>
        <strong>{selected?.name ?? 'Select a function to inspect its samples'}</strong>
        {selected && (
          <dl>
            <dt>Including callees</dt>
            <dd>
              {weight(selected.value)} · {share(selected)}
            </dd>
            <dt>Self</dt>
            <dd>{weight(self(selected))}</dd>
          </dl>
        )}
        <p>
          {selected
            ? 'Self excludes samples attributed to called functions.'
            : 'Hover or focus for a preview. Select to keep the details here.'}
        </p>
        {selected && selected !== root && (
          <div className="profile-flame-actions">
            <button type="button" onClick={() => zoomTo(selected)}>
              Zoom to this frame
            </button>
          </div>
        )}
        {related && (related.callers.length > 0 || related.callees.length > 0) && (
          <div className="profile-flame-related">
            {(
              [
                ['Called from', related.callers],
                ['Calls', related.callees],
              ] as const
            ).map(([title, list]) => (
              <div key={title}>
                <h4>{title}</h4>
                {list.length === 0 && <small>None recorded</small>}
                {list.map(([name, value]) => (
                  <button
                    type="button"
                    key={name}
                    title={name}
                    onClick={() => {
                      const node = findNode(root, name);
                      if (node) setSelection({ root, node });
                    }}
                  >
                    <span>{label(name)}</span>
                    <span>{weight(value)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
