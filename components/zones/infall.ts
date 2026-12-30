// How anything falls into the black hole: the shuttle, and toys thrown at it.
//
// "w" is how far along the fall a point is: 0 where it was caught, 1 at the
// centre. The distance shrinks like sqrt(1-w), so the fall keeps speeding up,
// and the path curls round the hole faster and faster on the way in. The path
// leaves in the direction the object was already going.
//
// Positions are px from the hole. Nothing here cares which way y points: "side"
// says which way round to go.

export type Infall = {
  /** Distance and angle at the start. */
  r0: number; a0: number;
  /** Turn per w that keeps the first direction, and the added curl. */
  lead: number; swirl: number;
  /** Speed at the start, px per w. */
  v0: number;
  /** The black of the hole: things have gone dark by here, px. */
  dark: number;
};

export function infall(x: number, y: number, hx: number, hy: number, side: number, swirl: number, shadow: number): Infall {
  const r0 = Math.max(1, Math.hypot(x, y));
  const inward = -(hx*x + hy*y)/r0, around = (hy*x - hx*y)/r0;
  // Something moving sideways or away still has to turn in; cap how hard.
  const lead = .5*Math.max(-1.2, Math.min(1.2, around/Math.max(.45, inward)));
  return { r0, a0: Math.atan2(y, x), lead, swirl: side*swirl, v0: r0*Math.hypot(.5, lead), dark: Math.min(shadow, .6*r0) };
}

export function infallAt(f: Infall, w: number) {
  const r = f.r0*Math.sqrt(Math.max(0, 1-w));
  const a = f.a0 + f.lead*w + f.swirl*Math.max(0, w)**2.2;
  return { x: r*Math.cos(a), y: r*Math.sin(a), r };
}

/**
 * How big things look at a distance r: smaller all the way in, as if they were
 * going away from you, and down to nothing just inside the dark.
 */
export function infallSize(f: Infall, r: number) {
  const end = .75*f.dark;
  return Math.max(0, Math.min(1, (r-end)/(f.r0-end)))**1.5;
}

/** Direction, size and stretch at w. Things grow longer along the path, thinner across it. */
export function infallPull(f: Infall, w: number) {
  const e = .004, at = Math.min(w, .985);
  const p = infallAt(f, at-e), q = infallAt(f, at+e);
  const speed = Math.hypot(q.x-p.x, q.y-p.y)/(2*e);
  const gain = Math.max(1, speed/f.v0);
  return { angle: Math.atan2(q.y-p.y, q.x-p.x), speed, size: infallSize(f, infallAt(f, w).r),
    long: gain**.55, thin: gain**-.45 };
}

/**
 * Time to w, t from 0 to 1. "pace" is the share of the way covered at the speed
 * it came in with; the rest is the fall speeding it up. Ends once the tail is in,
 * or sooner for something that came in fast.
 */
export const infallClock = (t: number, pace: number) => 1.3*(pace*t + Math.max(.45, 1-pace)*t*t);

/** The pace that carries on at this speed (px/s) when the fall lasts "seconds". Never a standstill. */
export const infallPace = (f: Infall, speed: number, seconds: number) =>
  Math.max(.42, Math.min(1.6, speed*seconds/(1.3*f.v0)));

// The same path for vertex shaders, so an object bends along it point by point.
export const INFALL_GLSL = `
uniform vec4 uFall;     // r0, a0, lead, swirl
uniform vec4 uBody;     // w of the centre, w per px of length, px per unit, blend from rigid
uniform vec3 uHole;     // its centre in the canvas, px, and where things are dark
uniform float uV0;
varying float vHole;    // distance from the hole over the dark radius
vec2 fallAt(float w){
  float a = uFall.y + uFall.z*w + uFall.w*pow(max(w, 0.0), 2.2);
  return uFall.x*sqrt(max(0.0, 1.0-w))*vec2(cos(a), sin(a));
}
vec2 fallWay(float w){ w = min(w, 0.985); return fallAt(w+0.004) - fallAt(w-0.004); }
float fallSize(float r){
  float end = 0.75*uHole.z;
  return pow(clamp((r - end)/(uFall.x - end), 0.0, 1.0), 1.5);
}
// body: x across, y along (nose up), in model units
vec2 infall(vec2 body){
  vec2 px = body*uBody.z;
  vec2 way = normalize(fallWay(uBody.x));
  vec2 rigid = fallAt(uBody.x) + way*px.y + vec2(way.y, -way.x)*px.x;
  float w = uBody.x + px.y*uBody.y;
  vec2 p = fallAt(w), go = fallWay(w);
  float thin = pow(max(1.0, length(go)/(0.008*uV0)), -0.45) * fallSize(length(p));
  go = normalize(go);
  vec2 at = mix(rigid, p + vec2(go.y, -go.x)*px.x*thin, uBody.w);
  vHole = length(at)/uHole.z + 2.0*(1.0 - uBody.w); // colour eases in with the bend
  return uHole.xy + at;
}
`;
