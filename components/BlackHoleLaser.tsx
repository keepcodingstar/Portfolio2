'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import * as THREE from 'three';

/**
 * BlackHoleLaser — the LaserFlow light, bent into a ring around a dark circle.
 *
 * Reuses LaserFlow's shader machinery (sRGB tone `g`, hash `h21`, value noise,
 * `fbm2`) but works in POLAR space: the glow lives in a band at a fixed radius,
 * so the beam's flowing wisps travel *around* the circle instead of up a line.
 * Inside that band sits a crisp black event horizon; a hot white photon ring
 * hugs its edge. The result reads as an accretion disk of laser-light wrapped
 * around a black hole. Adapts pixel ratio to hold framerate; pauses off-screen.
 */

const VERT = `
precision highp float;
attribute vec3 position;
void main(){ gl_Position = vec4(position, 1.0); }
`;

const FRAG = `
precision highp float;
precision highp int;

uniform float iTime;
uniform sampler2D uStars;
uniform bool uLensStars;
uniform vec3  iResolution;
uniform vec3  uColor;
uniform float uFade;
uniform float uFlowTime;
uniform float uFogTime;
uniform float uRingRadius;     // ring radius, fraction of screen height
uniform float uThickness;      // ring band thickness
uniform float uZoom;           // camera focal length — lower = wider FOV = smaller subject
uniform float uWispIntensity;  // overall brightness of the light
uniform float uFlowSpeed;      // how fast the wisps travel around the ring
uniform float uFogIntensity;   // soft glow/haze around the ring

#define PI 3.14159265359
#define TWO_PI 6.28318530718
#define FOG_OCTAVES 4

// --- LaserFlow building blocks (reused) ---
float g(float x){ return x<=0.00031308 ? 12.92*x : 1.055*pow(x,1.0/2.4)-0.055; }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+34.123); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1));
  vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
}
float fbm2(vec2 p){
  float v=0.0,amp=0.6; mat2 m=mat2(0.86,0.5,-0.5,0.86);
  for(int i=0;i<FOG_OCTAVES;++i){ v+=amp*vnoise(p); p=m*p*2.03+17.1; amp*=0.52; }
  return v;
}

// World-space geometry (units of the Schwarzschild radius).
#define RS       1.0     // event horizon / photon capture radius
#define DISK_IN  2.6     // accretion-disk inner edge
#define DISK_OUT 9.0     // accretion-disk outer edge
#define STEPS    180     // ray-integration steps

// Emission of the accretion disk at a world-space hit point on the y=0 plane.
// White-hot inner edge -> laser-color mid -> dark-red rim, dragged into
// tangential streaks, with relativistic Doppler beaming toward the camera.
vec3 diskColor(vec3 hit, vec3 ro, float flow){
  float rr  = length(hit.xz);
  float t   = clamp((rr - DISK_IN)/(DISK_OUT - DISK_IN), 0.0, 1.0); // 0 inner..1 outer
  float ang = atan(hit.z, hit.x);

  // tangential streaks: high angular frequency, low radial -> stretched wisps
  float a   = ang/TWO_PI;
  // Long tangential filaments. Threshold the noise with smoothstep so the
  // troughs fall to pure black: that opens visible dark gaps *between* the
  // light streaks (the separated-rays look of the Gargantua disk) instead of
  // smearing everything into one solid glowing band.
  float n1  = fbm2(vec2(a*18.0 - flow,       rr*0.9 + flow*0.2));
  float n2  = fbm2(vec2(a*40.0 + 5.0 - flow*0.7, rr*0.6));
  float fil = smoothstep(0.34, 0.92, n1) + 0.45 * smoothstep(0.50, 1.0, n2);

  float heat = pow(1.0 - t, 2.0);                               // hottest inside
  float edge = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.74, 1.0, t));
  // Near-zero floor so the inter-streak gaps stay genuinely dark; the filament
  // gain carries the brightness instead of a constant fill.
  float bright = edge * (0.015 + 1.6*fil) * (0.4 + 2.3*heat);

  // Interstellar/Gargantua palette: white-hot inner, warm amber-gold mid,
  // dusty brown outer rim.
  vec3 hot  = vec3(1.35, 1.22, 1.05);
  vec3 mid  = uColor;
  vec3 cool = uColor * vec3(0.46, 0.30, 0.16);
  vec3 col  = mix(hot, mid,  smoothstep(0.0, 0.28, t));
  col       = mix(col, cool, smoothstep(0.42, 1.0, t));

  // relativistic Doppler beaming — orbital velocity tangential to the ring,
  // faster toward the inner edge. Nolan dialed the blue-shift right down to keep
  // the disk reading gold, so we only beam the brightness, barely the hue.
  vec3  vdir  = normalize(vec3(-hit.z, 0.0, hit.x));
  vec3  toCam = normalize(ro - hit);
  float beta  = 0.46 * sqrt(DISK_IN/max(rr, DISK_IN));
  float mu    = dot(vdir, toCam);
  col *= pow(1.0/(1.0 - beta*mu), 3.2);
  col += col * vec3(0.03,0.05,0.10) * max(mu, 0.0);   // faint blue-shift, approaching side

  return col * bright;
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - 0.5*iResolution.xy)/iResolution.y;

  float flow = uFlowTime * uFlowSpeed;

  // camera: near edge-on, looking at the hole (smaller elev = more edge-on)
  float elev = 0.17;
  float D    = 23.0;
  vec3 ro  = vec3(0.0, sin(elev)*D, -cos(elev)*D);
  vec3 fwd = normalize(-ro);
  vec3 rgt = normalize(cross(fwd, vec3(0.0,1.0,0.0)));
  vec3 up  = cross(rgt, fwd);
  vec3 rd  = normalize(fwd*uZoom + uv.x*rgt + uv.y*up);

  // integrate a light ray, bending it around the hole (GR geodesic term).
  vec3 pos = ro;
  vec3 dir = rd;
  vec3 hvec = cross(pos, dir);
  float h2 = dot(hvec, hvec);          // conserved angular momentum
  float dt = 0.185;

  vec3 disk = vec3(0.0);
  float captured = 0.0;
  float rmin = 1e9;                               // closest approach to the hole

  for(int i=0;i<STEPS;++i){
    float r2  = dot(pos, pos);
    vec3  acc = -1.5 * h2 * pos / pow(r2, 2.5);   // light-bending acceleration
    vec3  prev = pos;
    dir += acc*dt;
    pos += dir*dt;

    float r = length(pos);
    rmin = min(rmin, r);
    if(r < RS){ captured = 1.0; break; }          // swallowed by the hole

    // disk-plane crossing -> emissive gas (multiple crossings = lensed arcs)
    if(prev.y*pos.y < 0.0){
      float f   = prev.y/(prev.y - pos.y);
      vec3  hit = mix(prev, pos, f);
      float rr  = length(hit.xz);
      if(rr > DISK_IN && rr < DISK_OUT) disk += diskColor(hit, ro, flow);
    }

    if(r > 30.0 && dot(pos, dir) > 0.0) break;     // escaped to infinity
  }

  vec3 col = disk;

  // Photon ring: light that grazed the photon sphere (~1.5 RS) and escaped wraps
  // the shadow in a thin, hot halo — the bright rim hugging the black sphere and
  // arcing over its top, the signature of the Gargantua look.
  // Narrow window -> a thin photon rim that hugs the shadow instead of a wide
  // halo blooming over it, so the dark event horizon reads as a prominent
  // circle (and stays visible behind the bottom of the ring).
  float photon = (captured > 0.5) ? 0.0 : (1.0 - smoothstep(0.0, 0.28, abs(rmin - 1.5)));
  col += vec3(1.20, 1.08, 0.96) * photon * photon * 3.0;

  col *= uWispIntensity * 0.105;
  col  = vec3(g(col.r), g(col.g), g(col.b));
  col *= uFade;

  // alpha: the disk + photon-ring glow composite over the page, and the captured
  // shadow renders as a SOLID black sphere (opaque, no stars showing through) so
  // the event horizon reads like the Interstellar still.
  float lum = max(col.r, max(col.g, col.b));
  float aGlow = clamp(lum * (0.85 + 0.6 * uFogIntensity), 0.0, 1.0);
  float a   = clamp(max(aGlow, captured * uFade), 0.0, 1.0);
  // Sample the same background stars through a thin gravitational lens.
  // The radial mapping stretches them tangentially close to the shadow.
  // Keep the disk emission and captured rays untouched.
  if (uLensStars && captured < .5 && a < 1.) {
    float r = length(uv);
    float weight = 1. - smoothstep(.235, .40, r);
    vec2 source = uv * (1. - weight * .197 * .197 / max(.001, r*r));
    vec2 tile = source * iResolution.y / (iResolution.z * vec2(840.,630.)) + vec2(.33,.64);
    float star = texture2D(uStars, tile).a * weight * .84;
    float lens = (1.-a) * weight;
    vec3 light = vec3(.018,.027,.058) + vec3(.84,.91,1.) * star;
    col = (col*a + lens*light) / max(.0001, a+lens);
    a += lens;
  }
  // Lens bloom in screen space. A narrow hot rim spills into a much
  // wider, dimmer halo. The centre stays opaque even under the glare.
  if (uLensStars) {
    float radius = length(uv);
    float edge = abs(radius-.185);
    float halo = .39*exp(-edge*edge*73.) + .32*exp(-edge*edge*620.);
    float diskGlow = exp(-pow(abs(uv.y+.026)*18.,2.)-uv.x*uv.x*12.);
    vec2 knot = uv-vec2(.173,-.027);
    float glint = exp(-dot(knot,knot)*147.);
    float bloom = (halo + .28*diskGlow + .42*glint) * uFade;
    vec3 spill = mix(vec3(.96,.62,.44),vec3(1.,.91,.81),min(1.,bloom));
    vec3 emitted = min(vec3(1.),col) * a;
    vec3 lit = emitted + (1.-emitted) * spill * (1.-exp(-bloom));
    a = max(a,max(lit.r,max(lit.g,lit.b)));
    col = lit / max(.0001,a);
  }
  gl_FragColor = vec4(col, a);
}
`;

