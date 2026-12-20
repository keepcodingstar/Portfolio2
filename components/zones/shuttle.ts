// Space Shuttle (A), NASA / Michael D. Carbajal
// https://science.nasa.gov/3d-resources/space-shuttle-a/
import {
  AdditiveBlending, CylinderGeometry, DirectionalLight, Group, HemisphereLight,
  Mesh, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderer, Object3D, Vector2, type Material,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';


function ease(value: number, from: number, to: number) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// In the GLB every engine points along local +Z. Keep the light attached to
// its bell during banking, then coast through orbit.
function exhaust(solid = false) {
  const geometry = new CylinderGeometry(solid ? 1.31 : .72, solid ? .52 : .08, 1, 24, 1, true);
  geometry.translate(0, -.5, 0).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { solid: {value:solid}, power: {value:1} },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform bool solid;
      uniform float power;
      varying vec2 vUv;
      void main(){
        float t = vUv.y;
        float diamonds = .82 + .18 * cos(25. * t);
        vec3 blue = vec3(.09,.45,1.);
        vec3 hot = mix(blue, vec3(.94,1.,1.), smoothstep(.52,.98,t));
        // Bright white core, amber fringe on the solid motors, blue on the orbiter.
        float facing = abs(sin(6.283185 * vUv.x));
        float centre = 1.0 - smoothstep(.3,1.,facing);
        if(solid) {
          hot = mix(vec3(1.,.29,.045), vec3(1.,.96,.77), smoothstep(.24,.98,t)*(.38+.62*centre));
          diamonds = .95 + .05*cos(34.*t);
        }
        gl_FragColor = vec4(hot, power * smoothstep(.015,.82,t)*diamonds*(.44+.56*centre));
      }`,
  });
  const jets = new Group();
  // Nozzle lips in the source GLB, measured along the positive Z axis.
  const bells = solid ? [[-4.83,-1.38,28.74],[4.91,-1.38,28.74]]
    : [[-1.16,.39,25.36],[1.32,.39,25.36],[.08,1.57,25.36]];
  for (const [x,y,z] of bells) {
    const plume = new Mesh(geometry, material);
    plume.position.set(x,y,z);
    jets.add(plume);
  }
  return { jets, fire(power:number, length:number) {
    jets.visible = power > 0;
    material.uniforms.power.value = power;
    for (const jet of jets.children) jet.scale.z = length * power;
  }};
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

// The local +Z axis runs nose to engines (-2.08 to 25.81 in this GLB).
// Pull each vertex independently. The nose falls first, the wings pinch
// inward, then the last engine crosses the same point as the nose.
function tidalField() {
  const pull = { value: 0 };
  const sink = { value: 0 };
  const focus = { value: new Vector2() };
  function apply(material: Material) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uPull:pull, uSink:sink, uFocus:focus });
      shader.vertexShader = `
        uniform float uPull, uSink;
        uniform vec2 uFocus;
      ` + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        if (uPull > 0.0) {
          float nose = clamp((25.81 - position.z) / 27.89, 0.0, 1.0);
          float advance = uPull * (65.0*nose*nose - 5.0) + 30.0*uSink;
          float y = mvPosition.y + advance;
          float remaining = max(0.0, uFocus.y - y);
          float along = clamp(y / max(1.0, uFocus.y), 0.0, 1.0);
          float width = inversesqrt(1.0 + uPull*(1.1 + 6.0*nose));
          // Curve the stretched tip off the tangent toward the centre.
          // Collapse the cross section as it crosses, without a global fade.
          float pinch = smoothstep(0.0, 18.0, remaining);
          mvPosition.x = mvPosition.x * width * pinch + uFocus.x * along * along;
          mvPosition.y = min(y, uFocus.y);
          gl_Position = projectionMatrix * mvPosition;
        }
      `);
    };
  }
  function update(phase: number, x = 0, y = 0) {
    pull.value = ease(phase,.22,.84);
    sink.value = ease(phase,.79,1);
    focus.value.set(x,y);
  }
  return { apply, update };
}

export type FlightPose = {
  turn: number; release: number; separation: number; progress: number;
  capture: number; targetX?: number; targetY?: number; launch: number; bank: number; still: boolean;
  enginePower?: number; wing?: number; drift?: number; stall?: { pitch: number; roll: number };
};

