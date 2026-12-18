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
    if (progress >= .225 || down) tank ??= now;

    turn = still ? Number(down) : clamp(turn + (down ? 1 : -1)*dt/780);
    const goal = landing ? 0 : target;
    const gap = goal-altitude;
    const forward = down ? gap < 0 : gap > 0;
    if (!forward) velocity = 0;
    if (forward && (down ? turn > .6 : turn < .4)) {
      if (still || Math.abs(gap) < .001 || (!down && !turn && gap < .12)) {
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
        altitude += gap * (1-Math.exp(-dt/118));
      }
    }
    if (!down) state = altitude < 1 ? 'LAUNCHING' : progress < .225 ? 'ASCENDING' : 'ORBITING';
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
        plunge = now;
      }
      if (state === 'CONSUMED') {
        // Leaving mid-warp finishes the shot, even on an immediate revisit.
        if (still || capture < .55) plunge = -Infinity;
        phase = clamp((now-plunge)/1500);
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
    const staging = (boosters !== undefined && release < 1) || (tank !== undefined && separation < 1);
    return { state, altitude, turn:ease(turn), release, separation, captured, phase, failed,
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
  const shift = phone ? 2 : tall ? 3 : 4;
  const heading = (phone ? 90 : 76) - (phone ? 2 : 4) * clamp((altitude - .17) / 2.48)
    - shift * (.7 * clear + .3 * flight);
  // Maintain upward speed through the transition from powered flight to orbit.
  const climbY = .36 * (.7 * flight + .3 * (1 - (1 - flight) ** 3));
  return { heading, climbY };
}

// Same altitude units as the scrapbook placements. The camera follows the
// climb, but the turns are anchored to the photos, independent of screen size.
type Waypoint = readonly [chapter: number, xPercent: number, heave: number, scale: number];
const wide: Waypoint[] = [
  [2.25, 69, 0, 1],
  [2.85, 44, .02, 1.12], // peel off the launch lane, low over the café
  [3.35, 49, 0, 1],
  [3.95, 62, .03, 1.15], // skim the first desk at VIRGIO
  [4.45, 52, -.02, .95],
  [4.92, 38, -.03, .8], // duck behind the viral post
  [5.45, 61, .03, 1.1],
  [5.95, 55, 0, 1.18], // over the hackathon
  [6.45, 41, -.02, .95],
  [6.88, 35, .02, 1.16], // across the pile of VIRGIO work
  [7.35, 48, 0, 1],
  [7.78, 63, -.03, .82], // behind the studio
  [8.28, 52, .02, 1.12],
  [8.8, 40, -.02, .85], // behind Myntra, over the discussion
  [9.35, 53, .03, 1.12],
  [9.76, 66, -.02, .82], // behind the light study
  [10.2, 52, .02, 1.14], // over NIGHTGRID
  [10.7, 46, -.02, .8], // meet the other kind of shuttle
  [11.15, 51, .02, 1],
];
const narrow: Waypoint[] = [
  [3.3, 87, 0, 1],
  [3.95, 89, .02, 1],
  [4.45, 56, -.02, 1.12], // over the first desk
  [4.95, 12, .02, .92],
  [5.4, 48, -.03, .8], // behind the viral post
  [5.95, 88, .02, .98],
  [6.4, 48, -.02, 1.14], // over the hackathon
  [6.95, 12, .02, .92],
  [7.45, 50, -.02, 1.1], // across the pile of VIRGIO work
  [7.98, 88, .02, .98],
  [8.5, 40, -.03, .82], // behind the studio
  [8.98, 12, .02, .92],
  [9.45, 58, -.02, .82], // behind Myntra
  [9.98, 88, .02, .98],
  [10.4, 50, -.02, 1.14], // over NIGHTGRID
  [10.95, 12, .02, .92],
  [11.45, 44, -.03, .8], // behind the shuttlecock
  [11.8, 36, 0, 1],
];

// Cubic Hermite interpolation with a shared tangent at each waypoint. Flatten
// the tangent only at reversals, so the ship carries speed through a cluster.
function sample(points: Waypoint[], q: number, axis: 1 | 2 | 3) {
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
  const blend = ease(clamp((chapter - points[0][0]) / .36));
  // Sight along a short length of the curve to soften fast changes of bank.
  const radius = phone ? .14 : .20;
  const delta = (axis: 1 | 2) => sample(points, chapter+radius, axis) - sample(points, chapter-radius, axis);
  const bank = Math.atan2(delta(1)*widthPerStep/100, 2*radius-delta(2)) * 180/Math.PI;
  return { blend, x: sample(points, chapter, 1), heave: sample(points, chapter, 2),
    scale: sample(points, chapter, 3), bank: phone ? bank : bank*ease(clamp((11.3-chapter)/.25)) };
}

// Finish the last turn as the portal rises. Once captured, accelerate along
// a quadratic curve and point the nose along its tangent through the warp.
export function portalPass(x: number, y: number, bank: number, phone: boolean,
  aspect: number, holeY: number, approach: number, dive: number) {
  const dx = (phone ? 29 : 62) - x;
  const dy = .255 - y;
  const startX = x + dx*approach*approach;
  const startY = y + dy*ease(approach);
  const span = 50 - startX;
  const rise = startY - holeY;
  const aim = Math.atan2(span*aspect*(1.4-.8*dive)/100, rise*(.55+.9*dive)) * 180/Math.PI;
  return {
    x: startX + span*dive*(1.4-.4*dive),
    y: startY - rise*dive*(.55+.45*dive),
    bank: bank + (aim-bank)*ease(approach),
  };
}
