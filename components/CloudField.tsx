'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { Clouds, Cloud } from '@react-three/drei';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * The hero's clouds. They belong to the PAGE, not the preloader.
 *
 * The intro (<Preloader/>) is just the counting number over a faint haze; these
 * clouds are VISIBLE behind it the whole count, a soft full cover. The moment the
 * count lands the intro fires `preloader:done`; this layer catches that and
 * SCATTERS: the full cloud cover bursts apart — sliding left and right (the
 * centre opens first, the edges last) — and settles into the resting bank,
 * clearing the centre so the hero photo + headline read. Then it STAYS; nothing
 * unmounts. On scroll the whole bank parallaxes off, so it reads as a hero
 * feature, not a fixed overlay.
 *
 * The render window (canvas) is fixed to the viewport, but the cloud *world*
 * inside it is anchored to the document by scroll: a parallax value `p` runs 0
 * at the sky (where you land) → 1 at the work zone, negative as you rise into
 * space. The whole bank translates with `p`. Opacity rides the --sky-o envelope
 * (faint in space, gone by the ground). Reduced motion = appear instantly, no
 * shift, no idle drift.
 */

// the cloud world scrolls 1:1 with the page (same speed as the hero bg, no
// parallax lag). VIEW_WORLD_H is the world height the camera sees at the cloud
// plane (z≈0): 2 · camZ · tan(fov/2) with camZ=14, fov=56°. Dividing by the
// viewport height in px converts a scroll delta straight into a world shift.
const VIEW_WORLD_H = 2 * 14 * Math.tan((56 * Math.PI) / 180 / 2);

// Two bands. The FLOOR (top:false) sits beneath the subject and SETTLES DOWN on
// the part. The UPPER band (top:true) sits high and PARTS SIDEWAYS only (left/
// right, never down). Centre stays clear so the subject + headline read. Cool-
// grey tints; [x,y,z] world units, 0 ≈ sky altitude.
// QUANTITY trimmed for perf (was 7): volumetric clouds are fill-rate bound, so
// each overlapping translucent cloud is real overdraw cost every frame. Kept a
// left/centre/right FLOOR + the two parting side wisps — same positions, fewer
// of them. Drop more here first if it's still heavy.
// High banks share the original instanced cloud renderer, camera and light.
// X is relative to the visible width. The Z distance sets natural parallax.
const HIGH_BANKS = [
  { seed:22, x:-.52, y:11.4, z:1.3, scale:1.08, color:'#e2edff', op:.57 },
  { seed:51, x:.44, y:10.4, z:2.1, scale:1.10, color:'#e1ecf9', op:.64 },
  { seed:83, x:-.31, y:14.4, z:-4, scale:.92, color:'#c1d7f1', op:.48 },
  { seed:39, x:.65, y:18.8, z:-5, scale:1.24, color:'#d9e9fc', op:.48 },
  { seed:99, x:-.63, y:23.5, z:-6, scale:1, color:'#d9e1f5', op:.40 },
  { seed:81, x:.02, y:15.4, z:-7, scale:.69, color:'#c0d5e8', op:.33 },
];
const BANK = [
  // cloud FLOOR — low across the bottom (frames the subject, doesn't bury it);
  // these settle straight DOWN
  { seed: 11, pos: [-8.0, -6.9, -0.4], scale: 1.02, color: '#bccbe2', op: 0.46, top: false },
  { seed: 9, pos: [0.8, -7.7, 0.2], scale: 1.34, color: '#cdd9ea', op: 0.48, top: false },
  { seed: 6, pos: [8.6, -6.8, -1.3], scale: 0.92, color: '#b6c6de', op: 0.44, top: false },
  // UPPER band — high in the frame; these only slide LEFT/RIGHT to the edges
  { seed: 14, pos: [-8.2, 3.2, -1.2], scale: 1.18, color: '#c8d5e8', op: 0.42, top: true },
  { seed: 17, pos: [8.2, 3.0, -1.5], scale: 1.18, color: '#c8d5e8', op: 0.42, top: true },
] as const;

