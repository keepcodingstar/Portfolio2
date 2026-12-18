// Space Shuttle (A), NASA / Michael D. Carbajal
// https://science.nasa.gov/3d-resources/space-shuttle-a/
import {
  AdditiveBlending, CylinderGeometry, DirectionalLight, Group, HemisphereLight,
  Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderer, Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';


function ease(value: number, from: number, to: number) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// In the GLB every engine points along local +Z. Keep the light attached to
// its bell during banking, then coast through orbit.
function exhaust() {
  const geometry = new CylinderGeometry(.72, .08, 1, 16, 1, true);
  geometry.translate(0, -.5, 0).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      void main(){
        float t = vUv.y;
        float diamonds = .82 + .18 * cos(25. * t);
        vec3 blue = vec3(.09,.45,1.);
        vec3 hot = mix(blue, vec3(.94,1.,1.), smoothstep(.52,.98,t));
        gl_FragColor = vec4(hot, smoothstep(.04,.9,t)*diamonds);
      }`,
  });
  const jets = new Group();
  for (const [x,y] of [[-1.16,.39],[1.32,.39],[.08,1.57]]) {
    const plume = new Mesh(geometry, material);
    plume.position.set(x,y,25.36);
    jets.add(plume);
  }
  return jets;
}

// The NASA model combines both solid boosters in each material mesh.
// Split triangles once along the unoccupied centre line, retaining normals,
// UVs and materials. Both halves can then rotate about their own centres.
function splitBoosters(pair:Object3D) {
  const left=new Group(),right=new Group();
  pair.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return;
    const geometry=mesh.geometry;
    const positions=geometry.getAttribute('position');
    const indices=geometry.getIndex();
    const faces:number[][]=[[],[]];
    const index=(i:number)=>indices?indices.getX(i):i;
    for(let i=0;i<(indices?.count??positions.count);i+=3){
      const a=index(i),b=index(i+1),c=index(i+2);
      faces[positions.getX(a)<0?0:1].push(a,b,c);
    }
    for(const [side,group] of [left,right].entries()){
      const part=mesh.clone(false);
      part.geometry=geometry.clone();
      part.geometry.setIndex(faces[side]);
      group.add(part);
    }
    geometry.dispose();
  });
  pair.parent!.add(left,right);
  pair.removeFromParent();
  return [left,right];
}

function fallingPart(scene:Scene,part:Object3D,side:number){
  const pivot=new Group();
  pivot.position.set(side*4.8,side?-1.4:-3.3,side?11:5.5);
  const start=pivot.position.clone();
  const rotation=pivot.quaternion.clone();
  part.parent!.add(pivot);
  pivot.add(part);
  part.position.sub(start);
  return (t:number,distance:number)=>{
    pivot.visible=t<1;
    if(!pivot.visible)return;
    if (!t) return;
    // Detach in camera space so gravity still pulls down when the orbiter
    // turns nose-first towards Earth during an active separation.
    if (pivot.parent !== scene) {
      scene.attach(pivot);
      start.copy(pivot.position);
      rotation.copy(pivot.quaternion);
    }
    pivot.position.copy(start);
    pivot.position.x+=side*(10*t+2*t*t);
    pivot.position.y-=distance*(.095*t+.905*t*t);
    pivot.position.z-=12*t;
    pivot.quaternion.copy(rotation);
    pivot.rotateX(t*t*.75);
    pivot.rotateY(side?side*t*.72:-.34*t);
    pivot.rotateZ(side*t*.19);
    pivot.scale.setScalar(1-.58*ease(t,0,1));
  };
}

export type FlightPose = {
  turn: number; release: number; separation: number; progress: number;
  capture: number; launch: number; bank: number; still: boolean;
  drift?: number; stall?: { pitch: number; roll: number };
};

export async function mountShuttle(host: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return;
  const decoder = new DRACOLoader().setDecoderPath('/journey/').setWorkerLimit(2);
  const model = await new GLTFLoader().setDRACOLoader(decoder).loadAsync('/journey/shuttle.glb')
    .finally(() => decoder.dispose());
  if (signal.aborted) return;

  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(360, 480, false);
  const scene = new Scene();
  const camera = new OrthographicCamera(-30,30,32,-48,.1,150);
  camera.position.z = 80;
  const key = new DirectionalLight(0xfff2df, 2.8);
  key.position.set(-5,4,4);
  const rim = new DirectionalLight(0x9dcfff, 2.1);
  rim.position.set(4,-2,1);
  const pivot = new Group();
  const hull = new Group();
  const jets = exhaust();
  hull.rotation.x = Math.PI/2;
  hull.add(model.scene);
  model.scene.add(jets);
  pivot.add(hull);
  scene.add(pivot, key, rim, new HemisphereLight(0xe5efff,0x799ad1,1));

  // These two nodes in the NASA file are the external tank and the pair
  // of solid boosters. Their centres and the orbiter's centre differ.
  const dropTank=fallingPart(scene,model.scene.getObjectByName('pCylinder8')!,0);
  const [left,right]=splitBoosters(model.scene.getObjectByName('polySur157')!);
  const dropLeft=fallingPart(scene,left,-1),dropRight=fallingPart(scene,right,1);
  let extended=false;
  model.scene.traverse(part => {
    if (!(part instanceof Mesh) || part.parent===jets) return;
    for (const material of [part.material].flat()) {
      if (material.name==='shuttlesrbsande6') material.color.set(0xc16930);
      else if (/^(blinn[346]SG|lambert(9|18|20)SG)$/.test(material.name)) material.color.set(0x253344);
      else if (/^(blinn1SG|lambert5SG|anisotropic1SG)$/.test(material.name)) material.color.set(0x0c1b2f);
      else material.color.set(0xd2d9df);
    }
  });

  // Air loads excite a damped spring. A burst of scrolling imparts energy;
  // the small residual bank and heave settle without an idle render loop.
  let frame = 0, previous = 0, energy = 0, roll = 0, rate = 0;
  let pose: FlightPose = { turn:0, release:0, separation:0, progress:0, capture:0, launch:0, bank:0, still:true };
  function draw(now: number) {
    frame = 0;
    const { progress:p, bank, still, capture, release, separation } = pose;
    const turn = Math.abs(pose.turn);
    const dt = Math.min(.04, Math.max(.001,(now-previous)/1000));
    previous = now;
    const air = still || pose.stall ? 0 : (1-turn)*(1-ease(p,.09,.225));
    const t = now/1000;
    const gust = .68*Math.sin(t*17+p*29)+.38*Math.sin(t*31)+.22*Math.sin(t*52);
    const load = energy*air;
    for (let i=0;i<4;i++) {
      rate += (load*gust*35 - roll*520 - rate*25)*dt/4;
      roll += rate*dt/4;
    }
    energy *= Math.exp(-dt*6);
    if (!air || (energy<.005 && Math.abs(roll)<.001 && Math.abs(rate)<.02)) {
      energy=rate=roll=0;
    }
    const falling=(release>0 && release<1)||(separation>0 && separation<1);
    // Extend the transparent viewport below the ship only during staging.
    // Keep pixels per world unit fixed so the orbiter never jumps in size.
    if(extended!==falling){
      extended=falling;
      const factor=falling?Math.max(4,Math.ceil(innerHeight/(host.offsetHeight*1.82)*1.6)+1):1;
      camera.bottom=32-80*factor;
      camera.updateProjectionMatrix();
      renderer.setSize(360,Math.min(4096,480*factor),false);
      renderer.domElement.style.height=182*factor+'%';
    }
    const distance=32-camera.bottom;
    dropLeft(release,distance);
    dropRight(release,distance*.96);
    dropTank(separation,distance);
    const clearance=ease(separation,.22,.76);
    model.scene.position.set(0,-1.25*clearance,-7.8-4*clearance);
    // Pitch into an unpowered glide once the external tank is clear.
    // The final capture takes over again near the event horizon.
    const glide = Math.max(ease(p,.24,.45),turn*.78)*clearance*(1-capture);
    const pitch = .13+.49*glide - capture*1.34 + .024*load*Math.cos(t*23);
    const axial = .16*ease(p,.32,.48) + bank*(.014-.008*glide) - .38*glide + .76*Math.sin(pose.turn*Math.PI);
    pivot.rotation.set(pitch, axial+roll, pose.turn*Math.PI, 'ZXY');
    pivot.scale.setScalar(1+clearance*.37);
    pivot.position.set(0, load*(.45*Math.sin(t*27)+.18*Math.sin(t*46)),0);
    const power = still ? 0 : (separation > 0 || turn > 0 ? 0 : 1-ease(p,.20,.225))+Math.sin(capture*Math.PI);
    jets.visible = power>0;
    for (const jet of jets.children) {
      jet.scale.z = power*(17 + load*1.8*Math.sin(t*39));
    }
    if (pose.stall) {
      // Screen-space heading comes from the host. Tilt about the wings
      // and fuselage independently as the orbiter runs out of lift.
      pivot.rotation.set(pose.stall.pitch,pose.stall.roll,0,'ZXY');
    }
    if(pose.drift!==undefined) {
      const d=pose.drift;
      pivot.rotation.set(-.38+.55*Math.sin(d*.72),d*.78,-1.05+.38*Math.sin(d),'ZXY');
      pivot.scale.setScalar(1.22+.12*Math.cos(d));
    }
    renderer.render(scene,camera);
    if (energy>0 || roll!==0 || rate!==0) frame=requestAnimationFrame(draw);
  }

  host.appendChild(renderer.domElement);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    renderer.domElement.remove();
    scene.traverse(obj=>{
      if(obj instanceof Mesh){
        obj.geometry.dispose();
        for(const material of [obj.material].flat()) material.dispose();
      }
    });
    renderer.dispose();
  }, { once:true });

  return (next: FlightPose) => {
    const delta = Math.abs(next.progress-pose.progress) + .12*Math.abs(next.launch-pose.launch);
    if (previous && !delta && pose.drift===next.drift && next.capture===pose.capture &&
        pose.stall?.pitch===next.stall?.pitch && pose.stall?.roll===next.stall?.roll &&
        pose.bank===next.bank && next.still===pose.still && pose.turn===next.turn &&
        pose.release===next.release && pose.separation===next.separation) return;
    energy = Math.min(1,energy+delta*38);
    pose=next;
    if (!frame) frame=requestAnimationFrame(draw);
  };
}
