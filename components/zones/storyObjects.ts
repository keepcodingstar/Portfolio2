// Compact orbital hardware, drawn in one pass with the story camera.
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group,
  HemisphereLight, LatheGeometry, Mesh, MeshPhongMaterial, OrthographicCamera, Scene,
  SphereGeometry, TorusGeometry, Vector2, Vector3, WebGLRenderer, CanvasTexture, SRGBColorSpace,
  Float32BufferAttribute, IcosahedronGeometry, PlaneGeometry, Box3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const ceramic=0xd5dfeb, alloy=0x889aaf, graphite=0x141f32, foil=0xd49b4d, glass=0x133966;

function part(group:Group, geometry:BufferGeometry, color:number, x=0, y=0, z=0) {
  const mesh = new Mesh(geometry, new MeshPhongMaterial({
    color, shininess:color===glass?90:32, specular:color===graphite?0x090d12:0x535a66,
  }));
  mesh.position.set(x,y,z);
  group.add(mesh);
  return mesh;
}

function barrel(g:Group, radius:number, length:number, y:number, color:number, top=radius) {
  return part(g,new CylinderGeometry(top,radius,length,28),color,0,y);
}

// A single grid mesh per wing keeps the thin cell dividers inexpensive.
function arrayWing(g:Group, x:number, y:number, w:number, h:number, cell=glass) {
  part(g,new BoxGeometry(w,h,.024),cell,x,y);
  const ribs: BoxGeometry[]=[];
  const cols=Math.max(2,Math.round(w/.098)), rows=Math.max(2,Math.round(h/.105));
  for(let i=0;i<=cols;i++) ribs.push(new BoxGeometry(i%3===0?.012:.005,h,.031).translate(w*(i/cols-.5),0,0));
  for(let i=0;i<=rows;i++) ribs.push(new BoxGeometry(w,.007,.031).translate(0,h*(i/rows-.5),0));
  part(g,mergeGeometries(ribs),alloy,x,y);
  ribs.forEach(rib=>rib.dispose());
}

function telescope() {
  const g=new Group();
  barrel(g,.24,.58,-.34,ceramic);
  barrel(g,.24,.16,.03,alloy,.185);
  barrel(g,.185,.7,.46,ceramic);
  for(const y of [-.61,-.39,-.14]) barrel(g,.249,.034,y,alloy);
  for(const y of [.15,.54,.81]) barrel(g,.19,.025,y,alloy);
  barrel(g,.167,.01,.828,graphite);
  barrel(g,.115,.012,.835,glass);
  const lid=barrel(g,.186,.024,.975,ceramic);
  lid.position.z=-.24;
  lid.rotation.x=-1.14;
  part(g,new BoxGeometry(1.52,.034,.04),foil,0,-.21);
  for(const side of [-1,1]){
    arrayWing(g,side*.7,-.21,.7,.36);
    part(g,new BoxGeometry(.06,.19,.095),foil,side*.226,-.46,.08);
  }
  g.rotation.set(.55,-.24,.68,'ZXY');
  return g;
}

function station() {
  const g=new Group();
  part(g,new BoxGeometry(2.1,.064,.08),alloy);
  for(const side of [-1,1]){
    for(const x of [.66,.98]){
      part(g,new BoxGeometry(.025,1.31,.027),foil,side*x);
      for(const end of [-1,1]) arrayWing(g,side*x,.397*end,.249,.63,0x835331);
    }
    for(const y of [-.21,.21]) arrayWing(g,side*.379,y,.206,.32,0x9eaec3);
    const lab=barrel(g,.076,.36,.29,ceramic);
    lab.rotation.z=Math.PI/2;
    lab.position.set(side*.232,.27,.06);
    part(g,new CylinderGeometry(.055,.085,.16,16),alloy,side*.15,-.29,.04);
  }
  barrel(g,.115,1.01,0,ceramic);
  for(const y of [-.48,-.25,.13,.38,.51]) barrel(g,.124,.035,y,alloy);
  barrel(g,.098,.17,-.59,alloy,.128);
  barrel(g,.056,.095,.56,graphite);
  g.rotation.set(.61,.28,-.38,'ZXY');
  return g;
}

