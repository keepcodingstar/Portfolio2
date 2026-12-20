'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { projects, type Exhibit } from './archive';

const mod = (i: number, n: number) => ((i % n) + n) % n;
export type OpenExhibit = (items: Exhibit[], index: number) => void;

export function Viewer({ items, start, onClose }: { items: Exhibit[]; start: number; onClose: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);
  const move = (by: number) => setIndex(i => mod(i + by, items.length));
  const item = items[index];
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
  return (
    <dialog ref={modal} className="print-viewer" aria-label="Image viewer" onCancel={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={e => {
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}>
      <button className="viewer-close" onClick={onClose} aria-label="Close">×</button>
      <figure key={item.src} aria-live="polite">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.src} alt={item.title} />
        <figcaption>{item.title}
          {item.story && <p>{item.story}</p>}
          {item.href && <a href={item.href} target="_blank" rel="noopener noreferrer">Open project ↗</a>}
        </figcaption>
      </figure>
      <div><button aria-label="Previous image" onClick={()=>move(-1)}>←</button>
        {index+1} / {items.length}
        <button aria-label="Next image" onClick={()=>move(1)}>→</button></div>
    </dialog>
  );
}

type Grid = { x: number; y: number; w: number; h: number; cols: number; rows: number };
function Canvas({ open }: { open: OpenExhibit }) {
  const surface = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<Grid>();
  const dragged = useRef(false);
  useEffect(() => {
    const area = surface.current!, layer = plane.current!;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let dx=0, dy=0, vx=0, vy=0, time=0, frame=0;
    let grid: Grid;
    let pointer: { id: number; x: number; y: number; time: number } | null = null;
    function render(resize=false) {
      layer.style.transform = 'translate3d('+dx+'px,'+dy+'px,0)';
      const x = Math.round(-dx/grid.w), y = Math.round(-dy/grid.h);
      if (resize || x!==grid.x || y!==grid.y) {
        grid = {...grid,x,y};
        setGrid(grid);
      }
    }
    function measure() {
      const width=area.clientWidth, height=area.clientHeight;
      const w=Math.max(176,Math.min(440,width*.24)), h=Math.max(w*.82, height*.225);
      if (grid) { dx*=w/grid.w; dy*=h/grid.h; }
      grid={w,h,x:0,y:0,cols:Math.ceil(width/(2*w)) + 1,rows:Math.ceil(height/(2*h)) + 1};
      render(true);
    }
    function coast(now: number) {
      const dt=Math.min(40,now-time);
      time=now;
      vx*=Math.exp(-dt/170); vy*=Math.exp(-dt/170);
      dx+=vx*dt; dy+=vy*dt; render();
      if (Math.hypot(vx,vy)>.02) frame=requestAnimationFrame(coast);
    }
    function start(e: PointerEvent) {
      if (!e.isPrimary || e.button!==0) return;
      cancelAnimationFrame(frame);
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
      dragged.current=false;
    }
    function drag(e: PointerEvent) {
      if (!pointer || pointer.id!==e.pointerId) return;
      const x=e.clientX-pointer.x, y=e.pointerType==='touch'?0:e.clientY-pointer.y;
      if (!dragged.current && Math.hypot(x,y)<5) return;
      dragged.current=true;
      area.setPointerCapture(pointer.id);
      const dt=Math.max(8,e.timeStamp-pointer.time);
      vx=x/dt; vy=y/dt; dx+=x; dy+=y;
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
      render();
    }
    function end(e: PointerEvent) {
      if (!pointer || pointer.id!==e.pointerId) return;
      if (dragged.current && !reduce.matches && e.type==='pointerup' && e.timeStamp-pointer.time<80) {
        time=performance.now();
        frame=requestAnimationFrame(coast);
      }
      pointer=null;
    }
    function key(e: KeyboardEvent) {
      if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home'].includes(e.key)) return;
      e.preventDefault();
      cancelAnimationFrame(frame);
      if (e.key==='Home') dx=dy=0;
      if (e.key==='ArrowLeft') dx+=grid.w;
      if (e.key==='ArrowRight') dx-=grid.w;
      if (e.key==='ArrowDown') dy-=grid.h;
      if (e.key==='ArrowUp') dy+=grid.h;
      render();
      area.focus({preventScroll:true});
    }
    const resize=new ResizeObserver(measure);
    resize.observe(area);
    measure();
    area.addEventListener('pointerdown',start);
    area.addEventListener('pointermove',drag);
    area.addEventListener('pointerup',end);
    area.addEventListener('pointercancel',end);
    area.addEventListener('keydown',key);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      area.removeEventListener('pointerdown',start);
      area.removeEventListener('pointermove',drag);
      area.removeEventListener('pointerup',end);
      area.removeEventListener('pointercancel',end);
      area.removeEventListener('keydown',key);
    };
  }, []);
  // Only the cells around the camera exist, even after a long drag.
  const tiles: ReactNode[]=[];
  if (grid) {
    const {w,h,x,y,cols,rows}=grid;
    for(let j=y-rows;j<=y+rows;j++) for(let i=x-cols;i<=x+cols;i++) {
      if(!i && !j) continue;
      const index=mod(i+5*j,projects.length);
      const item=projects[index];
      const seed=i*23+j*37;
      tiles.push(
        <button className="archive-piece" key={i+','+j}
          tabIndex={Math.abs(i-x)<=cols-2 && Math.abs(j-y)<=rows-2 ? 0 : -1}
          style={{left:(i+.075*Math.sin(seed))*w,top:(j+.1*Math.cos(seed))*h,
            width:w*(.72+.09*Math.cos(seed)), height:h*.74,rotate:Math.sin(seed)*5+'deg'}}
          onClick={e=>{ if (!e.detail || !dragged.current) open(projects,index); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img draggable={false} loading="lazy" src={item.src} alt={item.title}/>
        </button>
      );
    }
  }
  return <div className="archive-surface" ref={surface} tabIndex={0} role="group" aria-label="Drag or use arrow keys to explore. Home returns to the centre.">
    <div className="archive-plane" ref={plane}>
      <div className="archive-title"><h2>Still building.</h2><p>Drag to explore</p></div>
      {tiles}
    </div>
  </div>;
}

export default function InfiniteArchive({open,children}:{open:OpenExhibit;children:ReactNode}) {
  const [posts,setPosts]=useState(false);
  return <section id="project-archive" aria-label="Project archive">
    <div className="archive-menu">
      <button aria-pressed={!posts} onClick={()=>setPosts(false)}>Projects <sup>{projects.length}</sup></button>
      <button aria-pressed={posts} onClick={()=>setPosts(true)}>LinkedIn</button>
    </div>
    {posts ? <div className="archive-posts" data-lenis-prevent>{children}</div> : <Canvas open={open}/>}
  </section>;
}