// Continue the hero floor down the work deck. x is a fraction of the camera
// width so wisps still reach the margins on portrait screens.
const WORK_EDGE = [
  { seed: 31, x: -.51, y: -12.4, z: -1.8, scale: .89, op: .42 },
  { seed: 37, x: .47, y: -14.5, z: -.8, scale: .94, op: .45 },
  { seed: 41, x: -.21, y: -17, z: -4, scale: .68, op: .24 },
  { seed: 43, x: -.49, y: -21, z: .3, scale: .87, op: .4 },
  { seed: 47, x: .53, y: -24, z: -2.4, scale: .86, op: .4 },
  { seed: 53, x: -.53, y: -29, z: -2.6, scale: .9, op: .38 },
  { seed: 59, x: .48, y: -32, z: -.5, scale: .78, op: .4 },
  { seed: 61, x: -.46, y: -37, z: -.8, scale: .8, op: .34 },
  { seed: 67, x: .52, y: -41, z: -2.3, scale: .94, op: .42 },
  { seed: 71, x: -.5, y: -46, z: -1.3, scale: .91, op: .4 },
  { seed: 75, x: .47, y: -51, z: -1, scale: .82, op: .32 },
  { seed: 79, x: -.42, y: -56, z: -3, scale: .76, op: .31 },
] as const;

// curtain timing/shape. The clouds START already covering the screen (bunched
// toward the centre, lifted over the subject, pulled near the camera so they're
// big); on the signal each slides OUT to its resting place — a left/right part.
const CLOUD_SCALE = 1.5; // global size multiplier on every cloud (1 = original)
const SIDE_SPREAD = 1.2; // push resting clouds outward to the sides (×rest x, 1 = none)
// Include the centre-out stagger in the 450 ms reveal budget.
const PART_DURATION = 0.45;
const STAGGER_SPAN = 0.04;
const SETTLE_DUR = PART_DURATION - STAGGER_SPAN;
const COVER_X = 0.15; // start x = rest x × this — bunched near centre to cover
const COVER_LIFT = 7.0; // floor clouds start THIS far ABOVE rest — enough to cover
//                         the centre at the start, then settle straight DOWN to the
//                         low floor (upper clouds get no lift; see coverOffset)
const COVER_NEAR = 4.0; // start z nudge toward camera (bigger ⇒ fuller cover)

// the hero bank leaves frame at LESS than scroll speed, so the clouds linger a
// beat as you descend past the hero instead of snapping away the moment you
// scroll. 1 = locked to the page (old behaviour); lower = more lag, more linger.
const BANK_PARALLAX = 0.42;

// the widest resting cloud — used to normalise the centre-out stagger.
const MAX_ABS_X = Math.max(...BANK.map((c) => Math.abs(c.pos[0])));

const clamp01 = (p: number) => (p < 0 ? 0 : p > 1 ? 1 : p);
// Keep the scroll-driven climb independent from the opening motion.
const easeInOutCubic = (p: number) =>
  p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

// the COVER offset for a cloud resting at x=rx: how far it sits from rest while
// covering the screen. The big horizontal term slides it left/right on the part.
// FLOOR clouds also start +COVER_LIFT above rest (so they settle straight DOWN);
// UPPER (top) clouds get NO lift — they move left/right only, never down.
const coverOffset = (rx: number, top: boolean) =>
  [rx * COVER_X - rx, top ? 0 : COVER_LIFT, COVER_NEAR] as const;

