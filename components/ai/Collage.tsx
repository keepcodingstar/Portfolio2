'use client';

import { useEffect, useRef, useState } from 'react';
import HomeLink from '@/components/HomeTransition';
import { windows } from '@/components/zones/archive';
import s from '@/app/ai-engineer/collage.module.css';

const projects = [
  { title:'Orion Studio', kind:'AI tools', src:'/work/orion/studio-poster.webp', film:'/work/orion/studio-walkthrough.mp4', href:'/ai-engineer/orion', action:'Read case study' },
  { ...windows[0], kind:'Games' },
  { ...windows[2], kind:'Design' },
  { title:'Flip 7', kind:'Games', src:'/work/flip-7/poster.webp', film:'/work/flip-7/walkthrough.mp4', href:'/ai-engineer/flip-7', action:'Read case study' },
  { ...windows[1], kind:'Design', href:'/#zone-sky' },
  { title:'Orion Canvas', kind:'AI tools', src:'/work/orion/node-poster.webp', film:'/work/orion/node-walkthrough.mp4', href:'/ai-engineer/orion', action:'Read case study' },
];
// Positions are percentages of the board. Panning wraps each frame independently.
const narrow = [[24,11],[74,22],[23,30.5],[76,69.5],[25,78],[75,89]];
const wide = [[17,20],[48,15],[82,22],[19,78],[52,84],[83,76]];
const wrap = (n:number) => ((n+18)%136+136)%136-18;

export default function Collage() {
  const [slots,setSlots]=useState(wide);
  useEffect(()=>{
    const query=matchMedia('(max-aspect-ratio:1/1)');
    const sync=()=>setSlots(query.matches?narrow:wide);
    sync();
    query.addEventListener('change',sync);
    return ()=>query.removeEventListener('change',sync);
  },[]);
  const [filter,setFilter]=useState('All');
  const [current,setCurrent]=useState<number|null>(null);
  const [motion,setMotion]=useState(false);
  const [hover,setHover]=useState<number|null>(null);
  const [offset,setOffset]=useState([0,0]);
  const drag=useRef<{x:number;y:number;start:number[];id:number}|null>(null);
  const moved=useRef(false);
  const viewer=useRef<HTMLDialogElement>(null);
  const board=useRef<HTMLDivElement>(null);
  const items=projects.filter(p=>filter==='All'||p.kind===filter);
  const item=current===null ? null : items[current];

  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setMotion(!media.matches);
    sync();
    media.addEventListener('change',sync);
    return ()=>media.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{
    if(current!==null && !viewer.current?.open) viewer.current?.showModal();
  },[current]);
  useEffect(()=>{
    const videos=board.current!.querySelectorAll('video');
    const update=()=>videos.forEach((v,i)=>{
      const play=motion && current===null && !document.hidden &&
        (hover===null ? i===1 || (items.length>2 && i===4) : i===hover);
      if(play) void v.play().catch(()=>{});
      else v.pause();
    });
    update();
    document.addEventListener('visibilitychange',update);
    return ()=>document.removeEventListener('visibilitychange',update);
  },[hover,current,motion,filter,items.length]);

  function step(dir:number) {
    setCurrent(i=>i===null ? null : (i+dir+items.length)%items.length);
  }
  return <>
    <section className={s.stage} aria-label="Video portfolio">
      <header className={s.bar}>
        <HomeLink href="/#zone-sky">← Design portfolio</HomeLink>
        <a href="#projects">Case studies ↓</a>
        <a href="mailto:sameerkapildesigns@gmail.com">Let’s talk ↗</a>
      </header>
      <div className={s.board} ref={board} role="group" aria-label="Drag to explore videos or use arrow keys" tabIndex={0}
        onKeyDown={e=>{
          if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
          e.preventDefault();
          setOffset(([x,y])=>[x+Number(e.key==='ArrowRight')*10-Number(e.key==='ArrowLeft')*10,
            y+Number(e.key==='ArrowDown')*10-Number(e.key==='ArrowUp')*10]);
        }}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          moved.current=false;
          drag.current={x:e.clientX,y:e.clientY,start:offset,id:e.pointerId};
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(!d||d.id!==e.pointerId)return;
          const dx=e.clientX-d.x,dy=e.clientY-d.y;
          if(!moved.current && Math.hypot(dx,dy)<6)return;
          moved.current=true;
          e.currentTarget.setPointerCapture(e.pointerId);
          setOffset([d.start[0]+dx*100/e.currentTarget.clientWidth,d.start[1]+dy*100/e.currentTarget.clientHeight]);
        }}
        onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}
        onPointerLeave={()=>{if(!moved.current)drag.current=null}}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {items.map((p,i)=>{
            const [x,y]=slots[items.length===2?i*3+1:i];
            return <line key={p.title} x1="50" y1="50" x2={wrap(x+offset[0])} y2={wrap(y+offset[1])} />;
          })}
        </svg>
        {items.map((p,i)=>{
          const slot=items.length===2?i*3+1:i;
          const [x,y]=slots[slot];
          return <button key={p.title} data-slot={slot} className={s.frame}
            style={{left:wrap(x+offset[0])+'%',top:wrap(y+offset[1])+'%'}}
            onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}
            onFocus={()=>setHover(i)} onBlur={()=>setHover(null)}
            onClick={e=>{if(!e.detail||!moved.current)setCurrent(i)}}>
            <video muted playsInline loop poster={p.src} src={p.film} preload="none" aria-hidden/>
            <span><b aria-hidden>▶</b> {p.title}</span>
          </button>
        })}
      </div>
      <div className={s.identity}>
        <p>Sameer Kapil</p>
        <h1>AI Engineer</h1>
        <p>I build image tools, games and interactive worlds.</p>
      </div>
      <div className={s.tools}>
        {offset.some(Boolean) ? <button onClick={()=>setOffset([0,0])}>Recenter</button> : <span>↔ Drag to explore</span>}
        <nav aria-label="Filter videos">{['All','AI tools','Games','Design'].map(f=>
          <button key={f} aria-pressed={filter===f} onClick={()=>{setOffset([0,0]);setHover(null);setFilter(f)}}>{f}</button>)}</nav>
        <button onClick={()=>setMotion(!motion)}>{motion?'Pause':'Play'} motion</button>
      </div>
    </section>
    <dialog className={s.viewer} ref={viewer} aria-label={item?.title}
      onClose={()=>{setCurrent(null);setHover(null)}}
      onKeyDown={e=>{if(e.target instanceof HTMLVideoElement)return;
        if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)}}>
      {item && <>
        <div><h2>{item.title}</h2><button onClick={()=>viewer.current?.close()}>Close ×</button></div>
        <video key={item.title} src={item.film} poster={item.src} autoPlay controls playsInline aria-label={item.title}/>
        <div><button onClick={()=>step(-1)}>← Previous</button>
          {item.href && <a href={item.href}>{item.action} ↗</a>}
          <button onClick={()=>step(1)}>Next →</button></div>
      </>}
    </dialog>
  </>;
}
