'use client';

import { useEffect } from 'react';

// Session recording is heavy, so it loads only once the page is idle,
// after the first paint and the intro, and never competes with scrolling.
export default function Clarity() {
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      import('@microsoft/clarity').then(({ default: clarity }) => {
        if (!cancelled) clarity.init('xqup96jm8b');
      });
    };
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1));
    const timer = window.setTimeout(() => idle(start, { timeout: 4000 }), 6000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);

  return null;
}
