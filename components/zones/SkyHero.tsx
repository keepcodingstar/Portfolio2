'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Image, { getImageProps } from 'next/image';
import { gsap } from 'gsap';
import { useAltitude } from '@/components/AltitudeProvider';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// The same photo on the cloud with a different thing in hand. Each visit shows
// one at random, never the one shown last, and it changes again whenever he
// scrolls out of view. `?me=<id>` pins one for testing.
const PORTRAITS = [
  { id: 'book', src: '/hero/sameer-cloud.png' },
  { id: 'macbook', src: '/hero/sameer-cloud-macbook.webp' },
  { id: 'ipad', src: '/hero/sameer-cloud-ipad.webp' },
];

function pickPortrait() {
  const pinned = new URLSearchParams(location.search).get('me');
  const match = PORTRAITS.find(({ id }) => id === pinned);
  if (match) return match.src;
  let last: string | null = null;
  try {
    last = localStorage.getItem('sky-portrait');
  } catch {
    // Storage can be blocked. Any portrait is fine then.
  }
  const options = PORTRAITS.filter(({ id }) => id !== last);
  const next = options[Math.floor(Math.random() * options.length)];
  try {
    localStorage.setItem('sky-portrait', next.id);
  } catch {}
  return next.src;
}

const portraitProps = (src: string) => ({
  src,
  alt: '',
  width: 1800,
  height: 1013,
  sizes: '(max-width: 1680px) 80vw, 1344px',
});

/**
 * The hinge of the whole site: an editorial THESIS read over a cockpit canopy of
 * live sky. You LAND here, at altitude zero. The fold leads with what Sameer
 * actually does, in a big serif statement whose one hand-written ion word carries
 * the brand voice, and pays it off with a glass "View résumé" CTA.
 *
 * The site is BIDIRECTIONAL, so the fold says so on both edges: a glowing ion
 * line runs off the TOP to the creative world and off the BOTTOM to the shipped
 * work. Each marker is a real button wired to the altitude scroller — scrolling
 * UP is the unintuitive move, so it is named, not implied. The top-right corner
 * ("Create › Consume") names the same axis in shorthand.
 *
 * A GSAP timeline reveals the statement, then draws the two edge lines OUTWARD to
 * their off-screen destinations — but only once the preloader clears (the
 * `preloader:done` signal), otherwise the reveal plays hidden behind the white
 * intro field. Reduced motion is handled with gsap.matchMedia: everything simply
 * appears, no movement.
 */
