import { decompressFrames, type ParsedFrame, parseGIF } from 'gifuct-js';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

const repository = 'https://github.com/atharvamhaske/gofunc';
export function LandingFooter() {
  const footer = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frameIndex = useRef(0);
  const wordmark = useRef<HTMLDivElement>(null);
  const mascot = useRef<HTMLDivElement>(null);
  const travelTime = useRef(0);
  const [frames, setFrames] = useState<ParsedFrame[]>([]);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const running = visible && !hidden && !reduced && frames.length > 0;
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(media.matches);
    const visibility = () => setHidden(document.hidden);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (footer.current) observer.observe(footer.current);
    media.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    const abort = new AbortController();
    void fetch('/landing/gopher-run.gif', { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Running gopher unavailable');
        const decoded = decompressFrames(parseGIF(await response.arrayBuffer()), true);
        if (!abort.signal.aborted) setFrames(decoded);
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted) console.warn('Footer gopher unavailable', error);
      });
    return () => {
      abort.abort();
      observer.disconnect();
      media.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    if (!frames.length || !canvas.current) return;
    const context = canvas.current.getContext('2d');
    if (!context) {
      console.warn('Footer gopher canvas unavailable');
      return;
    }
    const accent = getComputedStyle(canvas.current)
      .getPropertyValue('--landing-accent-rgb')
      .split(',')
      .map(Number);
    let timer: ReturnType<typeof setTimeout>;
    function draw() {
      const frame = frames[frameIndex.current];
      const pixels = context!.createImageData(frame.dims.width, frame.dims.height);
      pixels.data.set(frame.patch);
      for (let i = 0; i < pixels.data.length; i += 4) {
        if (pixels.data[i] === pixels.data[i + 1] && pixels.data[i + 1] === pixels.data[i + 2])
          continue;
        const color = pixels.data[i + 2] > pixels.data[i] ? accent : [35, 35, 35];
        pixels.data.set(color, i);
      }
      context!.putImageData(pixels, 0, 0);
      if (running) {
        frameIndex.current = (frameIndex.current + 1) % frames.length;
        timer = setTimeout(draw, frame.delay);
      }
    }
    draw();
    return () => clearTimeout(timer);
  }, [frames, running]);
  useEffect(() => {
    const track = wordmark.current;
    const runner = mascot.current;
    if (!track || !runner) return;
    let animation: Animation | undefined;
    let disposed = false;
    function measure() {
      if (disposed) return;
      if (animation) travelTime.current = Number(animation.currentTime ?? 0);
      animation?.cancel();
      const context = document.createElement('canvas').getContext('2d');
      if (!context) return;
      const bounds = track!.getBoundingClientRect();
      const style = getComputedStyle(track!);
      context.font = `${style.fontSize} ${style.fontFamily}`;
      const metrics = context.measureText('Mg');
      const letters = Array.from(track!.querySelectorAll<HTMLElement>('[data-letter]'));
      const surfaces = letters
        .filter((letter) => letter.textContent !== '.')
        .map((letter) => {
          const box = letter.getBoundingClientRect();
          const glyph = context.measureText(letter.textContent ?? '');
          const baseline =
            (box.height - metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2 +
            metrics.fontBoundingBoxAscent;
          return {
            x: box.left - bounds.left + box.width / 2,
            y: box.top - bounds.top + baseline - glyph.actualBoundingBoxAscent,
            width: box.width,
          };
        });
      const width = runner!.offsetWidth;
      const height = runner!.offsetHeight;
      const keyframes: Keyframe[] = [];
      function pose(x: number, y: number, scale = 1, opacity = 1) {
        keyframes.push({
          transform: `translate3d(${x - width / 2}px,${y - height}px,0) scale(${2 - scale},${scale})`,
          opacity,
        });
      }
      surfaces.forEach((surface, index) => {
        pose(surface.x, surface.y, 1, index === 0 ? 0 : 1);
        pose(surface.x + surface.width * 0.18, surface.y);
        const next = surfaces[index + 1];
        if (!next) {
          pose(surface.x + surface.width * 0.25, surface.y, 1, 0);
          return;
        }
        const start = surface.x + surface.width * 0.18;
        const end = next.x - next.width * 0.18;
        const lift = Math.max(height * 0.4, Math.abs(next.y - surface.y) * 0.6);
        for (let step = 1; step <= 8; step++) {
          const progress = step / 8;
          pose(
            start + (end - start) * progress,
            surface.y + (next.y - surface.y) * progress - 4 * lift * progress * (1 - progress),
            step === 8 ? 0.9 : 1,
          );
        }
      });
      animation = runner!.animate(keyframes, { duration: 12000, iterations: Infinity });
      animation.currentTime = reduced ? 12000 / (keyframes.length - 1) : travelTime.current;
      if (!running) animation.pause();
    }
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    void document.fonts.ready.then(measure);
    return () => {
      disposed = true;
      observer.disconnect();
      if (animation) travelTime.current = Number(animation.currentTime ?? 0);
      animation?.cancel();
    };
  }, [running, reduced]);
  return (
    <footer id="footer" ref={footer} className="landing-footer pb-4!" data-running={running}>
      <div className="footer-top">
        <div>
          <p className="footer-invitation">
            Stay curious.
            <br />
            See what runs underneath.
          </p>
          <p className="footer-description">A small laboratory for big Go questions.</p>
        </div>
        <nav aria-label="Footer navigation" className="flex-wrap gap-x-8! gap-y-6">
          <div>
            <span>Explore</span>
            <Link to="/lab">Laboratory</Link>
            <Link to="/lab/challenges">Challenges</Link>
            <Link to="/lab/tools">Runtime tools</Link>
            <Link to="/vs/go-tool-trace">Compare</Link>
          </div>
          <div>
            <span>Build</span>
            <Link to="/local">Run locally</Link>
            <Link to="/mcp">MCP server</Link>
            <a href={`${repository}/blob/main/docs/RUNBOOK.md`}>
              Runbook <ArrowUpRight size={13} />
            </a>
            <a href={repository}>
              GitHub <ArrowUpRight size={13} />
            </a>
          </div>
          <div>
            <span>Legal</span>
            <Link to="/terms">Terms of use</Link>
            <Link to="/data-policy">Data policy</Link>
          </div>
        </nav>
      </div>
      <div ref={wordmark} className="footer-wordmark" role="img" aria-label="gofunc.xyz">
        <span aria-hidden="true">
          {Array.from('gofunc.xyz').map((letter, index) => (
            <span data-letter key={index} className={index >= 6 ? 'footer-domain' : undefined}>
              {letter}
            </span>
          ))}
        </span>
        <div ref={mascot} className="footer-mascot" aria-hidden="true">
          <canvas ref={canvas} width="12" height="14" />
        </div>
      </div>
      <div className="footer-bottom pt-3!">
        <div className="footer-maker gap-0!">
          <span>
            Curated by <a href="https://github.com/atharvamhaske">Atharva Mhaske</a>
          </span>
          <span className="footer-note">© {new Date().getFullYear()} All Rights Reserved</span>
        </div>
        <span className="flex flex-wrap gap-x-3">
          <a href="https://github.com/egonelbre/gophers">Gophers by Egon Elbre · CC0</a>
          <a href="https://rareui.com">Theme toggle by Rare UI</a>
        </span>
      </div>
    </footer>
  );
}
