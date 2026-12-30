import { infall, infallAt, infallClock, infallPace, infallPull } from './infall';
import { makeStudio, type ModelName } from './storyObjects';

const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const tau=Math.PI*2;

// Put screen motion on the button, separate from the paper/mesh orientation.
// Only items near the viewport participate in the clock.
export function mountFloatMotion(strip:HTMLElement,signal:AbortSignal){
  const motion=matchMedia('(prefers-reduced-motion: no-preference)');
  const hover=matchMedia('(hover:hover)');
  let studio:ReturnType<typeof makeStudio>|undefined;
  try{studio=makeStudio();}catch{/* Keep the HTML fallbacks and links. */}
  const horizon=strip.querySelector<HTMLElement>('.bh-stage')!;
  const active=new Set<HTMLElement>();
  let raf=0, previous=0;
  const schedule=()=>{if(!raf&&!signal.aborted) raf=requestAnimationFrame(frame);};
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const node=entry.target as HTMLElement;
      if(entry.isIntersecting) active.add(node);
      else active.delete(node);
    }
    schedule();
  },{rootMargin:'64px'});
  const items=Array.from(strip.querySelectorAll<HTMLElement>('[data-float]'),(node,index)=>{
    const name=node.dataset.float!;
    const kind=node.dataset.model as ModelName|undefined;
    const canvas=node.querySelector('canvas');
    const ctx=canvas?.getContext('2d');
    const rail=node.closest<HTMLElement>('[data-orbit]');
    const phase=index*2.39996;
    let x=0,y=0,vx=0,vy=0,spin=0,omega=0,pressed=-10000;
    let pointer:number|undefined, startX=0,startY=0,px=0,py=0,stamp=0,dragged=false;
    let lastDraw=-Infinity;
    let lastX=0,lastY=0;
    // x/y are the resting point in page space. A throw moves that point
    // permanently for this visit. Ambient drift is only a visual offset.
    let released=-Infinity;
    let displaced=false;
    let target:{x:number;y:number;radius:number}|undefined;
    let width=innerWidth,height=innerHeight;
    observer.observe(node);
    // Both the hole and the item live on the rail. Their relative centres
    // stay fixed during scrolling, so measure once per throw, outside the RAF.
    function aim(){
      const hole=horizon.getBoundingClientRect();
      const rect=node.getBoundingClientRect();
      target={
        x:lastX+hole.left+hole.width/2-rect.left-rect.width/2,
        y:lastY+hole.top+hole.height/2-rect.top-rect.height/2,
        radius:horizon.offsetHeight*.215+Math.min(42,rect.width*.3),
      };
    }
    function capture(){
      if(!target)return false;
      const sx=x-target.x,sy=y-target.y;
      if(Math.hypot(sx,sy)>target.radius)return false;
      const {x:cx,y:cy}=target;
      const side=sx*vy-sy*vx<0?-1:1;
      observer.unobserve(node);
      active.delete(node);
      node.inert=true;
      node.dataset.captured='';
      const hide=()=>{node.style.visibility='hidden';};
      if(!motion.matches){hide();return true;}
      const speed=Math.hypot(vx,vy)||1;
      const path=infall(sx,sy,vx/speed,vy/speed,side,2.6,horizon.offsetHeight*.15);
      const pace=infallPace(path,Math.hypot(vx,vy)*1000,1.3);
      const frames=Array.from({length:41},(_,i)=>{
        const w=Math.min(1,infallClock(i/40,pace));
        const at=infallAt(path,w),pull=infallPull(path,w);
        const near=at.r/path.dark+Math.max(0,1-4*w); // colour eases in too
        // Stretch along the path, whatever way up the object is.
        const turn=pull.angle-Math.PI/2;
        return {
          transform:'translate3d('+(cx+at.x)+'px,'+(cy+at.y)+'px,0) rotate('+turn+'rad) scale('+
            pull.size*pull.thin+','+pull.size*pull.long+') rotate('+(spin-turn+side*1.2*w*w)+'rad)',
          filter:'sepia('+clamp(2-near,0,1)+') saturate('+(1+2*clamp(2-near,0,1))+') hue-rotate('+(-22*clamp(2-near,0,1))+'deg) brightness('+clamp((near-.74)*4,0,1)+')',
          opacity:clamp((near-.74)*6,0,1),
        };
      });
      const warp=node.animate(frames,{duration:1300,easing:'linear'});
      warp.onfinish=hide;
      return true;
    }
    node.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||pointer!==undefined)return;
      target=undefined;
      pointer=e.pointerId;
      dragged=false;
      px=startX=e.clientX;py=startY=e.clientY;stamp=e.timeStamp;
      vx=vy=omega=0;
      x=lastX;y=lastY;pressed=-10000;
      node.setPointerCapture(pointer);
      node.dataset.held='';
      schedule();
    },{signal});
    node.addEventListener('pointermove',e=>{
      if(pointer!==e.pointerId)return;
      if(!dragged && Math.hypot(e.clientX-startX,e.clientY-startY)<6)return;
      dragged=true;
      const dt=Math.max(8,e.timeStamp-stamp);
      const dx=e.clientX-px,dy=e.clientY-py;
      vx=.32*vx+.68*clamp(dx/dt,-2.8,2.8);
      vy=.32*vy+.68*clamp(dy/dt,-2.8,2.8);
      // No walls: an object can be dragged past the edge of the screen.
      x+=dx;y+=dy;
      px=e.clientX;py=e.clientY;stamp=e.timeStamp;
      schedule();
    },{signal});
    function release(e:PointerEvent){
      if(pointer!==e.pointerId)return;
      pointer=undefined;delete node.dataset.held;
      if(!motion.matches||e.type!=='pointerup'||e.timeStamp-stamp>90)vx=vy=0;
      released=performance.now();
      if(dragged){
        displaced=true;
        if(e.type==='pointerup'){
          aim();
          if(capture())return;
        }
        omega=clamp(vx*.004-vy*.001,-.009,.009);
      }
      schedule();
    }
    node.addEventListener('pointerup',release,{signal});
    node.addEventListener('lostpointercapture',release,{signal});
    node.addEventListener('pointercancel',release,{signal});
    node.addEventListener('dragstart',e=>e.preventDefault(),{signal});
    node.addEventListener('click',e=>{
      if(dragged&&e.detail!==0){e.preventDefault();e.stopPropagation();dragged=false;return;}
      pressed=performance.now();
      schedule();
    },{capture:true,signal});
    function resize(){
      if(displaced && !node.inert){
        target=undefined;
        // Keep a thrown object at the same relative spot, on or off screen.
        x*=innerWidth/width;
        y*=innerHeight/height;
        vx=vy=omega=0;
        lastX=x; lastY=y;
        node.style.transform='translate3d('+x+'px,'+y+'px,0)';
      }
      width=innerWidth;height=innerHeight;
    }
    function tick(now:number,dt:number){
      const moving=motion.matches;
      const t=moving?now/1000:0;
      const hovering=hover.matches && node.matches(':hover');
      const u=moving?clamp((now-pressed)/1200,0,1):1;
      const pulse=Math.sin(Math.PI*u);
      const paper=name==='snapshot';
      const still=name==='moon' && !displaced;
      const amplitude=still ? 0 : displaced ? 5 : rail ? Math.min(innerWidth*.018,30) : paper ? 2.4 : 8;
      const drift=moving && pointer===undefined ? amplitude*clamp((now-released)/700,0,1) : 0;
      const pace=.29+(index%7)*.041;
      const idleX=drift*Math.cos(t*pace+phase);
      const idleY=drift*Math.sin(t*pace*.78+phase*.81);
      if(pointer===undefined){
        // Do not resume stale momentum after the reader has scrolled away.
        if(now-released>3000)vx=vy=omega=0;
        if(moving && (vx || vy || omega)){
          const decay=Math.exp(-dt/380);
          const travel=380*(1-decay);
          x+=vx*travel;y+=vy*travel;spin+=omega*travel;
          vx*=decay;vy*=decay;omega*=decay;
          if(capture())return;
          // A throw keeps going past the screen edge instead of bouncing back.
          if(Math.hypot(vx,vy)<.002)vx=vy=omega=0;
        }else{
          vx=vy=omega=0;
        }
        spin-=Math.atan2(Math.sin(spin),Math.cos(spin))*(moving?1-Math.exp(-dt/420):1);
      }
      const kick=name==='football',smash=name==='shuttlecock',rumble=name==='controller';
      const lift=kick?4*u*(1-u)*90:smash?pulse*104:pulse*14;
      const dx=rumble?Math.sin(96*u)*pulse*6:smash?pulse*48:kick?pulse*22:0;
      lastX=x+idleX+dx;lastY=y+idleY-lift;
      const roll=(moving&&!still?Math.sin(t*.59+phase)*(paper?.008:.049):0)+spin;
      node.style.transform='translate3d('+lastX+'px,'+lastY+'px,0) rotate('+roll+'rad) scale('+
        (1+(pointer!==undefined?.055:hovering?.035:0)+pulse*.13)+')';
      if(!kind||!ctx||!studio)return;
      if(moving && now-lastDraw<(u<1||pointer!==undefined?16:84))return;
      lastDraw=now;
      const idle=moving?Math.sin(t*.48+phase):0;
      const flip=1-(1-u)**2;
      const yaw=idle*(rail?.41:.2)+(kick||rail||name==='pencil'?tau*flip:0);
      const pitch=moving?.135*Math.cos(t*.59+phase)+(rumble?.23*Math.sin(65*u)*pulse:0):0;
      const rotation=smash?tau*(u-.12*Math.sin(tau*u)):kick||name==='pencil'?-tau*flip:0;
      studio.draw(kind,ctx,pitch,yaw,rotation);
      if(!node.hasAttribute('data-rendered'))node.dataset.rendered='';
    }
    return {node,tick,resize};
  });
  function frame(now:number){
    raf=0;
    const dt=Math.min(48,Math.max(1,now-previous));
    previous=now;
    let visible=false;
    for(const item of items){
      if(!active.has(item.node)||item.node.inert)continue;
      visible=true;
      item.tick(now,dt);
    }
    if(visible&&motion.matches)schedule();
  }
  window.addEventListener('resize',()=>{
    for(const item of items)item.resize();
    schedule();
  },{signal});
  motion.addEventListener('change',schedule,{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(raf);observer.disconnect();studio?.dispose();
  },{once:true});
}