function capsule() {
  const g=new Group();
  barrel(g,.293,.61,.32,ceramic,.107);
  barrel(g,.11,.052,.65,alloy);
  barrel(g,.087,.04,.692,graphite);
  barrel(g,.32,.075,.02,graphite);
  barrel(g,.311,.47,-.24,foil);
  for(const y of [-.48,-.32,-.04]) barrel(g,.325,.037,y,alloy);
  barrel(g,.16,.21,-.61,graphite,.078);
  for(const side of [-1,1]){
    part(g,new BoxGeometry(.095,.09,.02),glass,side*.085,.345,.184).rotation.set(-.29,side*.38,0);
    part(g,new BoxGeometry(.37,.039,.041),alloy,side*.403,-.21);
    arrayWing(g,side*.804,-.21,.59,.316);
  }
  g.rotation.set(.26,.19,-.54,'ZXY');
  return g;
}

function dishProbe() {
  const g=new Group();
  barrel(g,.29,.43,-.19,foil);
  barrel(g,.31,.054,-.41,alloy);
  part(g,new BoxGeometry(1.49,.036,.04),alloy,0,-.15);
  for(const side of [-1,1]){
    arrayWing(g,.76*side,-.15,.71,.4);
    part(g,new CylinderGeometry(.031,.065,.136,12),graphite,side*.14,-.49);
  }
  const dish=new Group();
  g.add(dish);
  dish.position.y=.085;
  dish.rotation.x=.62;
  const shell=new LatheGeometry([new Vector2(0,0),new Vector2(.16,.023),new Vector2(.33,.098),new Vector2(.425,.174)],36);
  part(dish,shell,ceramic).material.side=DoubleSide;
  part(dish,new TorusGeometry(.425,.014,6,36),alloy,0,.174).rotation.x=Math.PI/2;
  barrel(dish,.018,.36,.18,graphite);
  part(dish,new SphereGeometry(.055,12,8),foil,0,.36);
  g.rotation.set(.2,-.21,.31,'ZXY');
  return g;
}

// Cut each vertex of an icosahedron one third along its edges. Project
// the resulting 12 pentagons and 20 hexagons onto a stitched sphere.
function football() {
  const g=new Group();
  const base=new IcosahedronGeometry(1,0);
  const points=base.getAttribute('position');
  const around=new Map<string,{centre:Vector3; rim:Vector3[]}>();
  const faces:number[][]=[[],[]];
  const truncate=(a:Vector3,b:Vector3)=>a.clone().lerp(b,1/3).normalize();
  function panel(rim:Vector3[], black:boolean) {
    const c=rim.reduce((a,b)=>a.add(b),new Vector3()).normalize();
    const v=rim.map(p=>p.clone().lerp(c,.031).normalize());
    const out=faces[Number(black)];
    function triangle(a:Vector3,b:Vector3,d:Vector3,level:number) {
      if(!level){out.push(...a.toArray(),...b.toArray(),...d.toArray());return;}
      const ab=a.clone().add(b).normalize(),ad=a.clone().add(d).normalize(),bd=b.clone().add(d).normalize();
      triangle(a,ab,ad,level-1);triangle(ab,b,bd,level-1);triangle(ad,bd,d,level-1);triangle(ab,bd,ad,level-1);
    }
    v.forEach((a,i)=>triangle(c,a,v[(i+1)%v.length],2));
  }
  for(let i=0;i<points.count;i+=3){
    const tri=[0,1,2].map(j=>new Vector3().fromBufferAttribute(points,i+j));
    const hex:Vector3[]=[];
    tri.forEach((a,j)=>{
      const b=tri[(j+1)%3], key=a.toArray().join(',');
      if(!around.has(key)) around.set(key,{centre:a,rim:[]});
      around.get(key)!.rim.push(truncate(a,b));
      hex.push(truncate(a,b),truncate(b,a));
    });
    panel(hex,false);
  }
  base.dispose();
  for(const {centre,rim} of around.values()){
    const x=rim[0].clone().projectOnPlane(centre).normalize(),y=centre.clone().cross(x);
    const angle=(p:Vector3)=>Math.atan2(p.dot(y),p.dot(x));
    panel(rim.sort((a,b)=>angle(a)-angle(b)),true);
  }
  part(g,new SphereGeometry(.991,48,32),0x474954);
  faces.forEach((face,i)=>{
    const mesh=new BufferGeometry();
    mesh.setAttribute('position',new Float32BufferAttribute(face,3));
    mesh.setAttribute('normal',new Float32BufferAttribute(face,3));
    part(g,mesh,i?0x111722:0xf1f0e8).material.side=DoubleSide;
  });
  g.rotation.set(.35,.28,.15);
  return g;
}

