'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './Sketchbook.module.css';

// Keep the camera originals intact. A few were photographed sideways.
// The last value trims the desk and edges out of each photo (top right
// bottom left), so only the paper lands on the page. Upright photos crop
// their own pixels; sideways ones clip their rotated box (% of that box).
const sketches = [
  ['glasses', 'A few lines and a pair of glasses', 0, '0 4% 4% 3%'],
  ['expressions', 'Trying different expressions', 0, '0 3% 0 0'],
  ['pockets', 'Hands in pockets', 90, '0'],
  ['headband', 'The headband', 0, '0 10% 0 14%'],
  ['sunflowers', 'Sunflowers in my notebook', 0, '0 0 23% 0'],
  ['eyes', 'Getting the eyes right', -90, '0 30% 0 0'],
  ['flame', 'A study in profile', 0, '3% 0 3% 6%'],
  ['team', 'Four teammates', -90, '0 24% 0 0'],
  ['motion', 'Working out a pose', 90, '0'],
  ['hood', 'The sweep of a blade', 0, '6% 8% 3% 5%'],
  ['lightning', 'Lightning in pencil', 0, '7% 0 0 0'],
] as const;

export function BookCover() {
  return <span className={styles.cover} aria-hidden="true">
    <span className={styles.label}>Sketchbook</span>
    <span className={styles.signature}>Sameer Kapil</span>
  </span>;
}

export default function Sketchbook({ close }: { close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const drag = useRef<{ x: number; y: number } | null>(null);
  function move(direction: number) {
    setPage(current => Math.max(0, Math.min(sketches.length - 1, current + direction)));
  }

  useEffect(() => {
    const dialog = modal.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);

  return <dialog ref={modal} className={styles.reader} aria-label="Sameer’s sketchbook"
    onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}
    onKeyDown={e => {
      if (['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        move(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1);
      }
    }}>
    <button className={styles.close} aria-label="Close sketchbook" onClick={close}>×</button>
    <div className={styles.book}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerCancel={() => { drag.current = null; }}
      onPointerUp={e => {
        if (!drag.current || !e.isPrimary) return;
        const dx = e.clientX - drag.current.x;
        const dy = e.clientY - drag.current.y;
        drag.current = null;
        const swipe = Math.abs(dx) > Math.abs(dy) ? dx : dy;
        const rect = e.currentTarget.getBoundingClientRect();
        if (Math.abs(swipe) > 24) move(swipe < 0 ? 1 : -1);
        else move(e.clientX < rect.left + rect.width * .5 ? -1 : 1);
      }}>
      {sketches.map(([name, caption, rotation, trim], i) => (
        <figure key={name} className={styles.sheet} data-turned={i < page}
          aria-hidden={page !== i} style={{zIndex: sketches.length - i}}>
          <div className={styles.photo}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img draggable={false} alt={caption} src={'/journey/sketchbook/'+name+'.jpg'}
              data-sideways={!!rotation}
              style={{rotate: rotation+'deg', [rotation ? 'clipPath' : 'objectViewBox']: 'inset('+trim+')'} as React.CSSProperties} />
          </div>
        </figure>
      ))}
      <div className={styles.coverOpen} aria-hidden="true"><BookCover /></div>
    </div>
    <div className={styles.navigation}>
      <button onClick={() => move(-1)} disabled={page === 0} aria-label="Previous page">←</button>
      <span aria-live="polite">{page+1} / {sketches.length}</span>
      <button onClick={() => move(1)} disabled={page === sketches.length-1} aria-label="Next page">→</button>
    </div>
  </dialog>;
}
