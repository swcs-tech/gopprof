import { PauseIcon, VolumeOffIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { decompressFrames, parseGIF } from 'gifuct-js';
import { Play } from 'lucide-react';
import { useTheme } from 'next-themes';
import { IconVolumeUpOutline18 as Volume2 } from 'nucleo-ui-essential-outline-18';
import { useEffect, useRef, useState } from 'react';

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const eyeWhite = 230;
const eyeDensity = 0.75;
const pupilReach = 16;

// Marks pixels that are not eye white but have eye white within reach on all four sides:
// the pupils. Dark mode leaves them unlit so the eyes keep dark pupils on a white eye.
function enclosedByWhite(white: Uint8Array, width: number, height: number) {
  const left = new Int32Array(width * height);
  const right = new Int32Array(width * height);
  const up = new Int32Array(width * height);
  const down = new Int32Array(width * height);
  for (let y = 0; y < height; y++) {
    let seen = -1e6;
    for (let x = 0; x < width; x++) {
      if (white[y * width + x]) seen = x;
      left[y * width + x] = seen;
    }
    seen = 1e6;
    for (let x = width - 1; x >= 0; x--) {
      if (white[y * width + x]) seen = x;
      right[y * width + x] = seen;
    }
  }
  for (let x = 0; x < width; x++) {
    let seen = -1e6;
    for (let y = 0; y < height; y++) {
      if (white[y * width + x]) seen = y;
      up[y * width + x] = seen;
    }
    seen = 1e6;
    for (let y = height - 1; y >= 0; y--) {
      if (white[y * width + x]) seen = y;
      down[y * width + x] = seen;
    }
  }
  const enclosed = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      enclosed[i] = Number(
        !white[i] &&
          x - left[i] <= pupilReach &&
          right[i] - x <= pupilReach &&
          y - up[i] <= pupilReach &&
          down[i] - y <= pupilReach,
      );
    }
  return enclosed;
}
export function GopherDither() {
  const [sound, setSound] = useState(false);
  const [soundError, setSoundError] = useState('');
  const audio = useRef<AudioContext | null>(null);
  const lastChirp = useRef(0);
  const highlighted = useRef(false);
  const repaint = useRef(() => {});
  useEffect(
    () => () => {
      void audio.current?.close();
      audio.current = null;
    },
    [],
  );
  async function chirp(enabled = sound) {
    if (!enabled || document.hidden || Date.now() - lastChirp.current < 600) return;
    lastChirp.current = Date.now();
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      await context.resume();
      if (context.state !== 'running') return;
      const start = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(620, start);
      oscillator.frequency.exponentialRampToValueAtTime(1100, start + 0.08);
      oscillator.frequency.exponentialRampToValueAtTime(740, start + 0.19);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.045, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.24);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        if (context.state !== 'closed') void context.suspend();
      };
      setSoundError('');
    } catch {
      setSound(false);
      setSoundError('Audio unavailable in this browser.');
    }
  }
  function highlight(active: boolean) {
    highlighted.current = active;
    repaint.current();
  }
  const canvas = useRef<HTMLCanvasElement>(null);
  const dark = useTheme().resolvedTheme === 'dark';
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const playing = useRef(!reduced);
  const updatePlayback = useRef(() => {});
  useEffect(() => {
    playing.current = !paused && !reduced;
    updatePlayback.current();
  }, [paused, reduced]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(media.matches);
    change();
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const accent = getComputedStyle(target)
      .getPropertyValue('--landing-accent-rgb')
      .split(',')
      .map(Number);
    // Dark mode draws the same line-art dither as light mode in light ink, but keeps the eye
    // whites lit and the pupils dark, so the eyes do not turn into a photographic negative.
    const tone = dark ? 235 : 35;
    const paper = dark ? 17 : 250;
    // On hover the dark eye whites pick up a light tint of the accent instead of staying white.
    const eyeTint = accent.map((c) => Math.round(c * 0.35 + tone * 0.65));
    const context = target.getContext('2d');
    if (!context) {
      setFailed(true);
      return;
    }
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let visible = true;
    let resume = () => {};
    const stop = () => clearTimeout(timer);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      stop();
      resume();
    });
    observer.observe(target);
    const visibility = () => {
      stop();
      resume();
    };
    document.addEventListener('visibilitychange', visibility);
    async function load() {
      try {
        const response = await fetch('/landing/gopher-dance.gif', { signal: abort.signal });
        if (!response.ok) throw new Error('Gopher asset unavailable');
        const gif = parseGIF(await response.arrayBuffer());
        if (abort.signal.aborted) return;
        const frames = decompressFrames(gif, true);
        const composite = document.createElement('canvas');
        composite.width = gif.lsd.width;
        composite.height = gif.lsd.height;
        target!.width = gif.lsd.width;
        target!.height = gif.lsd.height;
        const ctx = composite.getContext('2d')!;
        const patch = document.createElement('canvas');
        const patchContext = patch.getContext('2d')!;
        let index = 0;
        let restore: ImageData | undefined;
        function draw() {
          if (abort.signal.aborted) return;
          const previous = frames[(index + frames.length - 1) % frames.length];
          if (index === 0) ctx.clearRect(0, 0, composite.width, composite.height);
          else if (previous.disposalType === 2)
            ctx.clearRect(
              previous.dims.left,
              previous.dims.top,
              previous.dims.width,
              previous.dims.height,
            );
          else if (previous.disposalType === 3 && restore) ctx.putImageData(restore, 0, 0);
          const frame = frames[index];
          restore =
            frame.disposalType === 3
              ? ctx.getImageData(0, 0, composite.width, composite.height)
              : undefined;
          patch.width = frame.dims.width;
          patch.height = frame.dims.height;
          const pixels = patchContext.createImageData(patch.width, patch.height);
          pixels.data.set(frame.patch);
          patchContext.putImageData(pixels, 0, 0);
          ctx.drawImage(patch, frame.dims.left, frame.dims.top);
          paint();
          index = (index + 1) % frames.length;
          if (playing.current && visible && !document.hidden)
            timer = setTimeout(draw, Math.max(100, frame.delay * 3));
        }
        function paint() {
          const output = ctx.getImageData(0, 0, composite.width, composite.height);
          const { width, height, data } = output;
          const lum = new Float32Array(width * height);
          const white = new Uint8Array(width * height);
          for (let i = 0; i < width * height; i++) {
            const alpha = data[i * 4 + 3] / 255;
            lum[i] =
              (data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722) * alpha +
              255 * (1 - alpha);
            white[i] = Number(alpha > 0.5 && lum[i] > eyeWhite);
          }
          const pupil = dark ? enclosedByWhite(white, width, height) : undefined;
          for (let y = 0; y < height; y++)
            for (let x = 0; x < width; x++) {
              const i = y * width + x;
              // Light dots on black read heavier than dark dots on white, so dark mode thins them.
              const level = dark ? Math.min(1, (lum[i] / 255) * 1.1) : lum[i] / 255;
              const threshold = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
              const dithered = level < threshold;
              // In light mode the eye whites are bare page; dotting them here keeps the same weight.
              const eye = white[i] && threshold > 1 - eyeDensity;
              const ink = pupil ? (eye || (!white[i] && dithered)) && !pupil[i] : dithered;
              const hover = highlighted.current && lum[i] > 65;
              const color = !hover ? undefined : dark && white[i] ? eyeTint : accent;
              data[i * 4] = ink ? (color?.[0] ?? tone) : paper;
              data[i * 4 + 1] = ink ? (color?.[1] ?? tone) : paper;
              data[i * 4 + 2] = ink ? (color?.[2] ?? tone) : paper;
              data[i * 4 + 3] = 255;
            }
          context!.putImageData(output, 0, 0);
        }
        repaint.current = paint;
        resume = () => {
          if (playing.current && visible && !document.hidden) draw();
        };
        updatePlayback.current = () => {
          stop();
          resume();
        };
        draw();
      } catch (_error) {
        if (!abort.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => {
      abort.abort();
      stop();
      repaint.current = () => {};
      updatePlayback.current = () => {};
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [dark]);
  return (
    <>
      <button
        type="button"
        className="gopher-stage"
        aria-label="Say hello to the gopher"
        disabled={failed}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') {
            highlight(true);
            void chirp();
          }
        }}
        onPointerLeave={() => highlight(false)}
        onFocus={() => highlight(true)}
        onBlur={() => highlight(false)}
        onClick={() => {
          highlight(true);
          void chirp();
        }}
      >
        {failed ? (
          <span>Gopher illustration unavailable.</span>
        ) : (
          <canvas
            ref={canvas}
            aria-label="Dancing Go gopher in dithering, blue on hover"
            role="img"
          />
        )}
      </button>
      <div className="gopher-caption">
        <div className="gopher-controls">
          <button
            type="button"
            disabled={reduced || failed}
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? 'Play gopher animation' : 'Pause gopher animation'}
          >
            {paused || reduced ? (
              <Play size={14} />
            ) : (
              <HugeiconsIcon icon={PauseIcon} size={14} strokeWidth={1.5} aria-hidden="true" />
            )}{' '}
            <span className="gopher-control-label">
              {reduced ? 'Still mode' : paused ? 'Play' : 'Pause'}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={sound}
            aria-label={sound ? 'Mute gopher sound' : 'Enable gopher sound'}
            onClick={() => {
              setSound(!sound);
              if (!sound) void chirp(true);
              else void audio.current?.suspend();
            }}
          >
            {sound ? (
              <Volume2 size={14} />
            ) : (
              <HugeiconsIcon icon={VolumeOffIcon} size={14} strokeWidth={1.5} aria-hidden="true" />
            )}{' '}
            <span className="gopher-control-label">Sound {sound ? 'on' : 'off'}</span>
          </button>
        </div>
      </div>
      {soundError && (
        <p className="gopher-audio-error" role="status">
          {soundError}
        </p>
      )}
    </>
  );
}
