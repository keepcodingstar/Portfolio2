'use client';

import { useEffect, useRef } from 'react';

const COUNT = 38;
/** How close the cursor gets, in px, before a firefly takes off. */
const REACH = 150;

type Fly = {
  x: number; y: number;       // the spot it hovers around, as a share of the footer
  depth: number;              // 0 far up the field, 1 close to the camera
  sway: number; bob: number;  // how far it wanders, in px
  speed: number; phase: number;
  period: number; lit: number; // seconds per blink cycle, share of it spent glowing
  dx: number; dy: number;     // how far it has fled from its spot, in px
  vx: number; vy: number;     // px per second
  scare: number;              // 1 just startled, fading to 0
};

// A fixed sequence, so the swarm is composed once and never clumps by chance.
function swarm(count: number): Fly[] {
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const flies: Fly[] = [];
  while (flies.length < count) {
    // R2 sequence: evenly spread, without looking like a grid.
    const n = flies.length + 1;
    const x = (n * 0.7548776662 + random() * 0.05) % 1;
    const depth = (n * 0.5698402909 + random() * 0.05) % 1;
    flies.push({
      x, depth,
      y: 0.3 + depth * 0.62,
      sway: 8 + depth * 20, bob: 6 + depth * 13,
      speed: 0.22 + random() * 0.26,
      phase: random() * Math.PI * 2,
      period: 3.6 + random() * 4.4,
      lit: 0.5 + random() * 0.25,
      dx: 0, dy: 0, vx: 0, vy: 0, scare: 0,
    });
  }
  return flies;
}

function glowSprite() {
  const size = 128;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const ctx = sprite.getContext('2d')!;
  const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, 'rgba(255,252,214,1)');
  glow.addColorStop(0.055, 'rgba(249,240,140,.95)');
  glow.addColorStop(0.13, 'rgba(222,226,98,.36)');
  glow.addColorStop(0.38, 'rgba(178,204,72,.1)');
  glow.addColorStop(1, 'rgba(150,190,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

/**
 * Fireflies over the night footer. Each one hovers around its own spot and
 * fades in and out slowly. A cursor or finger that comes near sends it flying
 * away; it drifts back once left alone. The loop runs only while the footer is
 * on screen at night; with reduced motion they hang still.
 */
export default function Fireflies() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const root = document.documentElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let sprite: HTMLCanvasElement | undefined;
    let flies: Fly[] = [];
    let width = 0, height = 0, frame = 0, visible = false, last = 0;
    let pointer: { x: number; y: number } | undefined;
    let lift = 0;

    function draw(ms: number) {
      const time = ms / 1000;
      const step = Math.min(0.05, Math.max(0, (ms - last) / 1000));
      last = ms;
      const box = pointer && canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      const small = width < 700 ? 0.8 : 1;
      for (const fly of flies) {
        const t = time * fly.speed + fly.phase;
        // Two slow waves per axis: a loose hover, never a visible loop.
        const homeX = fly.x * width + (Math.sin(t) + 0.45 * Math.sin(t * 2.3 + 1)) * fly.sway;
        const homeY = fly.y * height + (Math.cos(t * 1.27) + 0.4 * Math.sin(t * 2.9)) * fly.bob;
        if (pointer && box) {
          const awayX = homeX + fly.dx - (pointer.x - box.left);
          const awayY = homeY + fly.dy - (pointer.y - box.top);
          const distance = Math.hypot(awayX, awayY) || 1;
          if (distance < REACH) {
            const push = (1 - distance / REACH) * 5200 * step;
            // A little sideways, each its own way, so they scatter.
            const turn = Math.sin(fly.phase) * 0.6;
            fly.vx += ((awayX - awayY * turn) / distance) * push;
            fly.vy += ((awayY + awayX * turn) / distance) * push;
            fly.scare = 1;
          }
        }
        // A weak pull home against strong drag: quick to leave, slow to return.
        fly.vx = (fly.vx - fly.dx * 2.2 * step) * Math.exp(-2.6 * step);
        fly.vy = (fly.vy - fly.dy * 2.2 * step) * Math.exp(-2.6 * step);
        fly.dx += fly.vx * step;
        fly.dy += fly.vy * step;
        fly.scare *= Math.exp(-0.9 * step);
        const x = homeX + fly.dx;
        const y = homeY + fly.dy;
        const cycle = (time / fly.period + fly.phase) % 1;
        const blink = cycle < fly.lit ? Math.sin((cycle / fly.lit) * Math.PI) ** 1.4 : 0;
        const pulse = still.matches ? 0.8 : Math.max(blink, fly.scare);
        if (pulse < 0.01) continue;
        const size = (22 + fly.depth * 44) * small * (0.8 + pulse * 0.2);
        ctx.globalAlpha = pulse * (0.62 + fly.depth * 0.38);
        ctx.drawImage(sprite!, x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }
    function loop(ms: number) {
      draw(ms);
      frame = requestAnimationFrame(loop);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (root.dataset.field !== 'night' || !visible || !width) {
        ctx.clearRect(0, 0, width, height);
        return;
      }
      sprite ??= glowSprite();
      const wanted = width < 700 ? COUNT / 2 : COUNT;
      if (flies.length !== wanted) flies = swarm(wanted);
      if (still.matches) draw(0);
      else frame = requestAnimationFrame(loop);
    }

    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      const dpr = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sync();
    });
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const field = new MutationObserver(sync);
    // The canvas sits behind the links, so it listens on the window.
    const point = (event: PointerEvent) => {
      clearTimeout(lift);
      pointer = { x: event.clientX, y: event.clientY };
    };
    const leave = () => { pointer = undefined; };
    // A lifted finger leaves no cursor behind. Give a tap time to be felt.
    const release = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') lift = window.setTimeout(leave, 350);
    };
    addEventListener('pointermove', point, { passive: true });
    addEventListener('pointerdown', point, { passive: true });
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    root.addEventListener('pointerleave', leave);
    resize.observe(canvas);
    view.observe(canvas);
    field.observe(root, { attributes: true, attributeFilter: ['data-field'] });
    still.addEventListener('change', sync);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(lift);
      removeEventListener('pointermove', point);
      removeEventListener('pointerdown', point);
      removeEventListener('pointerup', release);
      removeEventListener('pointercancel', release);
      root.removeEventListener('pointerleave', leave);
      resize.disconnect();
      view.disconnect();
      field.disconnect();
      still.removeEventListener('change', sync);
    };
  }, []);

  return <canvas className="gs-fireflies" ref={ref} />;
}