function Sky({ animate, intro, entered }: { animate: boolean; intro: boolean; entered: boolean }) {
  const group = useRef<THREE.Group>(null);
  const high = useRef<THREE.Group>(null);
  const viewAspect = useThree(state=>state.size.width / state.size.height);
  // one ref per cloud — the curtain animates each cloud's local position from a
  // gathered "cover the centre" pose out to its resting place at the sides/bottom.
  const cloudRefs = useRef<(THREE.Group | null)[]>([]);
  const workGroup = useRef<THREE.Group>(null);
  const skyMid = useRef(0);
  const introStart = useRef<number | null>(null);
  const canvas = useThree((state) => state.gl.domElement);
  const positioned = useRef(false);
  // drei <Clouds> batches every cloud into one instanced mesh; when that mesh's
  // bounding sphere leaves the camera frustum the WHOLE batch is culled at once,
  // so the clouds pop out abruptly as they scroll off. Turn culling off (once the
  // scene graph exists) so they keep rendering just outside the frame and drift
  // away smoothly. Handful of clouds → the always-render cost is negligible.
  const culledOff = useRef(false);
  const getState = useThree((state) => state.get);
  // Far from the sky (deep in the story or the footer) no cloud is in frame.
  // Stop the full-screen render loop there; any scroll wakes it again.
  useEffect(() => {
    // Fiber resets its clock even when setting the same loop mode.
    const wake = () => {
      const state = getState();
      if (state.frameloop === 'never') state.setFrameloop('always');
    };
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
    return () => { window.removeEventListener('scroll', wake); window.removeEventListener('resize', wake); };
  }, [getState]);

  // px→world conversion uses the CANVAS height, not window.innerHeight: the
  // canvas is what the camera actually sees, and (fixed at 100lvh) it holds
  // still while mobile URL-bar show/hide wobbles innerHeight — re-deriving the
  // conversion from innerHeight made the whole cloud world jump mid-scroll.
  const viewH = useThree((s) => s.size.height);

  useIsomorphicLayoutEffect(() => {
    // useFrame runs BEFORE WebGL draws. Announce readiness after rendering so
    // the loader and route snapshot never reveal an empty canvas.
    const unsubscribe = addAfterEffect(() => {
      if (!positioned.current) return;
      unsubscribe();
      // If the safety deadline already lifted the cover, blend the late
      // canvas into the visible page instead of flashing a second curtain.
      const root = document.documentElement;
      if (animate && (!root.classList.contains('pl-cover') || root.classList.contains('pl-reveal'))) {
        canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PART_DURATION * 1000, easing: 'ease-in-out' });
      }
      window.dispatchEvent(new Event('clouds:ready'));
    });
    return unsubscribe;
  }, [canvas, animate]);

  useIsomorphicLayoutEffect(() => {
    const measure = () => {
      const sky = document.getElementById('zone-sky');
      skyMid.current = sky ? sky.offsetTop + sky.offsetHeight / 2 : 0;
    };
    // real resizes (orientation, desktop window) re-run this whole effect via
    // the viewH dep; the listener catches document reflows at a constant height
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [viewH]);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;

    if (!culledOff.current) {
      culledOff.current = true;
      group.current?.traverse((o) => { o.frustumCulled = false; });
      high.current?.traverse(o=>{o.frustumCulled=false;});
      workGroup.current?.traverse((o) => { o.frustumCulled = false; });
    }

    // The GROUP scrolls with the page, but at BANK_PARALLAX (<1) so the hero bank
    // lags slightly and lingers in frame on the descent rather than snapping off.
    // The per-cloud CURTAIN (cover → part) layers on each cloud's local pos.
    // Read the actual scroll position for this frame: the home anchor can move
    // in a parent layout effect before its scroll event has been dispatched.
    const p = (window.scrollY + viewH / 2 - skyMid.current) * (VIEW_WORLD_H / viewH);
    g.position.y = p * BANK_PARALLAX;
    g.visible = Math.abs(g.position.y) < VIEW_WORLD_H * 1.6;
    if (high.current) {
      const climb = Math.max(0,-p/VIEW_WORLD_H);
      high.current.visible=climb>0 && climb<3.6;
      high.current.position.y=p*.67+7*(1-easeInOutCubic(clamp01(climb/.6)));
      high.current.position.z=animate ? Math.min(climb,2)*.56 : 0;
      high.current.updateWorldMatrix(true,true);
    }

    // curtain: until `entered` fires every cloud sits in the COVER pose (full
    // screen); once it does, each slides OUT to rest — centre clouds first, edges
    // last — so the cover parts left/right. SPA returns skip the curtain while
    // retaining ambient drift; reduced motion also skips straight to rest.
    // The curtain and drift must survive a full offscreen pause and resume.
    const t = performance.now() / 1000;
    g.position.x = animate ? Math.sin(t / 16) * 0.5 : 0;
    if (intro && entered && animate && introStart.current === null) {
      // A late first draw joins the scene at rest.
      introStart.current = positioned.current ? t : t - PART_DURATION;
    }

    for (let i = 0; i < BANK.length; i++) {
      const node = cloudRefs.current[i];
      if (!node) continue;
      const rawX = BANK[i].pos[0];
      const rx = rawX * SIDE_SPREAD; // resting x, pushed out to the sides
      const ry = BANK[i].pos[1];
      const rz = BANK[i].pos[2];

      let e = 1; // 1 = at rest
      if (!intro || !animate) {
        e = 1;
      } else if (!entered || introStart.current === null) {
        e = 0; // covering the screen
      } else {
        // centre-out: clouds nearer the middle (small |rawX|) start parting first
        const delay = STAGGER_SPAN * (Math.abs(rawX) / MAX_ABS_X);
        // Smoothstep has half the peak speed of the old piecewise cubic.
        const progress = clamp01((t - introStart.current - delay) / SETTLE_DUR);
        e = progress * progress * (3 - 2 * progress);
      }

      const [ox, oy, oz] = coverOffset(rx, BANK[i].top);
      const k = 1 - e; // fraction of the cover offset still applied
      node.position.set(rx + ox * k, ry + oy * k, rz + oz * k);
    }

    if (workGroup.current) {
      workGroup.current.position.y = p * .56;
      workGroup.current.visible = p > -VIEW_WORLD_H && p < VIEW_WORLD_H * 9;
    }

    // Drei reads matrixWorld to build its cloud instances at frame priority 0.
    // Apply placement first, then refresh those matrices before the batch runs;
    // waiting for Three's render would draw the first batch at the origin.
    g.updateWorldMatrix(true, true);
    workGroup.current?.updateWorldMatrix(true, true);
    state.camera.updateWorldMatrix(true, false);

    positioned.current = true;
    const settled = !intro || !animate || (introStart.current !== null && t - introStart.current > PART_DURATION + 1);
    if (settled && !g.visible && !high.current?.visible && !workGroup.current?.visible) state.setFrameloop('never');
  }, -1);

  return (
    <>
      {/* a soft warm-white key (sunlight) lifts the crowns; a cool sky-blue
          fill shades the bellies — natural daylight cloud, no purple cast */}
      <ambientLight intensity={1.25} />
      <spotLight position={[10, 18, 14]} color="#fff4e8" decay={0} distance={120} penumbra={1} intensity={42} />
      <spotLight position={[-16, -8, 10]} color="#a9c8f0" angle={0.4} decay={0} penumbra={1} intensity={18} />

      <group ref={high}>
        <Clouds texture="/hero/cloud.png" material={THREE.MeshLambertMaterial} limit={90} range={90}>
          {HIGH_BANKS.map(c=><Cloud key={c.seed} seed={c.seed}
            position={[c.x*VIEW_WORLD_H*viewAspect,c.y,c.z]}
            scale={c.scale*Math.min(1.6,.9+viewAspect*.43)}
            segments={14} bounds={[3.4,1.6,1.9]} volume={4} color={c.color}
            opacity={c.op} growth={3} speed={animate?.08:0}/>)}
        </Clouds>
      </group>
      <group ref={group}>
        {/* self-hosted texture: drei's <Clouds> defaults to a third-party CDN
            (rawcdn.githack.com); a failed fetch there throws in three.js and takes
            the whole canvas (and the page) down to black. Serve it from /public so
            the hero never depends on an external asset. */}
        <Clouds texture="/hero/cloud.png" material={THREE.MeshLambertMaterial} limit={400} range={400}>
          {BANK.map((c, i) => (
            <Cloud
              key={c.seed}
              ref={(el: THREE.Group | null) => {
                cloudRefs.current[i] = el;
              }}
              seed={c.seed}
              position={[c.pos[0] * SIDE_SPREAD, c.pos[1], c.pos[2]]}
              scale={c.scale * CLOUD_SCALE}
              /* contained clusters — translucent so the headline + subject read
                 through the bank. segments kept low: this canvas renders every
                 frame (frameloop always), so each segment is a recurring cost. */
              segments={16}
              bounds={[3.6, 1.8, 1.5]}
              volume={4}
              color={c.color}
              opacity={c.op}
              growth={4}
              speed={animate ? 0.1 : 0}
            />
          ))}
        </Clouds>
      </group>

      {/* PROJECTS/WORK edge clouds — separate group + <Clouds> so this instanced
          mesh stays near its own origin and culls correctly as it scrolls in. */}
      <group ref={workGroup}>
        <Clouds texture="/hero/cloud.png" material={THREE.MeshLambertMaterial} limit={WORK_EDGE.length * 12}>
          {WORK_EDGE.map((c) => (
            <Cloud
              key={c.seed}
              seed={c.seed}
              position={[c.x * VIEW_WORLD_H * viewAspect, c.y, c.z]}
              scale={c.scale * CLOUD_SCALE * Math.min(1, .5 + viewAspect * .32)}
              segments={12}
              bounds={[3.2, 1.8, 1.5]}
              volume={4}
              color="#d4e4f9"
              opacity={c.op}
              growth={4}
              speed={animate ? 0.08 : 0}
            />
          ))}
        </Clouds>
      </group>
    </>
  );
}

