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
  /** The last point of light in the fall: its radius in CSS px, and brightness. */
  dot?: number;
  spark?: number;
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
    orbit: -0.0075 * time + 0.03 * Math.sin(0.08 * time) - 0.05 * lean.x,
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

// The camera itself stops this far above the horizon, in horizon radii.
const NEAREST = 0.004;
// By this share of the fall the view has closed to a point; then the point fades.
const CLOSED = 0.955;
// The end of the dive on the same clock, for everything that eases with it.
const DIVE = 0.7;

/**
 * The fall, t from 0 to 1. It starts exactly on the page's own view of the
 * hole, brings it to the middle, swoops low over the disc and drops in. The
 * camera turns on the way through, and the sky left behind closes to a single
 * pixel. One curve drives the whole way down: once the camera is as deep as it
 * goes, the picture itself keeps shrinking at the same pace, so there is no
 * moment where one movement ends and another begins.
 */
export function fallView(start: HoleView, t: number, width: number, height: number): HoleView {
  const u = Math.min(1, t / DIVE);
  const centre = ramp(0, 0.42, u);
  const wide = ramp(0, 0.6, u);
  const focal = lerp(start.focal, 0.62, wide);
  const full = Math.min(height, width * 1.3);

  // Radius on screen of the sky seen from just above the horizon, looking out.
  const sky = (above: number) => {
    const d = 1 + above;
    return 0.62 * full * Math.tan(Math.asin(Math.min(0.99, 2.598 * Math.sqrt(above / d) / d)));
  };
  // The sky's size follows the square root of the height above the horizon.
  const above = Math.log(start.distance - 1);
  const dive = above - Math.log(NEAREST);
  const close = 2 * Math.log(sky(NEAREST) / 0.5);
  const fallen = (dive + close) * Math.pow(Math.min(1, t / CLOSED), 2.6);
  const shrink = Math.exp(-Math.max(0, fallen - dive) / 2);
  const dot = sky(NEAREST) * shrink;

  return {
    x: lerp(start.x, width / 2, centre),
    y: lerp(start.y, height / 2, centre),
    scale: start.scale * Math.pow(full / start.scale, wide) * shrink,
    roll: lerp(start.roll, 0.42, ramp(0.05, 0.8, u)),
    focal,
    distance: 1 + Math.exp(above - Math.min(fallen, dive)),
    height: start.height + 0.2 * ramp(0.1, 0.6, u) - 0.12 * ramp(0.7, 1, u),
    orbit: start.orbit - 1.9 * (t / DIVE) ** 2,
    look: Math.PI * ramp(0.39, 0.67, t),
    // The page shows through at first, so it can be seen streaming in.
    reach: 0.36 * Math.pow(12, ramp(0.02, 0.42, u)) / shrink,
    gain: start.gain * lerp(1, 0.22, ramp(0.25, 0.8, u)),
    // All the light gathers as the sky closes, and the last pixel goes out.
    dot,
    spark: (1 - ramp(Math.log(1.5), Math.log(30), Math.log(dot))) * (1 - ramp(CLOSED, 1, t)),
  };
}