export async function mountShuttle(host: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return;
  const decoder = new DRACOLoader().setDecoderPath('/journey/').setWorkerLimit(2);
  const model = await new GLTFLoader().setDRACOLoader(decoder).loadAsync('/journey/shuttle.glb')
    .finally(() => decoder.dispose());
  if (signal.aborted) return;

  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.debug.checkShaderErrors = false;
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
  const main = exhaust(), boosters = exhaust(true);
  hull.rotation.x = Math.PI/2;
  hull.add(model.scene);

  pivot.add(hull);
  scene.add(pivot, key, rim, new HemisphereLight(0xe5efff,0x799ad1,1));

  // These two nodes in the NASA file are the external tank and the pair
  // of solid boosters. Their centres and the orbiter's centre differ.
  const dropTank=fallingPart(scene,model.scene.getObjectByName('pCylinder8')!,0);
  const [left,right]=splitBoosters(model.scene.getObjectByName('polySur157')!);
  const dropLeft=fallingPart(scene,left,-1),dropRight=fallingPart(scene,right,1);
  let extended=false, diving=false;
  const tide = tidalField();
  model.scene.traverse(part => {
    if (!(part instanceof Mesh)) return;
    for (const material of [part.material].flat()) {
      tide.apply(material);
      if (material.name==='shuttlesrbsande6') material.color.set(0xc16930);
      else if (/^(blinn[346]SG|lambert(9|18|20)SG)$/.test(material.name)) material.color.set(0x253344);
      else if (/^(blinn1SG|lambert5SG|anisotropic1SG)$/.test(material.name)) material.color.set(0x0c1b2f);
      else material.color.set(0xd2d9df);
    }
  });

  model.scene.add(main.jets,boosters.jets);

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
    // Make room above the nose, maintaining the original model scale and
    // anchor. The staging viewport extends in the opposite direction.
    if (!diving && capture > 0) {
      diving = true;
      camera.top = 96;
      camera.updateProjectionMatrix();
      renderer.setSize(360,864,false);
      renderer.domElement.style.height = '327.6%';
      renderer.domElement.style.top = '-167.6%';
    }
    tide.update(capture,pose.targetX,pose.targetY);
    const distance=32-camera.bottom;
    dropLeft(release,distance);
    dropRight(release,distance*.96);
    dropTank(separation,distance);
    const clearance=ease(separation,.22,.76);
    model.scene.position.set(0,-1.25*clearance,-7.8-4*clearance);
    // Pitch into an unpowered glide once the external tank is clear.
    // The final capture takes over again near the event horizon.
    const glide = Math.max(ease(p,.24,.45),turn*.78)*clearance*(1-capture);
    const pitch = .13+.49*glide + .024*load*Math.cos(t*23);
    const axial = .16*ease(p,.32,.48) + bank*(.014-.008*glide) - .38*glide + .76*Math.sin(pose.turn*Math.PI);
    pivot.rotation.set(pitch, axial+roll+(pose.wing ?? 0), pose.turn*Math.PI, 'ZXY');
    pivot.scale.setScalar(1+clearance*.37);
    pivot.position.set(0, load*(.45*Math.sin(t*27)+.18*Math.sin(t*46)),0);
    const power = still || turn || separation || pose.stall ? 0 : pose.enginePower ?? 0;
    main.fire(power, 17 + load*1.8*Math.sin(t*39));
    boosters.fire(release ? 0 : power*(1-ease(p,.097,.12)), 22 + load*1.6*Math.cos(t*31));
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
        (!next.capture || (pose.targetX===next.targetX && pose.targetY===next.targetY)) &&
        pose.stall?.pitch===next.stall?.pitch && pose.stall?.roll===next.stall?.roll &&
        pose.bank===next.bank && pose.wing===next.wing && next.still===pose.still && pose.turn===next.turn &&
        pose.enginePower===next.enginePower && pose.release===next.release && pose.separation===next.separation) return;
    energy = Math.min(1,energy+delta*38);
    pose=next;
    // The host is moving this frame. A deferred render would aim at the
    // previous frame's centre during the fastest part of the plunge.
    if (next.capture > 0) {
      cancelAnimationFrame(frame);
      draw(performance.now());
    } else if (!frame) frame=requestAnimationFrame(draw);
  };
}