export default function SkyHero() {
  const root = useRef<HTMLElement>(null);
  const { goTo } = useAltitude();
  // The page is prerendered, so the pick happens in the browser. The figure
  // keeps its size meanwhile and the image fades in once loaded.
  const [portrait, setPortrait] = useState<string>();
  const picked = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (picked.current) return;
    picked.current = true;
    setPortrait(pickPortrait());
  }, []);

  // Once he has been seen and is fully off screen, change what he is holding.
  // The next picture is ready before the swap, and a swap that would land after
  // he is back in view waits for the next time he leaves.
  const figure = useRef<HTMLElement>(null);
  useEffect(() => {
    let seen = false;
    let next: { src: string; ready: Promise<void> } | undefined;
    const observer = new IntersectionObserver(async ([entry]) => {
      if (entry.isIntersecting) {
        seen = true;
        return;
      }
      if (!seen) return;
      if (!next) {
        const src = pickPortrait();
        const { props } = getImageProps(portraitProps(src));
        const image = new window.Image();
        image.sizes = props.sizes ?? '';
        image.srcset = props.srcSet ?? '';
        image.src = props.src;
        next = { src, ready: image.decode() };
      }
      const pending = next;
      try {
        await pending.ready;
      } catch {
        // It did not load. Keep the current picture and try again next time.
        if (next === pending) next = undefined;
        return;
      }
      // Measure now: the observer reports a fast scroll back a frame late.
      const bounds = figure.current?.getBoundingClientRect();
      const away = bounds && (bounds.bottom <= 0 || bounds.top >= window.innerHeight);
      if (!away || next !== pending) return;
      next = undefined;
      seen = false;
      flushSync(() => setPortrait(pending.src));
    }, { rootMargin: '80px' });
    observer.observe(figure.current!);
    return () => {
      next = undefined;
      observer.disconnect();
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    type PositionedDetail = { restored: boolean };
    const select = gsap.utils.selector(root);
    const text = select('.sky-fold .reveal');
    const reveals = select('.reveal');
    const edges = select('.sky-corner, .sky-edge');
    const portrait = select('.sky-portrait');
    const bank = select('.sky-cloud-bank');
    let positioned: PositionedDetail | null = null;
    let appeared = false;
    let revealReturn: ((detail: PositionedDetail) => void) | null = null;
    const showAtRest = () => {
      gsap.set(reveals, { autoAlpha: 1, y: 0 });
      gsap.set([...edges, ...portrait, ...bank], { autoAlpha: 1 });
    };
    const onPositioned = (event: Event) => {
      positioned = { restored: (event as CustomEvent<PositionedDetail>).detail?.restored === true };
      revealReturn?.(positioned);
    };
    // The parent anchors/restores after this child layout effect. Wait until
    // that finishes before revealing so an old scroll position cannot decide
    // whether the hero should animate.
    window.addEventListener('altitude:positioned', onPositioned);
    const mm = gsap.matchMedia();
    mm.add(
      {
        reduce: '(prefers-reduced-motion: reduce)',
        ok: '(prefers-reduced-motion: no-preference)',
      },
      (ctx) => {
        if (ctx.conditions?.reduce) {
          appeared = true;
          showAtRest();
          return;
        }

        if (!document.body.classList.contains('preloading')) {
          if (appeared) {
            showAtRest();
            return;
          }

          gsap.set(text, { autoAlpha: 0, y: 10 });
          gsap.set([...edges, ...portrait, ...bank], { autoAlpha: 0 });
          let timeline: gsap.core.Timeline | undefined;
          revealReturn = ({ restored }) => {
            if (appeared) return;
            appeared = true;
            const bounds = root.current?.getBoundingClientRect();
            const visible = bounds && bounds.bottom > 0 && bounds.top < window.innerHeight;
            if (restored || !visible || document.documentElement.hasAttribute('data-home-transition')) {
              showAtRest();
              return;
            }

            // Fade the floating artwork without taking over its CSS transform.
            timeline = gsap.timeline({ defaults: { ease: 'power2.out' } })
              .to(bank, { autoAlpha: 1, duration: 0.6 }, 0)
              .to(portrait, { autoAlpha: 1, duration: 0.6 }, 0.04)
              .to(text, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.04 }, 0.06)
              .to(edges, { autoAlpha: 1, duration: 0.4 }, 0.1);
          };
          if (positioned) revealReturn(positioned);
          return () => {
            revealReturn = null;
            timeline?.kill();
          };
        }

        // Keep the CSS float and drift transforms on the artwork. Fade the
        // atmosphere first, then let the headline take over from the digits.
        gsap.set(text, { autoAlpha: 0, y: 14 });
        gsap.set([...edges, ...portrait, ...bank], { autoAlpha: 0 });

        // Background sprites share one texture. If it's still missing when
        // the loader times out, fade them in at their own resting opacities.
        const hero = root.current!;
        const sprite = new window.Image();
        sprite.src = '/hero/cloud.png';
        if (!sprite.complete) {
          hero.setAttribute('data-waiting-for-clouds', '');
          sprite.onload = () => hero.removeAttribute('data-waiting-for-clouds');
        }

        let played = false;
        let fallback = 0;
        let timeline: gsap.core.Timeline | undefined;
        const play = () => {
          if (played) return;
          played = true;
          appeared = true;
          window.clearTimeout(fallback);
          timeline = gsap.timeline({ defaults: { ease: 'sine.inOut' } })
            .to(bank, { autoAlpha: 1, duration: 0.45 }, 0)
            .to(portrait, { autoAlpha: 1, duration: 0.45 }, 0.06)
            .to(text, { autoAlpha: 1, duration: 0.36, stagger: 0.045 }, 0.18)
            .to(text, { y: 0, duration: 0.44, stagger: 0.045, ease: 'power2.out' }, 0.18)
            .to(edges, { autoAlpha: 1, duration: 0.38 }, 0.26);
        };

        window.addEventListener('preloader:done', play, { once: true });
        fallback = window.setTimeout(play, 7000);
        return () => {
          sprite.onload = null;
          hero.removeAttribute('data-waiting-for-clouds');
          window.removeEventListener('preloader:done', play);
          clearTimeout(fallback);
          timeline?.kill();
        };
      },
      root,
    );
    return () => {
      window.removeEventListener('altitude:positioned', onPositioned);
      mm.revert();
    };
  }, []);

  return (
    <section id="zone-sky" className="zone sky-hero" ref={root} aria-labelledby="sky-title">
      {/* corner metadata */}
      <p className="sky-corner tl reveal">
        <span className="sky-corner-k">Based in</span> Bengaluru, IN
      </p>
      <p className="sky-corner tr reveal">
        Create <span className="sky-corner-arrow" aria-hidden>›</span> Consume
      </p>

      <button
        type="button"
        className="sky-edge up"
        onClick={(event) => goTo('zone-space', event.detail === 0)}
        aria-label="Go up to get to know me"
      >
        <span className="fc-arrow" aria-hidden>↑</span>
        <span className="fc-dest">Get to know me</span>
      </button>

      {/* Background cloud bank — beds the hero inside a real weather system so
          Sameer reads as sitting IN clouds, not on top of a single perched puff.
          Four soft sprites at low z-index: two upper billows in the corners, one
          wide horizon bank running the full width under the figure, and a mid
          drift wisp behind the fold text to soften the sky mid-height. All are
          reveal-timed so nothing pops in ahead of the portrait. */}
      <div className="sky-cloud-bank" aria-hidden>
        <span className="sky-bank sky-bank--tl" />
        <span className="sky-cluster">
          <span className="sky-bank sky-bank--tr" />
          <span className="sky-bank sky-bank--left" />
          <span className="sky-bank sky-bank--right" />
        </span>
        <span className="sky-bank sky-bank--shoulder" />
        <span className="sky-bank sky-bank--base" />
      </div>

      {/* Sameer, sitting on a cloud, reading — staged as ATMOSPHERE, not as a
          right-column asset. The figure floats behind the fold text at the same
          conceptual layer as the CloudField clouds: soft mask into the sky, three
          drifting puffs to blend the base. The type reads over the top; on
          desktop he sits offset to the right so the copy has clean air. */}
      <figure className="sky-portrait" ref={figure} aria-hidden>
        {portrait && <Image
          className="sky-portrait-img"
          onLoad={(event) => event.currentTarget.setAttribute('data-loaded', '')}
          {...portraitProps(portrait)}
          alt=""
          priority
          fetchPriority="high"
        />}
        <span className="sky-puff sky-puff--a" aria-hidden />
        <span className="sky-puff sky-puff--b" aria-hidden />
        <span className="sky-puff sky-puff--c" aria-hidden />
        <span className="sky-puff sky-puff--d" aria-hidden />
        <span className="sky-puff sky-puff--e" aria-hidden />
      </figure>

      {/* the thesis fold — a single text column that reads over the sky scene */}
      <div className="sky-fold">
        <p className="sky-eyebrow reveal">
          <span className="dia" aria-hidden>◆</span> Hello, I&rsquo;m Sameer.
        </p>

        <h1 id="sky-title" className="display sky-statement reveal">
          <span className="sky-line">
            I&rsquo;ll be a <span className="script">1%</span> product designer.
          </span>
          <span className="sky-tail">Soon.</span>
        </h1>

        <p className="sky-role reveal">
          <span className="sky-role-em">Innovation-first</span> product designer.
        </p>

        <div className="sky-cta reveal">
          <a
            className="sky-resume glass glass--thin"
            href="https://drive.google.com/file/d/10p_BLhpwUbNwaStiL4AJAZwFRSFM45CA/view?usp=drive_link"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="sky-resume-label">View résumé</span>
            <span className="sky-resume-icon" aria-hidden>↗</span>
          </a>
        </div>
      </div>

      {/* ↓ the shipped work — a real button, line drawn off the bottom edge */}
      <button
        type="button"
        className="sky-edge down"
        onClick={(event) => goTo('zone-work', event.detail === 0)}
        aria-label="Go down to explore my work"
      >
        <span className="fc-dest">Explore my work</span>
        <span className="fc-arrow" aria-hidden>↓</span>

      </button>
    </section>
  );
}
