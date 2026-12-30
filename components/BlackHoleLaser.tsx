'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import * as THREE from 'three';
import { DOWN, FINAL, NOISE, RESOLVE, TRACE, UP, VERT } from './blackHoleShaders';
import { drift, liveHole, REST, type HoleView } from './blackHoleView';

/**
 * A black hole with a glowing disc, drawn live. Each pixel follows a ray of
 * light as gravity bends it, which is what lifts the far side of the disc
 * into the arch over the hole. See blackHoleShaders.ts for the passes.
 *
 * It composites over the page, draws at 30fps, pauses off screen, and drops
 * its internal resolution by itself on a slow GPU.
 */
export interface BlackHoleLaserProps {
  className?: string;
  style?: CSSProperties;
  /** Resolution of the ray pass, relative to CSS px. */
  detail?: number;
  /** Selector of a sibling element that marks where the hole sits. */
  anchor?: string;
  /** Tint of the disc's amber. */
  color?: string;
  brightness?: number;
  flowSpeed?: number;
  /** Focal length: lower makes the hole smaller. */
  zoom?: number;
}

const GLOW_LEVELS = 5;
const NOISE_SIZE = 1024;

function halton(index: number, base: number) {
  let f = 1, r = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); }
  return r;
}

export const BlackHoleLaser = ({
  className,
  style,
  detail = 0.9,
  anchor,
  color = '#f0c886',
  brightness = 1,
  flowSpeed = 1,
  zoom = 2.7,
}: BlackHoleLaserProps) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Without WebGL2 the stage keeps its static CSS ring.
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false, alpha: true, depth: false, stencil: false, powerPreference: 'high-performance',
      });
    } catch { return; }
    renderer.autoClear = false;
    renderer.debug.checkShaderErrors = false; // the log read stalls the GPU
    const pageDpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pageDpr);
    const canvas = renderer.domElement;
    canvas.style.cssText = 'width:100%;height:100%;display:block';
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mesh = new THREE.Mesh(geometry);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const materials: THREE.RawShaderMaterial[] = [];
    const pass = <T extends Record<string, THREE.IUniform>>(fragmentShader: string, uniforms: T) => {
      const material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms,
        depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      });
      materials.push(material);
      return {
        uniforms,
        draw(target: THREE.WebGLRenderTarget | null) {
          mesh.material = material;
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
        },
      };
    };
    const target = (options: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...options,
    });
    const v2 = () => ({ value: new THREE.Vector2() });

    const noise = target({
      type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    });
    noise.setSize(NOISE_SIZE, NOISE_SIZE);
    noise.texture.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy()); // more costs a lot and looks the same
    pass(NOISE, { uSize: { value: NOISE_SIZE } }).draw(noise);

    const traced = target();
    const history = [target(), target()];
    const glow = Array.from({ length: GLOW_LEVELS }, () => target());
    const glowUp = Array.from({ length: GLOW_LEVELS - 1 }, () => target());

    const tint = new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);

    const trace = pass(TRACE, {
      uCenter: v2(), uScale: { value: 1 }, uRoll: v2(), uJitter: v2(),
      uEye: { value: new THREE.Vector3() }, uFocal: { value: zoom }, uLook: v2(),
      uTime: { value: 40 }, uGain: { value: 1 }, uReach: { value: 99 }, uLevel: { value: -REST.height },
      uPoint: { value: 1 }, uCrowd: { value: 1 },
      uTint: { value: new THREE.Vector3(tint.r, tint.g, tint.b) },
      uNoise: { value: noise.texture },
    });
    const resolve = pass(RESOLVE, { uNow: { value: traced.texture }, uPast: { value: history[0].texture }, uBlend: { value: 1 },
      uFirst: { value: 1 }, uSize: v2(), uJitter: trace.uniforms.uJitter });
    const down = pass(DOWN, { uSrc: { value: traced.texture }, uTexel: v2(), uSize: v2() });
    const up = pass(UP, { uSrc: { value: traced.texture }, uBase: { value: traced.texture }, uTexel: v2(), uSize: v2() });
    const final = pass(FINAL, {
      uTrace: { value: traced.texture }, uGlow: { value: traced.texture },
      uSize: v2(), uFade: { value: 1 },
      uBloom: { value: 0 }, uEdge: { value: 1 }, uSpark: { value: new THREE.Vector4() },
    });

    // The page's own view: the hole sits exactly where the anchor element is,
    // with its size and tilt, while the canvas covers everything around it.
    const measure = (): HoleView => {
      const spot = anchor ? mount.parentElement?.parentElement?.querySelector<HTMLElement>(anchor) : null;
      if (!spot) return { ...REST, reach: 99, x: width / 2, y: height / 2, scale: height, roll: 0, focal: zoom };
      const m = new DOMMatrixReadOnly(getComputedStyle(spot).transform);
      return {
        ...REST, reach: 99, focal: zoom,
        x: spot.offsetLeft + spot.offsetWidth / 2 + m.e, y: spot.offsetTop + spot.offsetHeight / 2 + m.f,
        scale: spot.offsetHeight, roll: -Math.atan2(m.b, m.a),
      };
    };
    let width = 1, height = 1;
    let rest: HoleView;
    // Where the pointer is, and the camera's eased lean after it.
    const pointer = { x: 0, y: 0 };
    const lean = { x: 0, y: 0 };
    const idle = () => drift(rest, trace.uniforms.uTime.value, lean);
    // Rays per CSS px. Dense screens get more; lowered below if frames come late.
    let quality = detail * (pageDpr >= 1.5 ? 1.33 : 1);
    let leaning = 0;        // how far the camera leaned in the last frame
    let frames = 0;         // since the history was last thrown away
    let flip = 0;
    let view: HoleView | null = null;

    const setSize = () => {
      width = mount.clientWidth || 1;
      height = mount.clientHeight || 1;
      renderer.setSize(width, height, false);
      const w = Math.max(2, Math.round(width * quality));
      const h = Math.max(2, Math.round(height * quality));
      traced.setSize(w, h);
      // The history is as sharp as the screen, whatever the ray pass is.
      history.forEach(t => t.setSize(canvas.width, canvas.height));
      glow.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
      glowUp.forEach((t, i) => t.setSize(glow[i].width, glow[i].height));
      frames = 0;
      rest = measure();
    };

    const draw = () => {
      const v = view ?? idle();
      const u = trace.uniforms;
      const sx = traced.width / width;
      u.uCenter.value.set(v.x * sx, (height - v.y) * (traced.height / height));
      u.uScale.value = v.scale * sx;
      u.uRoll.value.set(Math.cos(v.roll), Math.sin(v.roll));
      u.uEye.value.set(v.distance, v.height, v.orbit);
      u.uFocal.value = v.focal;
      u.uPoint.value = 1.4 / (v.scale * v.focal);
      u.uCrowd.value = Math.min(1, (rest.scale / 1000) ** 1.4);
      u.uLook.value.set(Math.cos(v.look), Math.sin(v.look));
      u.uReach.value = v.reach;
      u.uGain.value = v.gain * brightness;
      const n = frames % 16 + 1;
      u.uJitter.value.set(halton(n, 2) - 0.5, halton(n, 3) - 0.5);
      trace.draw(traced);

      resolve.uniforms.uPast.value = history[flip].texture;
      // A moving camera can lean on little of the last frame.
      resolve.uniforms.uBlend.value = Math.max(1 / (frames + 1), view ? 0.7 : 0.12 + Math.min(0.4, 12 * leaning));
      resolve.uniforms.uFirst.value = frames ? 0 : 1;
      resolve.uniforms.uSize.value.set(canvas.width, canvas.height);
      flip ^= 1;
      resolve.draw(history[flip]);
      frames++;

      let src = history[flip];
      for (const level of glow) {
        down.uniforms.uSrc.value = src.texture;
        down.uniforms.uTexel.value.set(0.5 / src.width, 0.5 / src.height);
        down.uniforms.uSize.value.set(level.width, level.height);
        down.draw(level);
        src = level;
      }
      for (let i = GLOW_LEVELS - 2; i >= 0; i--) {
        up.uniforms.uSrc.value = src.texture;
        up.uniforms.uBase.value = glow[i].texture;
        up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        up.uniforms.uSize.value.set(glowUp[i].width, glowUp[i].height);
        up.draw(glowUp[i]);
        src = glowUp[i];
      }

      const f = final.uniforms;
      f.uTrace.value = history[flip].texture;
      f.uGlow.value = src.texture;
      f.uSize.value.set(canvas.width, canvas.height);
      f.uBloom.value = 0.42;
      f.uEdge.value = anchor && !view ? 1 : 0;
      const dpr = canvas.width / width;
      f.uSpark.value.set(v.x * dpr, (height - v.y) * dpr, (v.dot ?? 0) * dpr, v.spark ?? 0);
      final.draw(null);
    };

    setSize();
    draw(); // a first painted frame straight away

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (mount.clientWidth === width && mount.clientHeight === height) return;
        setSize();
        draw();
      });
    });
    ro.observe(mount);

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointer.x = event.clientX / window.innerWidth * 2 - 1;
      pointer.y = event.clientY / window.innerHeight * 2 - 1;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let inView = true;
    const io = new IntersectionObserver(e => { inView = e[e.length - 1]?.isIntersecting ?? true; });
    io.observe(mount);

    // The disc moves slowly, so 30fps is enough; scrolling stays smooth
    // because the compositor moves the last frame.
    let raf = 0, lastDraw = 0, lastTick = 0, late = 0, ticks = 0, best = 99;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const tick = now - lastTick;
      lastTick = now;
      if (view || document.hidden || !inView) { ticks = late = 0; return; }
      if (tick < 200 && ++ticks > 20) {
        // Late means slower than this screen's own pace. A Mac in Low Power Mode
        // runs every page at 30fps, which is not a reason to blur the hole.
        best = Math.min(best, tick);
        if (tick > Math.max(24, best * 1.7) || tick > 38) late++;
        if (ticks >= 80) {
          // Resizing the ray pass never touches the canvas, so nothing flashes.
          if (late > 24 && quality > 0.55) { quality = Math.max(0.55, quality * 0.8); setSize(); }
          ticks = late = 0;
          best = 99;
        }
      }
      // Full rate only while the camera leans after the pointer.
      if (now - lastDraw < 1000 / 30 - 2 && leaning < 0.002) return;
      const dt = Math.min(0.05, (now - lastDraw) / 1000);
      lastDraw = now;
      if (!reduceMotion) {
        const ease = 1 - Math.exp(-dt * 2.6);
        const dx = (pointer.x - lean.x) * ease, dy = (pointer.y - lean.y) * ease;
        lean.x += dx;
        lean.y += dy;
        leaning = Math.hypot(dx, dy);
        trace.uniforms.uTime.value += dt * flowSpeed;
      }
      else if (frames > 24) return; // settled; nothing moves
      draw();
    };
    raf = requestAnimationFrame(animate);

    let lastView = 0, restQuality = 0;
    const handle = {
      rest: idle,
      setView(next: HoleView | null) {
        const changed = !view !== !next;
        view = next;
        // The fall draws twice as often as the resting hole, so it traces fewer rays.
        const lighter = changed && !!next && quality > 0.75 * detail;
        if (lighter) { restQuality = quality; quality = 0.75 * detail; }
        else if (changed && !next && restQuality) { quality = restQuality; restQuality = 0; setSize(); }
        if (changed && (lighter || mount.clientWidth !== width || mount.clientHeight !== height)) {
          const before = rest;
          setSize();
          if (next) rest = before; // the anchor is no longer beside the canvas
        }
        const now = performance.now();
        if (!changed) trace.uniforms.uTime.value += Math.min(0.05, (now - lastView) / 1000) * flowSpeed;
        lastView = now;
        draw();
      },
    };
    liveHole.current = handle;

    return () => {
      if (liveHole.current === handle) liveHole.current = null;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      window.removeEventListener('pointermove', onPointer);
      ro.disconnect();
      io.disconnect();
      [noise, traced, ...history, ...glow, ...glowUp].forEach(t => t.dispose());
      materials.forEach(m => m.dispose());
      geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [detail, anchor, color, brightness, flowSpeed, zoom]);

  return (
    <div
      ref={mountRef}
      className={className}
      style={{ width: '100%', height: '100%', position: 'relative', ...style }}
    />
  );
};

export default BlackHoleLaser;
