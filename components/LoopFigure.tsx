'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A looping CSS animation on the fee guides (the drawing comes in as children, rendered on the
 * server). The loop itself is CSS (globals.css, "Fee guide figures"); this only pauses it, with the
 * button and while off screen. Under reduced motion nothing moves and the finished state shows.
 * The drawing is one image to assistive technology: `label` says what it shows.
 */
export function LoopFigure({ label, children }: { label: string; children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setOffscreen(!entry!.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="loop" ref={ref} data-paused={paused || offscreen ? '' : undefined}>
      <div className="loop-stage" role="img" aria-label={label}>
        <div aria-hidden="true">{children}</div>
      </div>
      <button type="button" className="btn ghost small loop-toggle" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
        {paused ? 'Play the animation' : 'Pause the animation'}
      </button>
    </div>
  );
}
