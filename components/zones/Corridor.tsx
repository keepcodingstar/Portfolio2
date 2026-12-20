'use client';
import { camera, drawFlight, fly } from './freeFlight';
import dynamic from 'next/dynamic';

// The warp (two WebGL effects) loads after the page is idle, not on first paint.
const loadCrossing = () => import('./Crossing');
const Crossing = dynamic(loadCrossing, { ssr: false });
if (typeof window !== 'undefined') window.addEventListener('load', () => setTimeout(loadCrossing, 4000), { once: true });
import Drifter from './Drifter';
import { useCallback, useEffect, useRef, useState } from 'react';
import { windows } from './archive';

const wrap=(v:number,n:number)=>((v%n)+n)%n;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const slots=Array.from({length:10},(_,i)=>i);

type Point=[number,number];

// Project the full plane into a quadrilateral, including the perspective
// divide, so the window edges always meet the corresponding grid vertices.
function plane([a,b,c,d]: Point[]) {
  const dx=b[0]-c[0], dy=b[1]-c[1], ex=d[0]-c[0], ey=d[1]-c[1];
  const x=a[0]-b[0]+c[0]-d[0], y=a[1]-b[1]+c[1]-d[1];
  const det=dx*ey-ex*dy;
  if(Math.abs(det)<.01)return 'scale(0)';
  const g=(x*ey-ex*y)/det,h=(dx*y-x*dy)/det;
  return 'matrix3d('+[
    (b[0]*(1+g)-a[0])/512,(b[1]*(1+g)-a[1])/512,0,g/512,
    (d[0]*(1+h)-a[0])/512,(d[1]*(1+h)-a[1])/512,0,h/512,
    0,0,1,0,a[0],a[1],0,1
  ].join(',')+')';
}

