const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const smooth = (x: number) => ease(clamp(x));

type FlightState = 'READY' | 'LAUNCHING' | 'ASCENDING' | 'ORBITING' | 'RETURNING'
  | 'GROUNDED' | 'FAILED_LAUNCH' | 'FALLING' | 'CONSUMED';

const ground = .12;
const liftoff = .21;
const climbTime = 1.32;
const stallTime = .24;
const dropTime = climbTime + stallTime;

// Seconds and viewport heights. The climb spends its initial impulse against
// gravity. A short stall lets one wing dip before the nose follows it down.
function failedPass(seconds: number, startY: number) {
  const up = clamp(seconds / climbTime);
  const fall = Math.max(0, seconds - dropTime);
  const height = .295 * up * (2 - up) - .55 * fall * fall;
  const correction = smooth((up-.43)/.28) - smooth((up-.71)/.25);
  const tip = smooth((seconds-climbTime+.08)/.87);
  return {
    y: startY - height,
    offset: -3.2 * up * (2-up) - 3.6 * tip - 1.3 * fall,
    bank: -8 - 8*up + 5*correction - 141*tip,
    roll: -.13 + .23*correction - .32*up + .67*tip,
    pitch: .18 + .32*up - .72*tip,
    scale: .78 + .28*up - .26*smooth(fall/1.1),
    wake: smooth(up/.38) * (1-smooth((up-.38)/.58)),
    visible: smooth(seconds/.24) * (1-smooth((fall-1.18)/.24)),
  };
}

// A page can rewind. Staging, touchdown and the event horizon cannot.
// Only this controller owns the clocks. Rendering never drives transitions.
/** How long the fall into the hole lasts. */
export const FALL_SECONDS = 2;

