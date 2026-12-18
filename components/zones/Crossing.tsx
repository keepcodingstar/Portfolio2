'use client';

import LaserFlow from '../LaserFlow';
import { useEffect, useRef, useState } from 'react';
import { playCrossing } from '../blackHoleWarp';

export default function Crossing({done}:{done:()=>void}) {
  const [beam,setBeam]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stop=reduced ? undefined : playCrossing(canvas.current!);
    const warmup=reduced?undefined:window.setTimeout(()=>setBeam(true),2050);
    const timer=window.setTimeout(done,reduced?5200:7800);
    return ()=>{clearTimeout(timer);clearTimeout(warmup);stop?.();};
  },[done]);
  return <button className="crossing" onClick={done} aria-label="Skip introduction and enter the corridor">
    <canvas ref={canvas} aria-hidden />
    {beam && <LaserFlow className="crossing-light" horizontalBeamOffset={0} verticalBeamOffset={0}
      dpr={.63} color="#ffcb84" flowSpeed={.5} fogIntensity={.6} wispIntensity={6}/>}
    <span>When I said I wanted to be a 1% product designer,<br/><strong>I lied.</strong></span>
    <span>I’ll be a 1% design engineer.</span>
    <small>Skip ↗</small>
  </button>;
}
