import { windows } from './archive';

type V = [number,number,number];
type Point = [number,number];
const wrap=(n:number,size:number)=>((n%size)+size)%size;

export function camera(z=0) {
  return {x:0,y:0,z,yaw:0,pitch:0,rotation:0};
}
type Camera = ReturnType<typeof camera>;

export function fly(c:Camera, right:number, down:number, forward:number) {
  const {sin,cos}=Math;
  const along=forward*cos(c.pitch)-down*sin(c.pitch);
  c.x+=right*cos(c.yaw)+along*sin(c.yaw);
  c.y+=down*cos(c.pitch)+forward*sin(c.pitch);
  c.z+=along*cos(c.yaw)-right*sin(c.yaw);
}

// Travel through repeated cells of the same corridor. Positive Z runs down
// the hall. The controls and the projection use inverse camera rotations.
export function drawFlight(ctx:CanvasRenderingContext2D,frames:HTMLButtonElement[],width:number,height:number,
  c:Camera, light:boolean, plane:(corners:Point[])=>string) {
  const f=width<height?width*.78:Math.min(width*.61,height*.99);
  const cx=width*.5,cy=height*.5;
  const sx=Math.sin(c.yaw),cxr=Math.cos(c.yaw),sy=Math.sin(c.pitch),cyr=Math.cos(c.pitch);
  const sw=Math.sin(c.rotation),cw=Math.cos(c.rotation);
  const cellX=Math.round(c.x/8),cellY=Math.round(c.y/8);
  function point(x:number,y:number,z:number,w=4,tx=0,ty=0):V {
    // Rotate the XW plane, project both W faces and their connecting edges
    // into 3D, then transform to camera space.
    const scale=18/(22-x*sw-w*cw);
    const dx=(cellX+tx)*8+(x*cw-w*sw)*scale-c.x;
    const dy=(cellY+ty)*8+y*scale-c.y;
    const dz=z-c.z;
    const depth=dx*sx+dz*cxr;
    return [dx*cxr-dz*sx,dy*cyr-depth*sy,depth*cyr+dy*sy];
  }
  const screen=([x,y,z]:V):Point=>[cx+f*x/z,cy+f*y/z];
  function line(a:V,b:V) {
    if(a[2]<.18 && b[2]<.18)return;
    if(a[2]>b[2])[a,b]=[b,a];
    if(a[2]<.18){
      const t=(.18-a[2])/(b[2]-a[2]);
      a=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),.18];
    }
    ctx.moveTo(...screen(a));ctx.lineTo(...screen(b));
  }
  const center=Math.floor(c.z);
  const bg=ctx.createRadialGradient(cx,cy,0,cx,cy,width*.76);
  bg.addColorStop(0,light?'#fffdf7':'#1c140f');
  bg.addColorStop(1,light?'#d2cfca':'#030409');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  for(const [tx,ty] of [[-1,0],[1,0],[0,-1],[0,1],[0,0]]){
    const main=!tx&&!ty;
    for(const w of main?[-4,4]:[4]){
      ctx.beginPath();
      const at=(x:number,y:number,z:number)=>point(x,y,z,w,tx,ty);
      for(const sign of [-1,1]){
        for(let j=-4;j<=4;j+=main?1:4){
          for(const offset of main && !light?[0,.026,.066]:[0]){
            const k=j+offset;
            line(at(k,sign*4,center-34),at(k,sign*4,center+34));
            line(at(sign*4,k,center-34),at(sign*4,k,center+34));
          }
        }
        for(let z=center-30;z<=center+30;z+=main&&w===4?1:5){
          line(at(sign*4,-4,z),at(sign*4,4,z));
          line(at(-4,sign*4,z),at(4,sign*4,z));
          if(main&&w<0&&z%5===0)for(const y of [-4,4])line(at(sign*4,y,z),point(sign*4,y,z));
        }
      }
      ctx.strokeStyle=light?'#554635':w===4?'#ffd399':'#b0cfff';
      ctx.globalAlpha=main?w===4?.31:.13:.085;
      ctx.lineWidth=main?.72:.5;ctx.stroke();
    }
  }
  ctx.globalAlpha=1;
  function glow(x:number,y:number,r:number,color:string) {
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color+'62');gradient.addColorStop(1,color+'00');
    ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  if(!light){
    if(Math.abs(cyr*cxr)>.45){
      const [x,y]=screen(point(0,0,c.z+Math.sign(cxr)*40));
      glow(x,y,f*.3,'#ffad50');glow(x,y,f*.07,'#ffe8c3');
    }
    ctx.fillStyle='#ffe4c78c';
    for(let i=0;i<640;i++){
      const p=point(4*Math.sin(i*1.07),4*Math.cos(i*.71),c.z+wrap(i*13.756-c.z,48)-24);
      if(p[2]>.3)ctx.fillRect(...screen(p),1.3,1.3);
    }
  }
  const visible:{index:number;points:Point[];z:number;x:number;y:number}[]=[];
  const near=width<height?7.5:6;
  const base=Math.round((c.z-near)/5);
  for(let row=base-7;row<=base+7;row++){
    const r=row%2===0;
    const a=row*5+near,b=a+4,d=b+4;
    const walls=[
      r?[point(4,-2,b),point(4,-2,a),point(4,2,a),point(4,2,b)]:
        [point(-4,-2,a),point(-4,-2,b),point(-4,2,b),point(-4,2,a)],
      r?[point(-1,-4,b),point(2,-4,b),point(2,-4,d),point(-1,-4,d)]:
        [point(-2,4,d),point(1,4,d),point(1,4,b),point(-2,4,b)]
    ];
    walls.forEach((corners,i)=>{
      if(corners.some(p=>p[2]<.35))return;
      const points=corners.map(screen);
      if(points.every(p=>p[0]<0)||points.every(p=>p[0]>width)||points.every(p=>p[1]<0)||points.every(p=>p[1]>height))return;
      const z=corners.reduce((v,p)=>v+p[2]/4,0);
      const x=(points[0][0]+points[2][0])/2,y=(points[0][1]+points[2][1])/2;
      visible.push({index:wrap(row+i*3+cellX+2*cellY,windows.length),points,z,x,y});
    });
  }
  visible.sort((a,b)=>a.z-b.z);
  frames.forEach((frame,i)=>{
    const v=visible[i];
    frame.hidden=!v;
    if(!v)return;
    const item=windows[v.index];
    if(frame.dataset.project!==String(v.index)){
      frame.dataset.project=String(v.index);
      frame.querySelector('img')!.src=item.src;
      frame.style.setProperty('--glow',item.color);
      frame.setAttribute('aria-label',item.title);
    }
    frame.style.transform=plane(v.points);
    frame.style.zIndex=String(10-i);
    frame.style.opacity=String(Math.min(1,(v.z-.35)/2,Math.max(0,(34-v.z)/16)));
    frame.tabIndex=i<4?0:-1;
    if(v.z<18)glow(v.x,v.y,Math.min(f,4*f/v.z),item.color);
  });
  return visible[0]?.index??wrap(base+1+cellX+2*cellY,windows.length);
}
