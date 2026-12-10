import { useTheme } from 'next-themes';
import { useEffect, useRef } from 'react';

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// A Bayer-dithered sky in the landing accent, redrawn when its container resizes.
export function DitherField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dark = useTheme().resolvedTheme === 'dark';
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const draw = () => {
      const columns = Math.ceil(element.clientWidth / 4);
      const rows = Math.ceil(element.clientHeight / 4);
      element.width = columns;
      element.height = rows;
      const accent = getComputedStyle(element).getPropertyValue('--landing-accent-rgb');
      context.fillStyle = dark ? '#0b1730' : '#e0efff';
      context.fillRect(0, 0, columns, rows);
      context.fillStyle = `rgb(${accent})`;
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < columns; x++) {
          const depth = (1 - y / rows) * 0.75 + Math.sin(x / 9 + y / 14) * 0.06;
          if (depth > (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16) context.fillRect(x, y, 1, 1);
        }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [dark]);
  return (
    <div aria-hidden="true" className="absolute inset-0 opacity-60 dark:opacity-25">
      <canvas ref={canvas} className="size-full [image-rendering:pixelated]" />
    </div>
  );
}