export function drawGallery(ctx:CanvasRenderingContext2D, frames:HTMLButtonElement[], width:number,height:number,travel:number,look:number,light:boolean, count:number) {
  const short=Math.min(width,height), phone=width<height;
  const focus=phone?width*.78:Math.min(width*.61,height*.99);
  const step=5, near=phone?7.5:6;
  const phase=travel*.73;
  const center=(z:number)=>width*(.5+.028*look-.084*Math.sin(phase+z*.105)*Math.min(1,z/12));
  function point(x:number,y:number,z:number):Point {
    const w=Math.sin(z*.11+phase);
    const tilt=.04*w*Math.min(1,z/16);
    return [center(z)+(x-y*tilt)*focus/z,height*(.475+.063*Math.sin(phase+z*.17))+(y+x*tilt)*focus/z];
  }
  ctx.clearRect(0,0,width,height);
  const tint=ctx.createRadialGradient(width*.49,height*.47,0,width*.49,height*.47,width*.76);
  tint.addColorStop(0,light?'#faf9f5':'#080706');
  tint.addColorStop(.54,light?'#edece7':'#090a0e');
  tint.addColorStop(1,light?'#d2cfca':'#040406');
  ctx.fillStyle=tint;ctx.fillRect(0,0,width,height);
  // Converging filaments pass through several nested layers of the grid.
  // Each bundle bends at a different depth as the viewer moves.
  if(!light){
    ctx.save();
    ctx.globalCompositeOperation='screen';
    for(let i=0;i<90;i++){
      const sign=i%2?1:-1;
      const edge=4.04+wrap(Math.sin(i*138.3)*21,1)*2.7;
      const tangential=3.85*Math.sin(i*13.54+2);
      const axis=i%4<2;
      ctx.lineWidth=i%7===0?1.05:.48;
      ctx.strokeStyle=['#ffdc947d','#8fa2c541','#d8995629','#e5d3ad4f','#d9dded47'][i%5];
      ctx.beginPath();
      for(let line=0;line<3;line++){
        const lane=tangential+line*.026;
        for(let k=0;k<59;k++){
          const z=2+k*.48;
          const at=axis?point(sign*edge,lane,z):point(lane,sign*edge,z);
          if(k===0)ctx.moveTo(...at);else ctx.lineTo(...at);
        }
      }
      ctx.stroke();
    }
    for(let k=0;k<26;k++){
      const z=2+wrap(k-travel*step,26);
      const side=4.1+Math.sin(k*17)*.24;
      ctx.lineWidth=k%3===0?3:1;
      ctx.strokeStyle=k%3===0?'#f0cd8435':'#ba9f8040';
      ctx.beginPath();
      ctx.moveTo(...point(-side,-side,z));ctx.lineTo(...point(side,-side,z));
      ctx.lineTo(...point(side,side,z));ctx.lineTo(...point(-side,side,z));
      ctx.closePath();ctx.stroke();
    }
    ctx.restore();
  }
  // The rails and cross sections share the same depth samples as the windows.
  for(let pass=0;pass<2;pass++){
    ctx.beginPath();
    ctx.lineWidth=pass?1.05:.55;
    ctx.strokeStyle=light?(pass?'#52483c82':'#29221c69'):(pass?'#ffda9c91':'#cfb68855');
    for(const side of [-1,1]){
      for(let j=-4;j<=4;j++){
        if((Math.abs(j)===4)!==Boolean(pass))continue;
        for(const horizontal of [true,false]){
          for(let z=1.5;z<=42;z+=.22){
            const [x,y]=horizontal?point(j,side*4,z):point(4*side,j,z);
            if(z===1.5)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
        }
      }
    }
    for(let k=Math.floor(travel*step)-near+2;k<=travel*step+38;k++){
      if((k%5===0)!==Boolean(pass))continue;
      const z=k+near-travel*step;
      ctx.moveTo(...point(-4,-4,z));
      ctx.lineTo(...point(4,-4,z));ctx.lineTo(...point(4,4,z));
      ctx.lineTo(...point(-4,4,z));ctx.closePath();
    }
    ctx.stroke();
  }
  const vanishing=point(0,0,38);
  const fog=ctx.createRadialGradient(...vanishing,0,...vanishing,short*.39);
  fog.addColorStop(0,light?'#fffdf9':'#060507');
  fog.addColorStop(.26,light?'#efedebdb':'#080709cf');
  fog.addColorStop(1,light?'#eeeae400':'#07080a00');
  ctx.fillStyle=fog;ctx.fillRect(0,0,width,height);
  if(!light){
    const [cx,cy]=point(0,0,26);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(const scale of [1,.05]){
      ctx.translate(cx,cy);
      ctx.scale(1,scale);
      const bloom=ctx.createRadialGradient(0,0,0,0,0,short*.19);
      bloom.addColorStop(0,'#fffdeb');
      bloom.addColorStop(.05,'#ffe0b1ce');
      bloom.addColorStop(.28,'#ef9f5152');
      bloom.addColorStop(1,'#ffa24f00');
      ctx.fillStyle=bloom;
      ctx.fillRect(-short*.2,-short*.2,short*.4,short*.4);
      ctx.scale(1,1/scale);
      ctx.translate(-cx,-cy);
    }
    ctx.restore();
    for(let i=0;i<480;i++){
      const z=1+((i*13.756-travel*step)%26+26)%26;
      const [x,y]=point(3.91*Math.sin(i*1.07),3.9*Math.cos(i*.71),z);
      ctx.fillStyle=i%3?'#ffe6bc70':'#ffffff80';
      ctx.fillRect(x,y,Math.min(1.8,8/z),Math.min(1.8,8/z));
    }
  }
  for(let slot=0;slot<frames.length;slot++){
    const frame=frames[slot];
    frame.hidden=false;
    const row=Math.floor(travel+.5)+Math.floor(slot/2);
    const accent=slot%2===1;
    const right=wrap(row,2)===0;
    const z=near+(row-travel)*step+(accent?4:0);
    const far=z+4;
    const at=(x:number,y:number,d:number)=>point(x,y,d);
    const coords:Point[]=accent
      ? right ? [at(-1,-4,z),at(2,-4,z),at(2,-4,far),at(-1,-4,far)]
              : [at(-2,4,far),at(1,4,far),at(1,4,z),at(-2,4,z)]
      : right ? [at(4,-2,far),at(4,-2,z),at(4,2,z),at(4,2,far)]
              : [at(-4,-2,z),at(-4,-2,far),at(-4,2,far),at(-4,2,z)];
    const index=wrap(row+(accent?3:0),count);
    if(frame.dataset.project!==String(index)){
      frame.dataset.project=String(index);
      const item=windows[index];
      frame.style.setProperty('--glow',item.color);
      frame.querySelector('img')!.src=item.src;
      frame.setAttribute('aria-label',item.title);
    }
    frame.style.zIndex=String(10-Math.floor(slot/2));
    frame.tabIndex=slot<4?0:-1;
    frame.style.opacity=String(clamp((36-z)/17));
    frame.style.transform=plane(coords);
    if(z<19){
      const x=(coords[0][0]+coords[2][0])*.5,y=(coords[0][1]+coords[2][1])*.5;
      const aura=ctx.createRadialGradient(x,y,0,x,y,focus*3.9/z);
      aura.addColorStop(0,windows[index].color+(light?'45':'47'));
      aura.addColorStop(1,windows[index].color+'00');
      ctx.fillStyle=aura;ctx.fillRect(0,0,width,height);
    }
  }
}

export default function Corridor({close,children}:{close:()=>void;children:React.ReactNode}) {
  const [flying,setFlying]=useState(false);
  const pilot=useRef({mode:(on:boolean)=>{void on;},rotate:(angle:number)=>{void angle;},stick:(x:number,z:number)=>{void x;void z;}});
  const [intro,setIntro]=useState(true);
  const finish=useCallback(()=>setIntro(false),[]);
  const [light,setLight]=useState(false);
  const [active,setActive]=useState(0);
  const [hover,preview]=useState<number|null>(null);
  const item=windows[hover??active];
  const leaveTimer=useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function keep(){clearTimeout(leaveTimer.current);}
  function leave(){keep();leaveTimer.current=setTimeout(()=>preview(null),110);}
  useEffect(()=>()=>clearTimeout(leaveTimer.current),[]);
  const dialog=useRef<HTMLDialogElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const [selected,select]=useState<number|null>(null);
  const navigate=useRef((step:number)=>{void step;});
  const dragged=useRef(false);
  const [archive,toggle]=useState(false);
  const current=selected===null ? null : windows[selected];
  const back=()=>intro ? finish() : archive ? toggle(false) : current ? select(null) : close();
  function home() {
    close();
    requestAnimationFrame(()=>document.getElementById('zone-sky')?.scrollIntoView({behavior:'instant'}));
  }
  useEffect(()=>{
    const modal=dialog.current!, surface=stage.current!, wire=canvas.current!;
    const ctx=wire.getContext('2d')!;
    const frames=Array.from(surface.querySelectorAll('button'));
    const prev=document.body.style.overflow;
    document.body.style.overflow='hidden';
    modal.showModal();
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let width=0,height=0,travel=0,target=0,raf=0,stamp=0,look=0,aim=0;
    let touch:{x:number;y:number;start:number;id:number}|undefined;
    let idle: ReturnType<typeof setTimeout>;
    const keys=new Set<string>();
    let free=false,view=camera(),strafe=0,throttle=0;
    function stop(){keys.clear();strafe=throttle=0;touch=undefined;}
    pilot.current={
      mode(on){
        stop();preview(null);free=on;setFlying(on);clearTimeout(idle);
        target=travel=Math.round(travel);
        view=camera(travel*5);schedule();
      },
      rotate(angle){view.rotation=angle*Math.PI/180;schedule();},
      stick(x,z){strafe=x;throttle=z;schedule();}
    };
    function keydown(e:KeyboardEvent){
      if(modal.dataset.focused==='true'||e.metaKey||e.ctrlKey||e.altKey)return;
      if(!free && /^Key[WASDEQ]$/.test(e.code))pilot.current.mode(true);
      if(!free || (e.target instanceof HTMLInputElement&&e.code.startsWith('Arrow')))return;
      if(!/^(Key[WASDEQ]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code))return;
      e.preventDefault();keys.add(e.code);schedule();
    }
    const keyup=(e:KeyboardEvent)=>keys.delete(e.code);
    const held=(code:string)=>Number(keys.has(code));
    window.addEventListener('keydown',keydown);
    window.addEventListener('keyup',keyup);
    window.addEventListener('blur',stop);
    function project(){
      if(free){
        setActive(drawFlight(ctx,frames,width,height,view,modal.dataset.light==='true',plane));
        modal.style.setProperty('--drift-x','4vw');
        return;
      }
      drawGallery(ctx,frames,width,height,travel,look,modal.dataset.light==='true',windows.length);
      setActive(wrap(Math.round(travel),windows.length));
      modal.style.setProperty('--drift-x',Math.sin(travel*.73)*10+look*2+'vw');
    }
    const palette=new MutationObserver(()=>{if(modal.dataset.focused==='true')stop();schedule();});
    palette.observe(modal,{attributes:true,attributeFilter:['data-light','data-focused']});
    function tick(now:number){
      raf=0;
      if(free){
        const dt=Math.min(.05,(now-stamp)/1000);stamp=now;
        if(modal.dataset.focused!=='true' && (keys.size||strafe||throttle)){
          view.yaw+=(held('ArrowRight')-held('ArrowLeft'))*dt*1.7;
          view.pitch+=(held('ArrowDown')-held('ArrowUp'))*dt*1.7;
          const x=held('KeyD')-held('KeyA')+strafe,y=held('KeyQ')-held('KeyE'),z=held('KeyW')-held('KeyS')+throttle;
          const speed=dt*(held('ShiftLeft')||held('ShiftRight')?12:5)/Math.max(1,Math.hypot(x,y,z));
          fly(view,x*speed,y*speed,z*speed);
          schedule();
        }
        project();return;
      }
      const blend=reduced.matches?1:1-Math.exp(-Math.min(45,now-stamp)/112);
      stamp=now;
      travel+=(target-travel)*blend;
      look+=(aim-look)*blend;
      if(Math.abs(target-travel)+Math.abs(aim-look)>.0005) schedule();
      else {travel=target;look=aim;}
      project();
    }
    function schedule(){if(!raf)raf=requestAnimationFrame(tick);}
    function resize(){
      width=modal.clientWidth;height=modal.clientHeight;
      const ratio=Math.min(devicePixelRatio,2);
      wire.width=width*ratio;wire.height=height*ratio;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      project();
    }
    const observer=new ResizeObserver(resize);
    observer.observe(modal);
    resize();
    navigate.current=(dir)=>{ preview(null);clearTimeout(idle);target=Math.round(target)+dir;schedule(); };
    const wheel=(e:WheelEvent)=>{
      if(e.ctrlKey || modal.dataset.focused==='true')return;
      e.preventDefault();
      const dy=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      preview(null);
      if(free){fly(view,0,0,Math.sign(dy)*Math.min(2,Math.abs(dy)*(e.deltaMode?20:1)/68));schedule();return;}
      target+=Math.sign(dy)*Math.min(.65,Math.abs(dy)*(e.deltaMode?20:1)/340);
      schedule();
      clearTimeout(idle);
      idle=setTimeout(()=>{target=Math.round(target);schedule();},150);
    };
    const down=(e:PointerEvent)=>{
      if(!e.isPrimary && !free)return;
      clearTimeout(idle);
      dragged.current=false;
      touch={x:e.clientX,y:e.clientY,start:target,id:e.pointerId};
    };
    const move=(e:PointerEvent)=>{
      if(touch && e.pointerId===touch.id){
        const x=touch.x-e.clientX,y=touch.y-e.clientY;
        if(Math.hypot(x,y)<6 && !dragged.current)return;
        preview(null);
        dragged.current=true;
        surface.setPointerCapture(e.pointerId);
        if(free){
          view.yaw-=x*3.5/width;view.pitch-=y*2.6/height;
          touch.x=e.clientX;touch.y=e.clientY;schedule();return;
        }
        target=touch.start+(Math.abs(x)>Math.abs(y)?x:y)/Math.min(350,width*.51);
        schedule();
      }else if(!free && !reduced.matches && e.pointerType==='mouse'){
        aim=1-2*e.clientX/width;schedule();
      }
    };
    const up=()=>{touch=undefined;target=Math.round(target);schedule();};
    modal.addEventListener('wheel',wheel,{passive:false});
    surface.addEventListener('pointerdown',down);
    surface.addEventListener('pointermove',move);
    surface.addEventListener('pointerup',up);
    surface.addEventListener('pointercancel',up);
    return ()=>{
      window.removeEventListener('keydown',keydown);
      window.removeEventListener('keyup',keyup);
      window.removeEventListener('blur',stop);
      clearTimeout(idle);cancelAnimationFrame(raf);observer.disconnect();palette.disconnect();
      modal.removeEventListener('wheel',wheel);
      surface.removeEventListener('pointerdown',down);
      surface.removeEventListener('pointermove',move);
      surface.removeEventListener('pointerup',up);
      surface.removeEventListener('pointercancel',up);
      modal.close();
      document.body.style.overflow=prev;
    };
  },[]);
  return <dialog ref={dialog} className="corridor" aria-label="Design engineering corridor"
    data-flight={flying} data-light={String(light)} data-focused={intro || !!current || archive} onCancel={e=>{e.preventDefault();back();}}
    onKeyDown={e=>{
      const dir=['ArrowDown','ArrowRight'].includes(e.key)?1:['ArrowUp','ArrowLeft'].includes(e.key)?-1:0;
      if((!flying || current) && !intro && !archive && dir && !(e.target instanceof HTMLVideoElement)){
        e.preventDefault();
        if(selected===null) navigate.current(dir);
        else select(wrap(selected+dir,windows.length));
      }
    }}>
    <canvas ref={canvas} aria-hidden />
    <div className="hall" ref={stage} inert={intro || !!current || archive}>
      {slots.map(n=><button key={n}
        onPointerEnter={e=>{keep();if(!flying && e.pointerType==='mouse' && !e.buttons)preview(Number(e.currentTarget.dataset.project));}}
        onFocus={e=>{if(!flying && e.currentTarget.matches(':focus-visible'))preview(Number(e.currentTarget.dataset.project));}}
        onBlur={()=>preview(null)} onPointerLeave={leave}
        onClick={e=>{
          if(!e.detail || !dragged.current){preview(null);select(Number(e.currentTarget.dataset.project));}
        }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img draggable={false} alt=""/>
      </button>)}
    </div>
    {intro ? <Crossing done={finish}/> : <>
      {!archive && !current && <>
        <Drifter/>
        <header><strong>Sameer Kapil</strong><button onClick={()=>setLight(!light)} aria-label="Toggle gallery lighting">{light?'☾':'☼'}</button>
          <button onClick={()=>toggle(true)}>All projects ↗</button></header>
        <div className="hall-title">
          <small>{String((hover??active)+1).padStart(2,'0')} / {String(windows.length).padStart(2,'0')}</small>
          <h2>{item.title}</h2><small><i style={{background:item.color}}/>{item.kind}</small>
        </div>
        {hover!==null && <div className="hall-preview" key={item.src} onPointerEnter={keep} onPointerLeave={leave}
          onClick={()=>{select(hover);preview(null);}}>
          {item.film ? <video autoPlay loop muted playsInline src={item.film} poster={item.src} aria-label={item.title+' preview'}/> :
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={item.src} alt={item.title}/>}
        </div>}
        <button className="flight-mode" onClick={()=>pilot.current.mode(!flying)}>
          {flying?'↶ Back to tour':'Free flight ↗'}
        </button>
        {flying ? <div className="flight-controls">
          <span>Drag to look · WASD to fly · Q/E down/up · Shift to boost</span>
          <label>4D rotation <input type="range" min="-90" max="90" defaultValue={0} onChange={e=>pilot.current.rotate(e.target.valueAsNumber)}/></label>
          <div className="flight-pad" role="group" aria-label="Hold to fly">
            {(['↑','←','→','↓'] as const).map((arrow,i)=><button key={arrow} aria-label={['Forward','Left','Right','Backward'][i]}
              onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pilot.current.stick([0,-1,1,0][i],[1,0,0,-1][i]);}}
              onLostPointerCapture={()=>pilot.current.stick(0,0)}
              onPointerUp={()=>pilot.current.stick(0,0)}>{arrow}</button>)}
          </div>
        </div> : <footer>
          <button onClick={()=>navigate.current(-1)} aria-label="Previous windows">←</button>
          Scroll to walk · Select a window
          <button onClick={()=>navigate.current(1)} aria-label="Next windows">→</button>
        </footer>}
      </>}
      {archive && children}
      <button className="viewer-close" onClick={back} aria-label={current||archive?'Back to corridor':'Exit corridor'}>×</button>
    </>}
    {current && <div className="window-focus" key={current.src} onClick={e=>{if(e.target===e.currentTarget)back();}}>
      {current.film ? <video controls playsInline autoPlay loop muted poster={current.src} src={current.film} aria-label={current.title}/> :
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={current.src} alt={current.title}/>}
      <h2>{current.title}</h2>
      {current.href==='#zone-sky' ? <button onClick={home}>{current.action} ↗</button> :
      current.href && <a href={current.href} target="_blank" rel="noopener noreferrer">{current.action} ↗</a>}
    </div>}
  </dialog>;
}