export default function CloudField({ className }: { className?: string }) {
  const [animate, setAnimate] = useState(true);
  // Ambient motion is independent of the once-per-document opening curtain.
  const [intro, setIntro] = useState(false);
  // Clouds are fully drawn behind the intro cover. One cover fade reveals them;
  // `entered` only fires the SCATTER:
  // the cover bursts apart and settles into the resting bank when the preloader
  // clears. A skipped intro starts at rest instead of replaying that scatter.
  const [entered, setEntered] = useState(false);

  useIsomorphicLayoutEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shouldPlayIntro = !reduced && document.body.classList.contains('preloading');
    setAnimate(!reduced);
    setIntro(shouldPlayIntro);

    // Resolve the remount before paint. `entered` alone would start a new
    // scatter timeline, so `intro` explicitly keeps the bank in its rest pose.
    if (!shouldPlayIntro) {
      setEntered(true);
      return;
    }

    const enter = () => setEntered(true);
    window.addEventListener('preloader:done', enter);
    // safety net — never leave the clouds covering if the event is missed
    const fallback = window.setTimeout(enter, 7000);
    return () => {
      window.removeEventListener('preloader:done', enter);
      clearTimeout(fallback);
    };
  }, []);

  return (
    <div className={className} aria-hidden>
      <div
        style={{
          position: 'absolute',
          inset: 0,
        }}
      >
        <Canvas
          frameloop="always"
          /* lower DPR cap + no MSAA: soft volumetric clouds hide aliasing, so
             this roughly halves fragment work on retina with no visible loss.
             Capped at 1.25 (was 1.5) — the cloud is soft enough that the extra
             retina samples are pure cost. */
          dpr={[1, 1.25]}
          camera={{ position: [0, 0, 14], fov: 56 }}
          gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
          style={{ background: 'transparent' }}
        >
          <Sky animate={animate} intro={intro} entered={entered} />
        </Canvas>
      </div>
    </div>
  );
}