export function createFlightPath() {
  let state: FlightState = 'READY';
  let altitude = 0, extreme = 0, turn = 0, velocity = 0, previous = 0;
  let boosters: number | undefined, tank: number | undefined;
  let plunge = 0, attempt = 0, startY = 0;
  let armed = false, landing = false;

  function followScroll(target: number, progress: number, now: number, dt: number, still: boolean) {
    if (state === 'READY' && target < liftoff) {
      altitude = extreme = target;
      return false;
    }

    // Hysteresis filters wheel bounce. Once the camera reaches Earth,
    // finish the glide even if a second swipe arrives during the bank.
    const returning = state === 'RETURNING';
    extreme = returning ? Math.min(extreme,target) : Math.max(extreme,target);
    if (!landing && Math.abs(target-extreme) > .075) {
      state = returning ? 'ASCENDING' : 'RETURNING';
      extreme = target;
      velocity = 0;
    }
    const down = state === 'RETURNING';
    if (down && target <= ground) landing = true;
    if (progress >= .12 || down) boosters ??= now;
    // Keep the two separations distinct even during a fast swipe. The clock
    // continues when scrolling stops, so the tank can never hang in orbit.
    if (boosters !== undefined) tank ??= boosters + (down ? 0 : 920);

    turn = still ? Number(down) : clamp(turn + (down ? 1 : -1)*dt/780);
    const goal = landing ? 0 : target;
    const gap = goal-altitude;
    const forward = down ? gap < 0 : gap > 0;
    if (!forward) velocity = 0;
    if (forward && (down ? turn > .6 : turn < .4)) {
      if (still || Math.abs(gap) < .001) {
        altitude = goal;
        velocity = 0;
      } else if (down) {
        // Exact critically damped response. Denser air slows the last
        // viewport of descent without frame-rate-dependent overshoot.
        const omega = 12 - 4*smooth(1-altitude);
        const t = dt/1000, decay = Math.exp(-omega*t);
        const slope = velocity - omega*gap;
        altitude = Math.max(goal, goal + (slope*t-gap)*decay);
        velocity = (velocity-omega*slope*t)*decay;
      } else {
        // Reduce lag continuously near the target. Snapping the last
        // fraction of a viewport creates a visible sideways twitch in turns.
        const response = 46 + 72*smooth(gap/.6);
        altitude += gap * (1-Math.exp(-dt/response));
      }
    }
    if (!down) state = altitude < 1 ? 'LAUNCHING'
      : (tank === undefined || now < tank) ? 'ASCENDING' : 'ORBITING';
    if (landing && altitude <= .15 && turn === 1) {
      state = 'GROUNDED';
      armed = true;
      landing = false;
      altitude = turn = velocity = 0;
      return target >= liftoff;
    }
    return (forward && altitude !== goal) || turn !== Number(down);
  }

  return function advance(target: number, progress: number, capture: number, now: number, still: boolean) {
    const dt = Math.max(0, Math.min(64, now - previous));
    previous = now;
    let failed: ReturnType<typeof failedPass> | undefined;
    let phase = 0;
    let moving = false;

    if (state === 'GROUNDED') {
      if (target <= ground) armed = true;
      if (armed && target >= liftoff) {
        armed = false;
        state = 'FAILED_LAUNCH';
        attempt = now;
        startY = Math.min(.70, .24 + target*.91);
      }
    }

    if (state === 'FAILED_LAUNCH' || state === 'FALLING') {
      const seconds = (now-attempt)/1000;
      if (still || seconds >= dropTime+1.42) {
        state = 'GROUNDED';
        armed = target <= ground;
      } else {
        if (seconds >= dropTime) state = 'FALLING';
        failed = failedPass(seconds, startY);
        moving = true;
      }
    } else if (state !== 'GROUNDED') {
      if (state !== 'CONSUMED' && !landing && capture >= .84) {
        state = 'CONSUMED';
        plunge = now-dt; // already moving in the frame it is caught
      }
      if (state === 'CONSUMED') {
        // Leaving mid-warp finishes the shot, even on an immediate revisit.
        if (still || capture < .55) plunge = -Infinity;
        phase = clamp((now-plunge)/(FALL_SECONDS*1000));
        turn = 0;
        altitude = target;
        moving = phase < 1;
      } else {
        moving = followScroll(target,progress,now,dt,still);
      }
    }

    const captured = state === 'CONSUMED';
    if (captured || state === 'GROUNDED' || progress > .47 || still) {
      if (boosters !== undefined || captured) boosters = -Infinity;
      if (tank !== undefined || captured) tank = -Infinity;
    }
    const elapsed = (start: number | undefined, duration: number) =>
      start === undefined ? 0 : clamp((now-start)/duration);
    const release = elapsed(boosters,1650);
    const separation = elapsed(tank,1950);
    const enginePower = still || captured || turn || state === 'RETURNING' || tank === -Infinity ? 0
      : tank === undefined ? 1 : 1-smooth((now-tank+210)/170);
    const staging = (boosters !== undefined && release < 1) || (tank !== undefined && separation < 1);
    return { state, altitude, turn:ease(turn), release, separation, enginePower, captured, phase, failed,
      animating: !still && (moving || staging) };
  };
}

export type TrackPose = { x: number; y: number; bank: number; depth: number };

// Screen coordinates, independent of the sticky layer's offset. Carry only
// a little lateral speed through the turn. Cover the remaining distance as
// altitude is lost so even a turn from the far left reads as a glide.
export function returnPass(origin: TrackPose & { altitude: number }, altitude: number,
  turn: number, flight: number, climbY: number, phone: boolean) {
  const lane = phone ? 84 : 68;
  const side = origin.x < lane-3 ? -1 : 1;
  const air = smooth(1-altitude);
  const bank = smooth((turn-.16)/.84);
  const descent = smooth(1-altitude/Math.max(.01,origin.altitude));
  const travel = .10*bank + .90*descent;
  const arc = Math.sin(Math.PI*turn);
  const cross = Math.atan((lane-origin.x)*.035)*(phone?23:39)*(1-descent);
  const glideY = .51-.64*climbY+.15*air;
  const blend = (a:number,b:number) => a+(b-a)*bank;
  return {
    side,
    x: origin.x + (lane+8*air-origin.x)*travel - side*(phone?2:3)*arc,
    y: origin.y + (Math.max(origin.y,glideY)-origin.y)*travel - .035*arc,
    bank: blend(origin.bank, -12+5*air-cross),
    depth: blend(origin.depth, (phone?1.14:1.28)-.52*air-.39*flight),
  };
}

