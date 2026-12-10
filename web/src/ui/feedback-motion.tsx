import { type HTMLAttributes, useLayoutEffect, useRef, useState } from 'react';

const easing = 'cubic-bezier(.23,1,.32,1)';
export function animateFeedback(element: HTMLElement, frames: Keyframe[], duration: number) {
  if (document.documentElement.dataset.motionInput !== 'pointer') return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return element.animate(reduced ? frames.map(({ opacity }) => ({ opacity })) : frames, {
    duration: reduced ? 100 : duration,
    easing,
  });
}

export function MotionPresence({
  present,
  kind,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { present: boolean; kind: 'dialog' | 'answer' }) {
  const [mounted, setMounted] = useState(present);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (present && !mounted) {
      setMounted(true);
      return;
    }
    if (!root.current) return;
    const frames = [{ opacity: 0 }, { opacity: 1 }];
    const surface =
      kind === 'dialog' ? root.current.querySelector<HTMLElement>('.modal') : root.current;
    const movement = kind === 'dialog' ? 'scale(.97)' : 'translateY(4px)';
    const surfaceFrames = [
      { opacity: 0, transform: movement },
      { opacity: 1, transform: 'none' },
    ];
    if (!present) {
      frames.reverse();
      surfaceFrames.reverse();
    }
    const backdrop = kind === 'dialog' ? animateFeedback(root.current, frames, 150) : undefined;
    const animation = surface
      ? animateFeedback(
          surface,
          surfaceFrames,
          present ? (kind === 'dialog' ? 200 : 180) : kind === 'dialog' ? 150 : 120,
        )
      : undefined;
    if (!present) {
      if (animation) animation.onfinish = () => setMounted(false);
      else setMounted(false);
    }
    return () => {
      backdrop?.cancel();
      animation?.cancel();
    };
  }, [present, mounted, kind]);
  return mounted ? (
    <div {...props} ref={root}>
      {children}
    </div>
  ) : null;
}