export interface BlackHoleLaserProps {
  className?: string;
  style?: CSSProperties;
  dpr?: number;
  frozen?: boolean;
  lensStars?: boolean;
  /** Ring (accretion disk) color — the laser hue. */
  color?: string;
  /** Ring radius as a fraction of screen height. */
  ringRadius?: number;
  /** Thickness of the glowing band. */
  thickness?: number;
  /** Overall brightness of the light. */
  wispIntensity?: number;
  /** How fast the wisps travel around the ring. */
  flowSpeed?: number;
  /** Soft glow/haze around the ring. */
  fogIntensity?: number;
  /** Camera focal length — lower zooms out (smaller hole + more margin). Default 2.7. */
  zoom?: number;
}

const hexToVec3 = (hex: string): [number, number, number] => {
  let c = hex.trim();
  if (c[0] === '#') c = c.slice(1);
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const n = parseInt(c, 16) || 0xffffff;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const BlackHoleLaser = ({
  className,
  style,
  dpr,
  frozen = false,
  lensStars = false,
  color = '#ff7a1a',
  ringRadius = 0.26,
  thickness = 0.05,
  wispIntensity = 5.0,
  flowSpeed = 1.0,
  fogIntensity = 1.0,
  zoom = 2.7,
}: BlackHoleLaserProps) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const uniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const dprRef = useRef(1);
  const pausedRef = useRef(false);
  const inViewRef = useRef(true);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Leave the static ring visible on devices without WebGL2.
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,                 // composite over the starfield — no black box
        premultipliedAlpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch { return; }
    // Fixed pixel ratio, chosen once. We deliberately do NOT scale this at
    // runtime: reallocating the backing store flashes the canvas for a frame,
    // and a settling up/down ramp reads as repeated startup flicker.
    dprRef.current = Math.min(dpr ?? (window.devicePixelRatio || 1), 1.75);
    renderer.setPixelRatio(dprRef.current);
    renderer.setClearColor(0x000000, 0);
    renderer.debug.checkShaderErrors = false; // the log read stalls the GPU
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

    const [cr, cg, cb] = hexToVec3(color);
    const stars = lensStars ? new THREE.TextureLoader().load('/journey/stars.svg') : null;
    if (stars) stars.wrapS = stars.wrapT = THREE.RepeatWrapping;
    const uniforms = {
      uStars: { value: stars },
      uLensStars: { value: lensStars },
      iTime: { value: 0 },
      iResolution: { value: new THREE.Vector3(1, 1, 1) },
      uColor: { value: new THREE.Vector3(cr, cg, cb) },
      uFade: { value: 1 },
      uFlowTime: { value: 0 },
      uFogTime: { value: 0 },
      uRingRadius: { value: ringRadius },
      uThickness: { value: thickness },
      uWispIntensity: { value: wispIntensity },
      uFlowSpeed: { value: flowSpeed },
      uFogIntensity: { value: fogIntensity },
      uZoom: { value: zoom },
    };
    uniformsRef.current = uniforms;

    const material = new THREE.RawShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const setSize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      const pr = dprRef.current;
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      uniforms.iResolution.value.set(w * pr, h * pr, pr);
    };
    setSize();
    renderer.render(scene, camera); // guarantee a first painted frame immediately

    let resizeRaf = 0;
    const onResize = () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        setSize();
        if (frozen) renderer.render(scene, camera);
      });
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    const io = new IntersectionObserver(
      e => { inViewRef.current = e[0]?.isIntersecting ?? true; },
      { threshold: 0 }
    );
    io.observe(mount);

    const onVis = () => { pausedRef.current = document.hidden; };
    document.addEventListener('visibilitychange', onVis, { passive: true });

    const clock = new THREE.Clock();
    let fade = 1;
    let raf = 0;
    // The disk is a slow ambient swirl, so re-raymarching it at the full display
    // rate is wasted work. Cap the heavy shader at ~30fps: real elapsed time still
    // drives the motion (so its speed is unchanged) — we just draw half as many
    // frames, roughly halving GPU cost with no visible change at this flow speed.
    // Scrolling stays smooth regardless; the compositor moves the last frame.
    const minFrameMs = 1000 / 30;
    let lastDraw = -Infinity;

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      if (pausedRef.current || !inViewRef.current) return;
      if (now - lastDraw < minFrameMs) return;
      lastDraw = now;

      const dt = clock.getDelta();
      uniforms.iTime.value = clock.elapsedTime;

      const cdt = Math.min(0.05, Math.max(0.001, dt));
      if (!reduceMotion) {
        uniforms.uFlowTime.value += cdt;
        uniforms.uFogTime.value += cdt;
      }
      fade = Math.min(1, fade + cdt / 1.0);
      uniforms.uFade.value = fade;

      renderer.render(scene, camera);
    };
    if (!frozen) raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      stars?.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (mount.contains(canvas)) mount.removeChild(canvas);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dpr, frozen, lensStars]);

  useEffect(() => {
    const u = uniformsRef.current;
    if (!u) return;
    const [cr, cg, cb] = hexToVec3(color);
    (u.uColor.value as THREE.Vector3).set(cr, cg, cb);
    u.uRingRadius.value = ringRadius;
    u.uThickness.value = thickness;
    u.uWispIntensity.value = wispIntensity;
    u.uFlowSpeed.value = flowSpeed;
    u.uFogIntensity.value = fogIntensity;
    u.uZoom.value = zoom;
  }, [color, ringRadius, thickness, wispIntensity, flowSpeed, fogIntensity, zoom]);

  return (
    <div
      ref={mountRef}
      className={className}
      style={{ width: '100%', height: '100%', position: 'relative', ...style }}
    />
  );
};

export default BlackHoleLaser;
