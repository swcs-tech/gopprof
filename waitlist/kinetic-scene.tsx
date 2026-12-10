import { decompressFrames, type ParsedFrame, parseGIF } from 'gifuct-js';
import { useEffect, useRef, useState } from 'react';

import wordFlow from './word-flow.png';

const flowWidth = 64,
  flowHeight = 88,
  flowColumns = 12,
  flowFrames = 94,
  flowFps = 12;

export function KineticScene({ still }: { still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const left = useRef<HTMLCanvasElement>(null);
  const right = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const [frames, setFrames] = useState<ParsedFrame[]>([]);
  const [flow, setFlow] = useState<ImageData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      const [gif, texture] = await Promise.all([
        fetch('/landing/gopher-run.gif', { signal: abort.signal }),
        fetch(wordFlow, { signal: abort.signal }),
      ]);
      if (!gif.ok || !texture.ok) throw new Error('Animation assets unavailable');
      const decoded = decompressFrames(parseGIF(await gif.arrayBuffer()), true);
      if (!decoded.length) throw new Error('Gopher animation is empty');
      const image = await createImageBitmap(await texture.blob());
      try {
        const buffer = document.createElement('canvas');
        buffer.width = image.width;
        buffer.height = image.height;
        const context = buffer.getContext('2d');
        if (!context) throw new Error('Motion texture unavailable');
        context.drawImage(image, 0, 0);
        if (!abort.signal.aborted) {
          setFlow(context.getImageData(0, 0, image.width, image.height));
          setFrames(decoded);
        }
      } finally {
        image.close();
      }
    }
    void load().catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    const target = canvas.current;
    const context = target?.getContext('2d');
    const surface = target?.closest<HTMLElement>('.waitlist-hero');
    const gophers = [left.current?.getContext('2d'), right.current?.getContext('2d')];
    if (!target || !context || gophers.some((gopher) => !gopher)) {
      setFailed(true);
      return;
    }
    const ink = getComputedStyle(target).getPropertyValue('--landing-ink').trim();
    const paper = getComputedStyle(target).getPropertyValue('--landing-paper').trim();
    const word = 'gofunc';
    const sprites = frames.map((frame) => {
      const image = new ImageData(
        new Uint8ClampedArray(frame.patch),
        frame.dims.width,
        frame.dims.height,
      );
      for (let index = 0; index < image.data.length; index += 4) {
        if (!image.data[index + 3]) continue;
        const isEye = image.data[index] < 40 && image.data[index + 1] < 40;
        const value = isEye ? 35 : 255;
        image.data[index] = value;
        image.data[index + 1] = value;
        image.data[index + 2] = value;
      }
      return image;
    });
    let width = 0;
    let height = 0;
    let visible = false;
    let animation = 0;
    let previous = 0;
    const hover = matchMedia('(hover: hover) and (pointer: fine)');
    const pointer = { x: 0, y: 0, toX: 0, toY: 0, strength: 0, active: false };

    function move(event: PointerEvent) {
      if (still || event.pointerType !== 'mouse' || !hover.matches) return;
      const bounds = target!.getBoundingClientRect();
      pointer.toX = event.clientX - bounds.left;
      pointer.toY = event.clientY - bounds.top;
      if (!pointer.active) {
        pointer.x = pointer.toX;
        pointer.y = pointer.toY;
      }
      pointer.active = true;
    }
    function leave() {
      pointer.active = false;
    }

    function sample(frame: number, u: number, v: number): number {
      if (!flow) return 0;
      const x = Math.max(0, Math.min(flowWidth - 1, u * (flowWidth - 1)));
      const y = Math.max(0, Math.min(flowHeight - 1, v * (flowHeight - 1)));
      const ix = Math.floor(x),
        iy = Math.floor(y),
        fx = x - ix,
        fy = y - iy;
      const ox = (frame % flowColumns) * flowWidth,
        oy = Math.floor(frame / flowColumns) * flowHeight;
      const pixel = (px: number, py: number) =>
        flow.data[((oy + py) * flow.width + ox + px) * 4] / 255;
      const right = Math.min(ix + 1, flowWidth - 1),
        bottom = Math.min(iy + 1, flowHeight - 1);
      const top = pixel(ix, iy) * (1 - fx) + pixel(right, iy) * fx;
      const lower = pixel(ix, bottom) * (1 - fx) + pixel(right, bottom) * fx;
      return top * (1 - fy) + lower * fy;
    }

    function draw() {
      if (!width || !height) return;
      const ctx = context!;
      ctx.clearRect(0, 0, width, height);
      const cell = width < 600 ? 12 : 16;
      ctx.font = `${cell * 0.75}px "JetBrains Mono Variable", monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = paper || '#fff';
      const reach = Math.min(width * 0.35, 220);
      const step = ctx.measureText(word).width + cell * 2.2;
      const frame = (time.current * flowFps) % flowFrames;
      const current = Math.floor(frame),
        next = (current + 1) % flowFrames,
        mix = frame - current;
      for (let row = 0, sy = 0; sy < height + cell; row++, sy += cell * 2.1) {
        for (let column = 0, sx = -step; sx < width + step; column++, sx += step) {
          const hash = Math.sin(row * 127.1 + column * 311.7) * 43758.5453;
          const seed = hash - Math.floor(hash);
          const phase = seed * Math.PI * 2;
          const x =
            sx + (seed - 0.5) * step * 0.2 + Math.sin(time.current * 0.35 + phase) * cell * 0.25;
          const y =
            sy +
            (seed - 0.5) * cell * 0.35 +
            Math.cos(time.current * 0.27 + phase * 2) * cell * 0.2;
          const dx = x - pointer.x,
            dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);
          const falloff = Math.max(0, 1 - distance / reach);
          const influence = falloff * falloff * (3 - 2 * falloff) * pointer.strength;
          const density =
            sample(current, x / width, y / height) * (1 - mix) +
            sample(next, x / width, y / height) * mix;
          const coverage = Math.min(1, Math.max(0, (density - 0.12 - seed * 0.12) / 0.22));
          const reveal = 1 - Math.min(1, influence * 1.65);
          if (coverage * reveal < 0.03) continue;
          const center = Math.hypot((x / width - 0.5) * 1.8, (y / height - 0.5) * 1.5);
          const clearance = 1 - 0.78 * Math.exp(-center * center * 4);
          const push = influence * 14;
          ctx.globalAlpha = coverage * clearance * reveal * 0.85;
          ctx.save();
          ctx.translate(
            x + (dx / Math.max(1, distance)) * push,
            y + (dy / Math.max(1, distance)) * push,
          );
          ctx.shadowColor = ink;
          ctx.shadowBlur = influence * 4;
          ctx.shadowOffsetY = influence * 2;
          ctx.fillText(word, 0, 0);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      if (sprites.length) {
        gophers.forEach((gopher, index) => {
          const frame = Math.floor(time.current * 5 + index * 3) % sprites.length;
          gopher!.clearRect(0, 0, 12, 14);
          gopher!.putImageData(sprites[frame], 0, 0);
        });
      } else {
        gophers.forEach((gopher) => {
          gopher!.fillStyle = paper;
          gopher!.fillRect(2, 3, 8, 10);
          gopher!.fillRect(0, 2, 3, 3);
          gopher!.fillRect(9, 2, 3, 3);
          gopher!.fillStyle = ink;
          gopher!.fillRect(4, 5, 1, 2);
          gopher!.fillRect(8, 5, 1, 2);
        });
      }
    }

    function tick(timestamp: number) {
      if (!previous || timestamp - previous >= 33) {
        const elapsed = previous ? Math.min(timestamp - previous, 100) / 1000 : 0.05;
        time.current += elapsed;
        const smoothing = 1 - Math.exp(-elapsed * 12);
        pointer.x += (pointer.toX - pointer.x) * smoothing;
        pointer.y += (pointer.toY - pointer.y) * smoothing;
        pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * smoothing;
        if (!pointer.active && pointer.strength < 0.001) pointer.strength = 0;
        previous = timestamp;
        draw();
      }
      animation = requestAnimationFrame(tick);
    }
    function update() {
      cancelAnimationFrame(animation);
      previous = 0;
      draw();
      if (!still && visible && !document.hidden) animation = requestAnimationFrame(tick);
    }
    const visibility = () => {
      if (document.hidden) leave();
      update();
    };
    const resize = new ResizeObserver(() => {
      const bounds = target.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      target.width = Math.round(width * ratio);
      target.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      update();
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    resize.observe(target);
    intersection.observe(target);
    surface?.addEventListener('pointerenter', move);
    surface?.addEventListener('pointermove', move, { passive: true });
    surface?.addEventListener('pointerleave', leave);
    hover.addEventListener('change', leave);
    window.addEventListener('blur', leave);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(animation);
      resize.disconnect();
      intersection.disconnect();
      surface?.removeEventListener('pointerenter', move);
      surface?.removeEventListener('pointermove', move);
      surface?.removeEventListener('pointerleave', leave);
      hover.removeEventListener('change', leave);
      window.removeEventListener('blur', leave);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [frames, flow, still]);

  return (
    <>
      <div className="waitlist-scene" aria-hidden="true">
        <canvas className="waitlist-ascii" ref={canvas} />
        <div className="waitlist-gopher waitlist-gopher-left">
          <canvas ref={left} width="12" height="14" />
        </div>
        <div className="waitlist-gopher waitlist-gopher-right">
          <canvas ref={right} width="12" height="14" />
        </div>
      </div>
      {failed && (
        <p className="waitlist-scene-status" role="status">
          Background animation unavailable.
        </p>
      )}
    </>
  );
}
