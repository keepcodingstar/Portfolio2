'use client';
import { useEffect, useRef } from 'react';

// Rotate a 4-cube in XW and YZ, then project through 3-space into screen space.
function tesseract(ctx:CanvasRenderingContext2D,t:number) {
  ctx.clearRect(0,0,400,400);
  const points=Array.from({length:16},(_,i)=>{
    const x=i&1?1:-1,y=i&2?1:-1,z=i&4?1:-1,w=i&8?1:-1;
    const a=x*Math.cos(t)-w*Math.sin(t),b=x*Math.sin(t)+w*Math.cos(t);
    const c=y*Math.cos(t*.64)-z*Math.sin(t*.64),d=y*Math.sin(t*.64)+z*Math.cos(t*.64);
    const s=184/(3.7-b-d*.36);
    return [200+(a+d*.41)*s,200+(c-d*.22)*s];
  });
  ctx.strokeStyle='#e4b06899';ctx.lineWidth=1.5;
  ctx.beginPath();
  points.forEach(([x,y],i)=>{
    for(const axis of [1,2,4,8])if(!(i&axis)){
      const next=points[i|axis];ctx.moveTo(x,y);ctx.lineTo(next[0],next[1]);
    }
  });
  ctx.stroke();
}
export default function Drifter() {
  const host=useRef<HTMLDivElement>(null);
  const wire=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=wire.current!.getContext('2d')!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const controller=new AbortController();
    let frame=0,last=-100;
    const mount=host.current!;
    let render: ((angle:number)=>void)|undefined;
    function tick(now:number) {
      if(!reduced)frame=requestAnimationFrame(tick);
      if(now-last<40)return;
      last=now;
      const t=reduced?.7:now*.00023;
      tesseract(ctx,t);
      render?.(t);
    }
    tick(0);
    import('./shuttle').then(({mountShuttle})=>mountShuttle(mount,controller.signal)).then(fly=>{
      if(!fly)return;
      render=drift=>fly({progress:1,turn:0,release:1,separation:1,bank:0,still:true,capture:0,launch:1,drift});
      render(.7);
    }).catch(()=>{});
    return ()=>{cancelAnimationFrame(frame);controller.abort();};
  },[]);
  return <div className="drifter" aria-hidden><canvas ref={wire} width={400} height={400}/><div ref={host}/></div>;
}