// Scroll distance keeps the same trajectory for a wheel, a swipe or a trackpad.
// Most of the lateral change happens as the shuttle clears the right cloud bank.
export function orbitalTrack(altitude: number, flight: number, phone: boolean, tall: boolean) {
  const clear = ease(clamp((altitude - .82) / 1.45));
  const shift = phone ? 1 : tall ? 3 : 4;
  const heading = (phone ? 90 : 76) - (phone ? 1 : 4) * clamp((altitude - .17) / 2.48)
    - shift * (.7 * clear + .3 * flight);
  // Maintain upward speed through the transition from powered flight to orbit.
  const climbY = .36 * (.7 * flight + .3 * (1 - (1 - flight) ** 3));
  return { heading, climbY };
}

// The lateral route: a few long, gentle sweeps through the chapters, picked
// at random once per visit (scrolling back retraces the same line). Each
// pattern swings out to the left at least once and curves through chapters
// 6 to 9. Turning points sit beside the copy, never behind it. Knots are
// [chapter, x %]: the first matches the orbital heading where the story takes
// over, the last lines up with the black hole's approach. ?route=<n> pins one.
type Knot = readonly [chapter: number, x: number];
type Swing = readonly [chapter: number, spread: number, low: number, high: number];
const patterns: Swing[][] = [
  [[3.3,.12,30,38], [6.2,.12,62,70], [7.35,.1,38,46]],
  [[5.15,.12,28,36], [6.6,.12,60,68]],
  [[4.9,.12,30,37], [6.4,.1,60,68], [7.6,.1,40,46]],
];
// mulberry32: small, well mixed even for neighbouring seeds.
function generator(seed:number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pickRoute(seed:number): { wide: Knot[]; narrow: Knot[] } {
  const random = generator(seed);
  const between = (low:number, high:number) => low + (high-low)*random();
  const pattern = patterns[Math.floor(random()*patterns.length)];
  const wide: Knot[] = [[1.65, 68],
    ...pattern.map(([q,spread,low,high]) => [q+between(-spread,spread), between(low,high)] as const),
    [8.55, 52]];
  // Phone copy fills the middle, so the route sways inside the right margin.
  const narrow: Knot[] = [[3.65, 86], [between(4.5,5.2), between(81,83)],
    [between(6.3,7.0), between(87,89)], [9.2, 86]];
  return { wide, narrow };
}
function initialSeed() {
  if (typeof location !== 'undefined') {
    const pinned = Number(new URLSearchParams(location.search).get('route'));
    if (Number.isInteger(pinned) && pinned > 0) return pinned;
  }
  return 1 + Math.floor(Math.random()*1e9);
}
let route = pickRoute(initialSeed());
/** Choose the route for this visit (tests and ?route=<n> use a fixed seed). */
export function setRoute(seed:number) { route = pickRoute(seed); }
function arc(chapter:number, phone:boolean) {
  const knots = phone ? route.narrow : route.wide;
  const at = (q:number) => sample(knots, q, 1);
  return { x:at(chapter), dx:(at(chapter+.01)-at(chapter-.01))/.02 };
}

// Depth and altitude can still follow individual prints. They never steer.
type Waypoint = readonly [chapter: number, heave: number, scale: number];
const wide: Waypoint[] = [
  [1.65, 0, 1], [2.6, 0, 1], [3.14, .015, .83], [3.47, -.02, .8],
  [4.33, -.032, 1.12], [5.27, .02, .8], [6.3, -.035, 1.14],
  [7.25, .015, 1.06], [8.15, -.018, .83], [8.55, 0, 1],
];
const narrow: Waypoint[] = [
  [3.65, 0, 1], [4.2, .015, .91], [4.8, -.02, 1.12],
  [5.75, .02, .8], [6.75, -.026, 1.14], [7.8, .02, 1.07],
  [8.8, -.02, .82], [9.2, 0, 1],
];

// Cubic Hermite interpolation with a shared tangent at each waypoint. Flatten
// the tangent only at reversals, so the ship carries speed through a cluster.
function sample(points: readonly (readonly number[])[], q: number, axis: number) {
  const end = points.length - 1;
  if (q <= points[0][0]) return points[0][axis];
  if (q >= points[end][0]) return points[end][axis];
  const i = points.findIndex(point => point[0] >= q) - 1;
  const slope = (j: number) => (points[j+1][axis]-points[j][axis]) / (points[j+1][0]-points[j][0]);
  function tangent(j: number) {
    if (j === 0 || j === end) return 0;
    const a = slope(j-1), b = slope(j);
    return a*b <= 0 ? 0 : 2*a*b/(a+b);
  }
  const span = points[i+1][0] - points[i][0];
  const t = (q - points[i][0]) / span;
  return points[i][axis] + (points[i+1][axis]-points[i][axis])*ease(t)
    + span*t*(1-t)*((1-t)*tangent(i)-t*tangent(i+1));
}

export function storyPass(chapter: number, phone: boolean, widthPerStep: number) {
  const points = phone ? narrow : wide;
  const blend = smooth((chapter-points[0][0])/.32);
  const { x, dx } = arc(chapter,phone);
  // Lean into each swing, a little less than the full travel angle.
  const bank = .5*Math.atan(dx*widthPerStep/100)*180/Math.PI;
  return { blend, x, heave:.42*sample(points,chapter,1),
    scale:sample(points,chapter,2), bank };
}

// Follow the curved track in altitude, never by chasing an x coordinate.
// On a pause the hull coasts a little farther and the wings level out.
// A jump or a change of direction hands control back to the flight controller.
export function createStoryGlide() {
  let previous = -1, lastChapter = 0, lastPhone = false;
  let lag = 0, pace = 0, bank = 0, roll = 0;
  return (chapter:number, phone:boolean, ratio:number, now:number, active:boolean) => {
    const gap = chapter-lastChapter;
    const elapsed = (now-previous)/1000;
    const reset = !active || previous < 0 || lastPhone!==phone || Math.abs(gap)>.45;
    previous = active ? now : -1;
    lastChapter = chapter;
    lastPhone = phone;
    if (reset) {
      lag = pace = bank = roll = 0;
      return {...storyPass(chapter,phone,ratio), bank:0, roll:0, moving:false};
    }
    const dt = elapsed>.12 ? 1/60 : Math.max(.001,elapsed);
    lag = Math.min(.105, Math.max(0,lag+gap))*Math.exp(-dt/.075);
    pace += (Math.min(3,Math.max(0,gap/dt))-pace)*(1-Math.exp(-dt/.09));
    const pass = storyPass(chapter-lag,phone,ratio);
    // Steer just ahead of the hull. Relax the nose toward vertical on stops.
    const lead = storyPass(chapter-lag+Math.min(.12,pace*.065),phone,ratio);
    const aim = lead.bank*(.15+.85*Math.tanh(pace*1.8));
    const wing = .19*Math.tanh((aim-bank)/10)+.065*aim/38;
    bank += (aim-bank)*(1-Math.exp(-dt/.07));
    roll += (wing-roll)*(1-Math.exp(-dt/.095));
    const moving = lag>.00012 || pace>.002 || Math.abs(aim-bank)>.05 || Math.abs(wing-roll)>.001;
    if (!moving) {
      lag = pace = 0;
      bank = pass.bank*.15;
      roll = .065*bank/38;
    }
    return {...pass, bank, roll, moving};
  };
}

// Finish the last turn below the fixed horizon. Once captured, accelerate along
// a quadratic curve and point the nose along its tangent through the warp.
export function portalPass(x: number, y: number, bank: number, phone: boolean,
  aspect: number, holeY: number, approach: number, dive: number) {
  // Head for a point well below the rim, so the pull has room to be seen.
  const dx = (phone ? 55 : 52) - x;
  const dy = holeY + (phone ? .27 : .30) - y;
  // Keep moving at the end of the approach: the fall takes over at speed.
  const near = approach*(.45+.55*approach);
  const startX = x + dx*near;
  const startY = y + dy*near;
  const span = 50 - startX;
  const rise = startY - holeY;
  const aim = Math.atan2(span*aspect*(1.12-.24*dive)/100, rise*(.85+.30*dive)) * 180/Math.PI;
  return {
    x: startX + span*dive*(1.12-.12*dive),
    y: startY - rise*dive*(.85+.15*dive),
    bank: bank + (aim-bank)*ease(approach),
  };
}
