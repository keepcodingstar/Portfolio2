import { gsap } from 'gsap';
import * as THREE from 'three';
import { fallView, liveHole, type HoleView } from './blackHoleView';

const FALL_SECONDS = 6.8;

/**
 * runWarp — the "reality torn into the black hole" transition.
 *
 * Instead of CSS-transforming the live page (which just spins a rectangle), we
 * use a prepared apex image as a texture and feed it to a WebGL shader that
 * actually distorts those pixels: a swirling vortex + radial in-fall toward the
 * hole point with chromatic-aberration fringing. Above it the live black hole's
 * camera flies over the disc and into the hole (see blackHoleView.ts), then we
 * fade to black and navigate.
 *
 * holeX / holeY are the hole's centre in viewport (CSS-px) coordinates; they may
 * be negative when the hole bleeds above the top edge, which is fine — the
 * vortex simply converges on a point above the fold.
 *
 * PRE-BAKED SOURCE: the visitor is always at the apex when the warp fires, so
 * the "before" view is essentially the same for every user. If a pre-baked JPG
 * exists at PREBAKED_SOURCE, we load it as the shader texture — instant, no DOM
 * capture cost. Portrait viewports use a separate mobile image. If a matching
 * image is missing, a short fade still completes the navigation. Live capture
 * is intentionally kept out of the interaction: cloning the full homepage can
 * block the main thread and prevent even timeout fallbacks from running.
 * Bake by taking a screenshot of the apex view (Space zone from the top, hazard
 * tape visible) and saving it to /public/warp/source.jpg (~1920×1080, q=80).
 * Bake with the BlackHoleLaser HIDDEN — the real hole is pinned on top of the
 * shader during the warp, so the source texture should be black-hole-less.
 */

const PREBAKED_SOURCE = '/warp/source.jpg';
const PREBAKED_MOBILE_SOURCE = '/warp/source-mobile.jpg';

/**
 * Warm the pre-baked warp source in the browser cache. Called from the apex on
 * mount so that by the time the visitor presses the barricade the image is
 * ready to hand off to the shader with zero fetch cost. Silent on 404 — the
 * runtime path falls back to a short fade if the file is missing.
 */
export function preloadWarpSource(): void {
  if (typeof window === 'undefined') return;
  const img = new window.Image();
  img.decoding = 'async';
  img.src = window.innerWidth < window.innerHeight ? PREBAKED_MOBILE_SOURCE : PREBAKED_SOURCE;
}

async function loadPrebaked(viewportAspect: number): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.decoding = 'async';
    img.onload = () => {
      const baked = img.naturalWidth / img.naturalHeight;
      // discard if the baked aspect is far from the current viewport — stretching
      // a 16:9 desktop bake across a portrait phone would read wrong.
      if (!baked || Math.abs(baked - viewportAspect) > 0.5) resolve(null);
      else resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = viewportAspect < 1 ? PREBAKED_MOBILE_SOURCE : PREBAKED_SOURCE;
  });
}

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;
varying vec2 vUv;

uniform sampler2D uTex;
uniform float uProgress;
uniform vec2  uHole;     // hole centre in UV (y already GL-flipped)
uniform float uAspect;   // viewport w/h

