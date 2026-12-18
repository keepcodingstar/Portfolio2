const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);

// The page is reversible. The vehicle has its own heading, discarded hardware
// and a point of no return. Distances are measured in viewport heights.
export function createFlightPath() {
  let altitude = 0;
  let extreme = 0;
  let returning = false;
  let turn = 0;
  let previous = 0;
  let plunge: number | undefined;
  let boosters: number | undefined;
  let tank: number | undefined;

  return function advance(target: number, progress: number, capture: number, now: number, still: boolean) {
    const dt = Math.max(0, Math.min(64, now - previous));
    previous = now;

    if (capture >= .84 && plunge === undefined) plunge = now;
    // Leaving the portal mid-warp ends the shot. A quick return to the
    // top must never reveal a partially consumed shuttle.
    if (plunge !== undefined && (still || capture < .55)) plunge = -Infinity;
    const captured = plunge !== undefined;
    const phase = plunge === undefined ? 0 : clamp((now - plunge) / 1500);

    // Require sustained travel before turning. Tiny reversals from trackpad
    // momentum should neither move the shuttle tail-first nor start a flip.
    // Reset a returning nose only below the outbound visibility threshold.
    const inClouds = altitude < .2 && target < (returning ? .07 : .2);
    if (captured || inClouds) {
      returning = false;
      extreme = target;
      turn = 0;
      altitude = target;
    } else {
      extreme = returning ? Math.min(extreme, target) : Math.max(extreme, target);
      if (Math.abs(target - extreme) > .075) {
        returning = !returning;
        extreme = target;
      }
      turn = still ? Number(returning) : clamp(turn + (returning ? 1 : -1) * dt / 780);
      // Hold altitude through the bank, then ease into the new flight path.
      const forward = returning ? target < altitude : target > altitude;
      if (forward && (returning ? turn > .6 : turn < .4)) {
        const gap = target - altitude;
        const fraction = still || (!returning && turn === 0 && gap < .12)
          ? 1 : 1 - Math.exp(-dt / 118);
        altitude = Math.abs(gap) < .001 ? target : altitude + gap * fraction;
      }
    }

    // A return before orbit sheds any remaining launch hardware. Release
    // times never reset, even when the orbiter disappears into the clouds.
    if (progress >= .12 || returning) boosters ??= now;
    if (progress >= .225 || returning) tank ??= now;
    if (progress > .47 || still) {
      if (boosters !== undefined) boosters = -Infinity;
      if (tank !== undefined) tank = -Infinity;
    }
    const elapsed = (start: number | undefined, duration: number) =>
      start === undefined ? 0 : clamp((now - start) / duration);
    const release = elapsed(boosters, 1650);
    const separation = elapsed(tank, 1950);
    const moving = returning ? altitude > target : altitude < target;
    const animating = captured ? phase < 1 : !still && (
      moving || turn !== Number(returning) ||
      (boosters !== undefined && release < 1) || (tank !== undefined && separation < 1)
    );
    return { altitude, turn: ease(turn), release, separation, captured, phase, animating };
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
  [2.75, 70, 0, 1],
  [3.12, 68, .02, 1.02],
  [4.04, 44, -.03, .67], // slip behind the desk, then out past the award
  [4.95, 74, .08, 1.10],
  [5.46, 68, .04, 1.04],
  [6.06, 58, -.04, .87], // hackathon and the fair
  [6.58, 29, .015, .81],
  [7.10, 11, .09, 1.15],
  [7.41, 17, .045, 1.02],
  [7.87, 55, -.025, .84], // through the recording studio
  [8.39, 67, .01, 1.03],
  [9.02, 73, .09, 1.18],
  [9.66, 45, .01, .86], // round Fontober and behind NIGHTGRID
  [10.23, 70, .08, 1.14],
];
const narrow: Waypoint[] = [
  [3.35, 87, 0, 1],
  [3.87, 89, .03, 1.02],
  [4.35, 79, -.015, .78],
  [4.73, 34, .02, .81],
  [5.09, 5.8, .04, .98],
  [5.69, 12, -.03, .85],
  [6.14, 5, .015, .90],
  [6.62, 50, -.035, .73],
  [7.16, 93, .045, 1.08],
  [7.67, 79, .01, .84],
  [8.19, 93, .055, 1.08],
  [8.65, 46, -.04, .75],
  [9.13, 5, .025, .96],
  [9.82, 29, -.02, .82],
  [10.45, 4.5, .025, .90],
  [10.82, 11, .08, 1.14],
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
    scale: sample(points, chapter, 3), bank: phone ? bank : bank*ease(clamp((10.3-chapter)/.25)) };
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