function birdie() {
  const g=new Group();
  // Overlapping feather vanes taper into separate shafts above the cork.
  const vanes:number[]=[];
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    const at=(h:number,side:number)=>{
      const r=.19+.26*h, a=angle+.18*h+side;
      return [r*Math.sin(a),h-.57,r*Math.cos(a)];
    };
    const quad=(h:number,k:number,u:number,v:number)=>{
      vanes.push(...at(h,-u),...at(h,u),...at(k,-v),...at(k,-v),...at(h,u),...at(k,v));
    };
    quad(.01,.62,.032,.018);quad(.45,.64,.025,.183);
    quad(.64,1.29,.183,.188);quad(1.29,1.36,.188,.126);quad(1.36,1.39,.126,.02);
  }
  const mesh=new BufferGeometry();
  mesh.setAttribute('position',new Float32BufferAttribute(vanes,3));
  mesh.computeVertexNormals();
  part(g,mesh,0xf9faf6).material.side=DoubleSide;
  for(const y of [-.29,-.17,-.05]) part(g,new TorusGeometry(.19+.26*(y+.57),.015,6,40),ceramic,0,y).rotation.x=Math.PI/2;
  barrel(g,.232,.19,-.64,0xffedd6);
  part(g,new SphereGeometry(.232,28,16),0xfff0df,0,-.71);
  barrel(g,.239,.075,-.59,0x14604f);
  g.rotation.set(.35,0,-.18);
  return g;
}

function controller() {
  const g=new Group();
  part(g,new RoundedBoxGeometry(1.64,.74,.39,4,.18),ceramic,0,.12);
  part(g,new RoundedBoxGeometry(.85,.56,.18,4,.09),graphite,0,.046,.15);
  part(g,new RoundedBoxGeometry(.60,.25,.09,3,.04),0x4c5e7c,0,.28,.25);
  for(const side of [-1,1]){
    part(g,new RoundedBoxGeometry(.45,1.12,.45,5,.216),0xe1e5ee,.634*side,-.04).rotation.z=side*.29;
    part(g,new CylinderGeometry(.125,.136,.12,24),graphite,side*.267,-.14,.27).rotation.x=Math.PI/2;
    part(g,new TorusGeometry(.093,.014,7,24),0x394661,side*.267,-.14,.328);
  }
  for(let i=0;i<4;i++){
    part(g,new SphereGeometry(.06,16,9),[0xe59c3b,0x2f94d9,0x48b899,0xec5960][i],.61+Math.sin(i*Math.PI/2)*.135,.174+Math.cos(i*Math.PI/2)*.135,.235);
  }
  for(const w of [.10,.34])part(g,new RoundedBoxGeometry(w,.44-w,.073,2,.02),graphite,-.61,.165,.243);
  g.rotation.x=-.29;
  return g;
}

function pencil() {
  const g=new Group();
  part(g,new CylinderGeometry(.082,.082,1.32,6),0xe89722,0,.015);
  barrel(g,.016,.24,-.765,0xe8c597,.082);
  barrel(g,.001,.08,-.925,graphite,.018);
  barrel(g,.085,.16,.752,alloy);
  for(const y of [.69,.72,.80]) barrel(g,.09,.012,y,ceramic);
  barrel(g,.076,.12,.892,0xe46d5e);
  return g;
}