// The real BlackHoleLaser floats above this shader. This is the page falling
// into it: every pixel asks where it was before the hole got hold of it. A
// power of the distance drops evenly with time, so what is close goes first,
// what is far follows. A power below 1 also shrinks everything all the way in;
// it shrinks less towards the hole than across, which leaves the stretch.
void main() {
  vec2 uv = vUv;

  // aspect-corrected vector from the hole, so the swirl + stretch stay circular
  vec2 d = uv - uHole;
  d.x *= uAspect;
  float r   = length(d);
  float ang = atan(d.y, d.x);

  float p = uProgress;

  float fallen = 1.5 * p * (0.25 + 0.75*p);
  vec3 col = vec3(0.0);
  float total = 0.0;
  // Blur along the path: the same pixel at a few moments just before this one.
  const int SAMPLES = 14;
  for (int i = 0; i < SAMPLES; i++) {
    float t = float(i) / float(SAMPLES - 1);
    float q = fallen * (1.0 - 0.10*t);
    float from = pow(pow(r, 0.6) + q, 1.0/0.6);
    // Turned the way the disc spins, more the deeper it has fallen.
    float a = ang - 0.75 * log(from / max(r, 0.02)) * smoothstep(0.0, 0.25, p);
    vec2 sd = from * vec2(cos(a), sin(a));
    sd.x /= uAspect;
    vec2 suv = uHole + sd;
    // Past the picture there is only black sky, and its edge must not show.
    vec2 edge = min(suv, 1.0 - suv);
    float inside = smoothstep(-0.001, 0.12 * smoothstep(0.0, 0.2, p), min(edge.x, edge.y));
    float w = 1.0 - 0.6*t;
    col += texture2D(uTex, clamp(suv, 0.0, 1.0)).rgb * inside * w;
    total += w;
  }
  col /= total;

  // Falling light reddens and dims before it is gone.
  float deep = smoothstep(0.55, 0.16, r) * smoothstep(0.02, 0.3, p);
  col *= mix(vec3(1.0), vec3(0.95, 0.42, 0.16), deep);
  col *= mix(1.0, smoothstep(0.05, 0.20, r), smoothstep(0.02, 0.3, p));
  col *= 1.0 - smoothstep(0.85, 1.0, p);

  gl_FragColor = vec4(col, 1.0);
}
`;

export async function runWarp(holeX: number, holeY: number, destination = '/ai-engineer'): Promise<void> {
  const html = document.documentElement;
  if (html.dataset.warping) return; // one-way trip; ignore repeat presses
  html.dataset.warping = '1';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = window.innerWidth;
  const H = window.innerHeight;

  // Black veil over <html> (outside <body>) so the body's own state never
  // affects it. It holds solid black right up to navigation.
  const veil = document.createElement('div');
  veil.dataset.warpVeil = '1';
  veil.style.cssText =
    'position:fixed;inset:0;background:#000;opacity:0;z-index:2147483647;pointer-events:none';
  html.appendChild(veil);

  let navigationTimeout = 0;
  const navigate = () => {
    window.clearTimeout(navigationTimeout);
    window.location.assign(destination);
  };
  navigationTimeout = window.setTimeout(navigate, 13000);
  let restoreStage = () => {};
  // A browser Back traversal can restore the previous document from its cache.
  // Remove the departure veil and restore the black hole when that happens.
  window.addEventListener('pageshow', () => {
    window.clearTimeout(navigationTimeout);
    veil.remove();
    html.querySelector('[data-warp-overlay]')?.remove();
    restoreStage();
    delete html.dataset.warping;
  }, { once: true });

  const fadeAndNavigate = (duration: number) =>
    gsap
      .timeline({ onComplete: navigate })
      .to(veil, { opacity: 1, duration, ease: 'power2.in' })
      .to({}, { duration: 0.25 });

  if (reduce) {
    navigate();
    return;
  }

  // Pre-baked viewport imagery avoids blocking navigation on a live DOM clone.
  let sourceTimeout = 0;
  const source = await Promise.race([
    loadPrebaked(W / H),
    new Promise<null>(resolve => { sourceTimeout = window.setTimeout(() => resolve(null), 1800); }),
  ]);
  window.clearTimeout(sourceTimeout);

  if (!source) {
    // No matching source image — still give a clean fade-out.
    fadeAndNavigate(0.5);
    return;
  }

  // The live black hole takes over the whole screen, above the page snapshot,
  // and its camera flies in. Its first frame matches the page exactly. It moves
  // out to <html> because its section is its own stacking context.
  const skyBox = document.querySelector<HTMLElement>('.bh-sky');
  const live = liveHole.current;
  let fall: ((t: number) => HoleView) | undefined;
  if (skyBox && live) {
    const box = skyBox.getBoundingClientRect();
    const rest = live.rest();
    const start = { ...rest, x: rest.x + box.left, y: rest.y + box.top };
    const originalStyle = skyBox.getAttribute('style');
    const home = document.createComment('black hole');
    skyBox.before(home);
    html.appendChild(skyBox);
    skyBox.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;transform:none;pointer-events:none;z-index:2147483646';
    restoreStage = () => {
      if (originalStyle === null) skyBox.removeAttribute('style');
      else skyBox.setAttribute('style', originalStyle);
      home.replaceWith(skyBox);
      live.setView(null);
    };
    fall = t => {
      const view = fallView(start, t, W, H);
      live.setView(view);
      return view;
    };
    fall(0);
  }

  const overlay = document.createElement('div');
  overlay.dataset.warpOverlay = '1';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2147483645;pointer-events:none';
  html.appendChild(overlay);

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'width:100%;height:100%;display:block';
  overlay.appendChild(canvas);

  // Upload the prepared image to the shader texture on the first render.
  const tex = new THREE.Texture(source);
  // No colour conversion: the shader writes the image's own values straight out.
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  const uniforms: Record<string, THREE.IUniform> = {
    uTex: { value: tex },
    uProgress: { value: 0 },
    uHole: { value: new THREE.Vector2(holeX / W, 1 - holeY / H) }, // GL-flip Y
    uAspect: { value: W / H },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);

  const draw = () => renderer.render(scene, camera);
  draw();

  const cleanup = () => {
    tex.dispose();
    material.dispose();
    quad.geometry.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  const finish = () => {
    gsap
      .timeline({ onComplete: () => {
        // The home page opens out of the same black (html.from-hole in globals.css).
        if (destination === '/') try { sessionStorage.setItem('from-hole', '1'); } catch { /* It just appears. */ }
        cleanup();
        navigate();
      } })
      .to(veil, { opacity: 1, duration: fall ? 0.01 : 0.28, ease: 'power2.in' })
      .to({}, { duration: 1 }); // hold on black for a beat before the reload
  };

  // The page streams into the hole while the camera sets off after it.
  gsap.to(uniforms.uProgress, {
    value: 1,
    duration: 2.5,
    ease: 'none', // the fall speeds up by itself
    onUpdate: draw,
    onComplete: fall ? undefined : finish,
  });
  if (fall) {
    const flight = { t: 0 };
    gsap.to(flight, {
      t: 1,
      duration: FALL_SECONDS,
      ease: 'none',
      onUpdate: () => {
        const view = fall(flight.t);
        uniforms.uHole.value.set(view.x / W, 1 - view.y / H);
      },
      onComplete: finish,
    });
  }
}

// Reuse the portfolio's radial collapse without its old reload or white flash.
// The fixed apex has two local captures, so no live full-page capture is needed.
export function playCrossing(canvas: HTMLCanvasElement) {
  const phone = innerWidth <= 1024;
  const source = new Image();
  source.src = phone ? '/journey/apex-phone.jpg' : '/journey/apex.jpg';
  let stopped=false;
  let release: (()=>void)|undefined;
  source.decode().then(()=>{
    if(stopped)return;
    const renderer=new THREE.WebGLRenderer({ canvas, alpha:true, antialias:false });
    renderer.setSize(innerWidth,innerHeight,false);
    const scene=new THREE.Scene();
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const tex=new THREE.Texture(source);
    tex.minFilter=THREE.LinearFilter;
    tex.needsUpdate=true;
    const progress={value:0};
    const material=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,uniforms:{
      uTex:{value:tex},uProgress:progress,uHole:{value:new THREE.Vector2(.5,phone?.88:.904)},
      uAspect:{value:innerWidth/innerHeight},
    }});
    const geometry=new THREE.PlaneGeometry(2,2);
    scene.add(new THREE.Mesh(geometry,material));
    const tween=gsap.to(progress,{value:1,duration:1.32,ease:'power2.in',onUpdate:()=>renderer.render(scene,camera)});
    release=()=>{tween.kill();tex.dispose();geometry.dispose();material.dispose();renderer.dispose();};
  }).catch(()=>{/* The intro fades to black without distortion on unsupported devices. */});
  return ()=>{stopped=true;release?.();};
}
