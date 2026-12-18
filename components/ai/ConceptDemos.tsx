'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import styles from '@/app/ai-engineer/engineering.module.css';

// An educational visual only: no provider requests or confidential scheduling rules.
export function ConcurrentGeneration() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function run() {
    if (timer.current) clearTimeout(timer.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPhase('done'); return; }
    setPhase('running');
    timer.current = setTimeout(() => setPhase('done'), 2200);
  }
  return <figure data-phase={phase} className={`${styles.concurrent} ${phase === 'running' ? styles.concurrentRunning : ''}`}>
    <div className={styles.demoHeader}><span>Concurrent requests</span><button type="button" onClick={run} disabled={phase === 'running'}>{phase === 'running' ? 'Running illustration…' : phase === 'done' ? 'Replay illustration ↻' : 'Run illustration →'}</button></div>
    <div className={styles.lanes}>{['A', 'B', 'C'].map((letter, index) => <div className={styles.lane} key={letter} style={{ '--lane-delay': `${index * 160}ms` } as CSSProperties}>
      <span>Request {letter}</span><div className={styles.requestTrack}><span className={styles.requestPacket} /></div><span className={phase === 'done' ? styles.resultDone : styles.result}>{phase === 'done' ? 'Image ready' : phase === 'running' ? 'Generating' : 'Image output'}</span>
    </div>)}</div>
    <figcaption><span aria-live="polite">{phase === 'done' ? 'Independent requests can complete without waiting for each other.' : 'Several requests can be in progress at the same time.'}</span><span>Concept illustration. No live generation or measured timings.</span></figcaption>
  </figure>;
}

const states = {
  draw: { label: 'Draw a new number', title: 'The hand grows.', detail: 'A new number joins the hand. The player can keep playing.', cards: ['3', '7', '12'], state: 'Continue' },
  stop: { label: 'Choose to stop', title: 'The points are kept.', detail: 'The player stops drawing and keeps the round’s points.', cards: ['3', '7'], state: 'Stopped' },
  duplicate: { label: 'Draw a duplicate', title: 'A repeated number changes the round.', detail: 'Without a Second Chance card, a duplicate means a bust and zero points for the round.', cards: ['3', '7', '7'], state: 'Busted' },
} as const;

export function GameStates() {
  const [selected, setSelected] = useState<keyof typeof states>('draw');
  const state = states[selected];
  return <figure className={styles.gameDemo}>
    <div className={styles.stateControls} role="group" aria-label="Explore example game states">{(Object.keys(states) as (keyof typeof states)[]).map(key => <button type="button" key={key} aria-pressed={selected === key} onClick={() => setSelected(key)}>{states[key].label}</button>)}</div>
    <div className={styles.stateStage}>
      <div className={styles.hand} key={selected}>{state.cards.map((card, i) => <Image key={`${card}-${i}`} src={`/work/flip-7/${card}.webp`} alt={`Number ${card}`} width={150} height={216} sizes="(max-width: 600px) 90px, 130px" style={{ '--card-angle': `${(i - 1) * 8}deg` } as CSSProperties} />)}</div>
      <div className={styles.stateExplanation} aria-live="polite"><span>{state.state}</span><strong>{state.title}</strong><p>{state.detail}</p></div>
    </div>
    <figcaption>Interactive rule illustration using the game’s card artwork. The walkthrough shows the full game.</figcaption>
  </figure>;
}
