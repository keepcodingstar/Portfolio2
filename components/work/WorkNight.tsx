'use client';

import { useEffect } from 'react';
import { isNightNow } from '@/components/nightClock';

/**
 * Keeps the /work pages on the visitor's clock. A layout mounts it once, so a
 * ?sky= preview holds while moving between projects. It must be a passive
 * effect: the homepage's SkyEffects clears these attributes in its own passive
 * cleanup, which React runs first. Nothing is cleared on leaving, because the
 * homepage sets both again and the veil between them should stay dark.
 */
export default function WorkNight() {
  useEffect(() => {
    const root = document.documentElement;
    const sky = new URLSearchParams(location.search).get('sky');
    function sync() {
      if (isNightNow(sky)) root.dataset.light = root.dataset.field = 'night';
      else {
        delete root.dataset.light;
        delete root.dataset.field;
      }
    }
    sync();
    const clock = window.setInterval(sync, 60000);
    return () => window.clearInterval(clock);
  }, []);
  return null;
}
