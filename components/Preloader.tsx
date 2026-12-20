'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Odometer from '@/components/Odometer';

// Runs before paint on the client (so a skipped intro never flashes), falls back
// to useEffect during SSR where layout effects can't run.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// The count and the first painted cloud frame run in parallel. The exit
// waits for both. These deadlines only guard against missing events.
const COUNT_SPEED = 1.15;
const CLOUD_WAIT_MS = 4200;
const FADE_SAFETY_MS = 2200;

function Counter({
  onDone,
  speed,
  timeoutMs,
}: {
  onDone: () => void;
  speed: number;
  timeoutMs: number;
}) {
  const done = useRef(false);
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onDone();
  }, [onDone]);

  useEffect(() => {
    const id = window.setTimeout(finish, timeoutMs);
    return () => clearTimeout(id);
  }, [finish, timeoutMs]);

  return (
    <div className="loader-num" aria-label="Loading">
      <Odometer steps={[0, 15, 52, 99]} jitter={5} speed={speed} onDone={finish} />
      <i>%</i>
    </div>
  );
}

export default function Preloader() {
  const [done, setDone] = useState(false);
  const exitSafety = useRef(0);
  const completed = useRef(false);
  const countFinished = useRef(false);
  const cloudsRevealed = useRef(false);

  const finishWhenReady = useCallback(() => {
    if (completed.current || !countFinished.current || !cloudsRevealed.current) return;
    completed.current = true;
    // The same DOM change starts the digit and navigation fades. A delayed
    // React commit (e.g. a pending cloud texture) can't leave the digits up
    // while the hero timeline is already playing.
    document.body.classList.remove('preloading');
    window.dispatchEvent(new Event('preloader:done'));
    exitSafety.current = window.setTimeout(() => setDone(true), FADE_SAFETY_MS);
  }, []);

  useIsomorphicLayoutEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Play only once per real document load. `html.pl-cover` is the
    // once-per-document marker — the pre-paint script in layout.tsx adds it on
    // every document load of the homepage, and this component removes it when
    // the intro clears. So an in-session SPA navigation back to the homepage
    // (Preloader remounts, same document, cover long gone) skips entirely — as
    // does reduced motion.
    const shouldPlay = !reduced && document.documentElement.classList.contains('pl-cover');

    // Skipping: drop the cover so the nav, clouds and hero all render at rest.
    // CloudField/SkyHero read the absence of `preloading` and appear immediately,
    // so no count, no curtain.
    if (!shouldPlay) {
      document.documentElement.classList.remove('pl-cover', 'pl-reveal');
      document.body.classList.remove('preloading');
      setDone(true);
      return;
    }

    // Mark the document as "preloading" so chrome that lives ABOVE the intro
    // (the side-nav) can stay hidden until the loader clears. Added here, before
    // AltitudeProvider reveals the body, so the nav never flashes in first.
    document.body.classList.add('preloading');
    // User scroll is locked for the loading period by the input-blocking effect
    // below (NOT via body overflow, which would clamp AltitudeProvider's
    // centre-anchor scroll back to the top).

    // Keep the opaque first-paint cover through the initial WebGL draw.
    // Wait for the actual fade, even if a busy first frame delays its start.
    const root = document.documentElement;
    let fadeSafety = 0;
    const uncover = () => {
      if (cloudsRevealed.current) return;
      window.clearTimeout(fadeSafety);
      root.classList.remove('pl-cover', 'pl-reveal');
      cloudsRevealed.current = true;
      finishWhenReady();
    };
    const onFadeEnd = (event: AnimationEvent) => {
      if (event.animationName === 'intro-uncover' && event.target === document.body) uncover();
    };
    const reveal = () => {
      window.clearTimeout(safetyId);
      window.removeEventListener('clouds:ready', reveal);
      root.classList.add('pl-reveal');
      fadeSafety = window.setTimeout(uncover, FADE_SAFETY_MS);
    };
    document.body.addEventListener('animationend', onFadeEnd);
    window.addEventListener('clouds:ready', reveal);
    const safetyId = window.setTimeout(reveal, CLOUD_WAIT_MS);
    return () => {
      window.removeEventListener('clouds:ready', reveal);
      document.body.removeEventListener('animationend', onFadeEnd);
      window.clearTimeout(safetyId);
      window.clearTimeout(fadeSafety);
      window.clearTimeout(exitSafety.current);
      root.classList.remove('pl-reveal');
    };
  }, [finishWhenReady]);

  // Lock USER scrolling while the intro is up (count + reveal). We deliberately
  // do NOT use overflow:hidden — that collapses the page height and yanks
  // AltitudeProvider's centre-anchor (the page is parked at the sky, scrollY > 0)
  // back to the top. Instead we swallow user scroll INPUT — wheel, touch and the
  // scroll keys. Programmatic window.scrollTo (the sky anchor) is unaffected, so
  // the hero still lands centred; the moment the loader clears, scroll is free.
  useEffect(() => {
    if (done) return;
    const block = (e: Event) => e.preventDefault();
    const SCROLL_KEYS = new Set([
      'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar',
    ]);
    const onKey = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) e.preventDefault();
    };
    window.addEventListener('wheel', block, { passive: false });
    window.addEventListener('touchmove', block, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', block);
      window.removeEventListener('touchmove', block);
      window.removeEventListener('keydown', onKey);
    };
  }, [done]);

  const handleCountDone = useCallback(() => {
    countFinished.current = true;
    // On slower loads, hold the final reading until the cloud reveal has
    // finished. Their parting animation cannot race the first appearance.
    finishWhenReady();
  }, [finishWhenReady]);

  if (done) return null;
  return (
    <div
      className="loader-core"
      onAnimationEnd={(event) => {
        if (event.animationName !== 'intro-exit') return;
        window.clearTimeout(exitSafety.current);
        setDone(true);
      }}
    >
      <Counter onDone={handleCountDone} speed={COUNT_SPEED} timeoutMs={5000} />
    </div>
  );
}
