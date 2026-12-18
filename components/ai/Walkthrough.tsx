'use client';

import { useEffect, useId, useRef, useState } from 'react';
import styles from '@/app/ai-engineer/engineering.module.css';

export default function Walkthrough({ src, poster, title, caption, loop = false, autoPlay = false }: { src: string; poster: string; title: string; caption: string; loop?: boolean; autoPlay?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const id = useId();
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [autoStart, setAutoStart] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    function syncPlayback() {
      if (!video) return;
      if (!visible || document.hidden || (autoPlay && reducedMotion.matches)) {
        setAutoStart(false);
        video.pause();
      } else if (autoPlay) {
        setAutoStart(true);
        void video.play().catch(() => { setAutoStart(false); });
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    }, { threshold: 0.05 });
    observer.observe(video);
    reducedMotion.addEventListener('change', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', syncPlayback);
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [autoPlay]);

  async function play() {
    const video = ref.current;
    if (!video) return;
    setFailed(false);
    setStarted(true);
    try { await video.play(); } catch { setStarted(false); setFailed(true); }
  }

  return <figure className={styles.walkthrough}>
    <div className={styles.videoFrame}>
      <video ref={ref} src={src} poster={poster} controls={autoPlay || started} loop={loop} muted={autoPlay} autoPlay={autoStart} preload={autoPlay ? 'metadata' : 'none'} playsInline aria-label={title} aria-describedby={id} onError={() => setFailed(true)} onEnded={() => setStarted(false)} onPlay={() => setStarted(true)} />
      {!autoPlay && !started && <button className={styles.play} type="button" onClick={play} aria-label={`Play ${title}`}><span aria-hidden>▶</span> Watch walkthrough</button>}
    </div>
    <figcaption id={id}>{failed ? <span>The video couldn’t play. <a href={src}>Open the walkthrough ↗</a></span> : caption}<span>Motion walkthrough by Sameer</span></figcaption>
  </figure>;
}