function sketchbook() {
  const g=new Group();
  for(const z of [-.11,.11]) part(g,new RoundedBoxGeometry(1.32,1.67,.045,2,.02),0xb88c55,0,0,z);
  part(g,new BoxGeometry(1.28,1.63,.184),0xf4e3bd);
  for(let i=0;i<9;i++) part(g,new BoxGeometry(1.281,1.631,.003),0xab926b,0,0,-.08+i*.02);
  for(let i=0;i<14;i++){
    const x=(i-6.5)*.086;
    part(g,new TorusGeometry(.16,.014,6,24),0x2d343b,x,.817).rotation.y=Math.PI/2;
    part(g,new SphereGeometry(.024,10,6),graphite,x,.744,.134);
  }
  const label=document.createElement('canvas');
  label.width=512;label.height=640;
  const ctx=label.getContext('2d')!;
  ctx.fillStyle='#ddba86';ctx.fillRect(0,0,512,640);
  let seed=42;
  for(let i=0;i<26000;i++){
    seed=(seed*16807)%2147483647;
    ctx.fillStyle=i%2?'#fff4ce30':'#603b2323';
    ctx.fillRect(seed%512,Math.floor(seed/512)%640,2,1);
  }
  ctx.textAlign='center';ctx.fillStyle='#2d251f';ctx.translate(256,304);ctx.rotate(-.068);
  ctx.font='500 96px Caveat, cursive';ctx.fillText('Sketchbook',0,0,460);
  ctx.font='500 53px Caveat, cursive';ctx.fillText('Sameer Kapil',0,84,390);
  ctx.strokeStyle='#49382a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-180,19);
  ctx.quadraticCurveTo(26,10,196,24);ctx.stroke();
  const texture=new CanvasTexture(label); texture.colorSpace=SRGBColorSpace;
  part(g,new PlaneGeometry(1.297,1.648),0xffffff,0,0,.134).material.map=texture;
  g.rotation.set(.28,-.36,.02);
  return g;
}

const builders={telescope,station,capsule,probe:dishProbe,football,shuttlecock:birdie,controller,pencil,book:sketchbook};
export type ModelName=keyof typeof builders;

// One small shared WebGL surface, copied to the visible buttons. Each object
// can move, take focus, or be thrown without a viewport-size render pass.
export function makeStudio(){
  const renderer=new WebGLRenderer({alpha:true,antialias:true});
  renderer.debug.checkShaderErrors=false;
  renderer.setSize(352,352,false);
  const scene=new Scene(), camera=new OrthographicCamera(-1.14,1.14,1.14,-1.14,.1,20);
  camera.position.z=5;
  const sun=new DirectionalLight(0xfff2df,2.42);
  sun.position.set(-4,6,4);
  const rim=new DirectionalLight(0x9dcaff,1.88);
  rim.position.set(4,2,-4);
  scene.add(sun,rim,new HemisphereLight(0xd6e3ff,0x77769d,.91));
  const models=new Map<ModelName,Group>();
  const pivot=new Group();
  scene.add(pivot);
  return {
    draw(kind:ModelName,ctx:CanvasRenderingContext2D,pitch:number,yaw:number,roll:number){
      let model=models.get(kind);
      if(!model){
        model=builders[kind]();
        // Fit every model inside the camera at any rotation: its bounding
        // sphere (around the pivot) must stay within the frame.
        const box=new Box3().setFromObject(model);
        const corners=[box.min,box.max].flatMap(a=>[box.min,box.max].flatMap(b=>[box.min,box.max]
          .map(c=>new Vector3(a.x,b.y,c.z).length())));
        const reach=Math.max(...corners);
        const fit=Math.min(1,1.08/Math.max(.001,reach));
        if(fit<1) model.scale.multiplyScalar(fit);
        models.set(kind,model);
      }
      pivot.add(model);
      pivot.rotation.set(pitch,yaw,roll,'ZXY');
      renderer.render(scene,camera);
      pivot.remove(model);
      ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
      ctx.drawImage(renderer.domElement,0,0,ctx.canvas.width,ctx.canvas.height);
    },
    dispose(){
      for(const model of models.values()) model.traverse(node=>{
        if(node instanceof Mesh){
          node.geometry.dispose();
          node.material.map?.dispose();
          node.material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
