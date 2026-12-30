/** Where the camera is, and where the hole sits in its picture. */
export interface HoleView {
  /** The hole's centre, CSS px from the canvas's top left. */
  x: number;
  y: number;
  /** CSS px per view height. */
  scale: number;
  /** Tilt of the picture, radians, counter-clockwise. */
  roll: number;
  focal: number;
  /** Distance from the hole, in horizon radii. */
  distance: number;
  /** Height angle above the disc, and angle around it, radians. */
  height: number;
  orbit: number;
  /** How far the camera has turned away from the hole, radians. */
  look: number;
  /** How far out from the hole the sky is solid black, in view heights. */
  reach: number;
  gain: number;
}

/** The view on the page. It drifts slowly around this; see `drift`. */
export const REST = { distance: 23, height: 0.125, orbit: 0, look: 0, gain: 1 };

/**
 * The idle camera: a slow orbit with a little sway, plus a lean towards the
 * pointer (-1 to 1 on each axis). The hole stays put in the picture; the sky
 * behind it slides past and bends around it.
 */
export function drift(view: HoleView, time: number, lean: { x: number; y: number }): HoleView {
  return {
    ...view,
    orbit: 0.0075 * time + 0.03 * Math.sin(0.08 * time) - 0.05 * lean.x,
    height: view.height + 0.014 * Math.sin(0.12 * time) + 0.03 * lean.y,
  };
}

/** The black hole on screen. The warp takes over its camera for the fall. */
export const liveHole: {
  current: null | { rest: () => HoleView; setView: (view: HoleView | null) => void };
} = { current: null };

const ramp = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The fall, t from 0 to 1. It starts exactly on the page's own view of the
 * hole, brings it to the middle, swoops low over the disc and drops in. The
 * camera turns on the way through, so the last thing seen is the sky closing.
 */
export function fallView(start: HoleView, t: number, width: number, height: number): HoleView {
  const centre = ramp(0, 0.42, t);
  const wide = ramp(0, 0.6, t);
  const drop = Math.pow(t, 1.75);
  return {
    x: lerp(start.x, width / 2, centre),
    y: lerp(start.y, height / 2, centre),
    scale: start.scale * Math.pow(Math.min(height, width * 1.3) / start.scale, wide),
    roll: lerp(start.roll, 0.42, ramp(0.05, 0.8, t)),
    focal: lerp(start.focal, 0.62, wide),
    distance: Math.exp(lerp(Math.log(start.distance), Math.log(1.004), drop)),
    height: start.height + 0.2 * ramp(0.1, 0.6, t) - 0.12 * ramp(0.7, 1, t),
    orbit: start.orbit + 1.9 * t * t,
    look: Math.PI * ramp(0.76, 0.98, t),
    // The page shows through at first, so it can be seen streaming in.
    reach: 0.36 * Math.pow(12, ramp(0.02, 0.42, t)),
    gain: start.gain * lerp(1, 0.22, ramp(0.25, 0.8, t)),
  };
}
