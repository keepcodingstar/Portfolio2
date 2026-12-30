// Run with node --test scripts/test-flight.mjs (Node 24).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paperCurve } from '../components/zones/paperFlight.ts';
import { createFlightPath, createStoryGlide, orbitalTrack, portalPass, returnPass, setRoute, storyPass } from '../components/zones/flightPath.ts';

function flight() {
  const advance = createFlightPath();
  let time = 0;
  return (altitude, progress, capture = 0, frames = 1, still = false) => {
    let state;
    for (let i = 0; i < frames; i++) {
      state = advance(altitude, progress, capture, time += 16, still);
    }
    return state;
  };
}

test('a tiny scroll reversal holds altitude and leaves the launch stack intact', () => {
  const fly = flight();
  fly(.16, 0);
  fly(.03, 0);
  const up = fly(1.4, .08, 0, 60);
  const held = fly(1.37, .075, 0, 60);
  assert.equal(held.altitude, up.altitude);
  assert.equal(held.turn, 0);
  assert.equal(held.release, 0);
  assert.equal(held.separation, 0);
});

test('a turn precedes descent, and falling stages never rewind or reattach', () => {
  const fly = flight();
  const staged = fly(2, .14, 0, 55);
  assert.ok(staged.release > 0 && staged.release < 1);
  assert.equal(staged.separation, 0);
  const banking = fly(1.6, .09, 0, 18);
  assert.ok(banking.turn > 0 && banking.turn < .5);
  assert.equal(banking.altitude, staged.altitude);
  assert.ok(banking.release > staged.release);
  const down = fly(1.4, .06, 0, 130);
  assert.equal(down.turn, 1);
  assert.equal(down.altitude, 1.4);
  assert.equal(down.animating, false);
  assert.equal(fly(.15, 0, 0, 120).turn, 1);
  fly(0, 0, 0, 120);
  const again = fly(1.2, .03, 0, 90);
  assert.equal(again.turn, 0);
  assert.equal(again.release, 1);
  assert.equal(again.separation, 1);
});

test('capture is terminal even after a rapid reversal or reduced motion change', () => {
  for (const frames of [4, 150]) {
    const fly = flight();
    const entering = fly(8, 1, .94, frames);
    assert.equal(entering.captured, true);
    assert.equal(entering.animating, frames === 4);
    for (const state of [fly(5,.6), fly(8,1,1), fly(0,0), fly(2,.13)]) {
      assert.equal(state.phase, 1);
      assert.equal(state.animating, false);
    }
  }
  const fly = flight();
  assert.equal(fly(8,1,1,1,true).phase, 1);
  assert.equal(fly(8,1,1).phase, 1);
});

test('the shuttle eases left after launch and keeps climbing throughout orbit', () => {
  for (const [phone, tall] of [[false, false], [false, true], [true, true]]) {
    let previous = orbitalTrack(.82, 0, phone, tall);
    for (let i = 1; i <= 100; i++) {
      const next = orbitalTrack(1 + i * .06, i / 100, phone, tall);
      assert.ok(next.heading < previous.heading);
      assert.ok(next.heading >= (phone ? 86 : 68));
      assert.ok(next.climbY - previous.climbY > .0025);
      previous = next;
    }
    assert.equal(previous.climbY, .36);
  }
});

test('the arc keeps depth changes over and behind the prints', () => {
  setRoute(1);
  for (const [phone, ratio] of [[false,100/39], [false,100/44], [true,100/159]]) {
    const track = q => storyPass(q, phone, ratio);
    const [start, end, behind, over] = phone ? [3.65, 11.15, 5.75, 6.75] : [1.65, 10.5, 5.27, 6.3];
    assert.equal(track(start).blend, 0);
    // Smaller while tucked behind a near print, larger while skimming over a far one.
    assert.equal(track(behind).blend, 1);
    assert.ok(track(behind).scale < .85 && track(over).scale > 1.1);
    // A crossing banks into its direction of travel.
    for (let q = start + .05; q <= end; q += .05) {
      const pass = track(q), dx = track(q+.01).x-track(q-.01).x;
      if (Math.abs(dx) > .02) assert.equal(Math.sign(pass.bank), Math.sign(dx));
    }
    let last = track(start);
    for (let q = start + .01; q <= end; q += .01) {
      const next = track(q);
      assert.ok(next.x > 4 && next.x < 96);
      assert.ok(Math.abs(next.x-last.x) < 1.5);
      assert.ok(Math.abs(next.bank-last.bank) < 6);
      assert.ok(next.heave-last.heave < .01, 'the ship continues forward through each turn');
      last = next;
    }
  }
});

test('the shuttle coasts into a pause and levels its wings across frame rates', () => {
  setRoute(1);
  for (const phone of [false,true]) {
    const ratio = phone ? 100/159 : 100/39;
    for (const fps of [30,60,120]) {
      const glide = createStoryGlide();
      let time = 0, moving;
      const fly = (chapter,active=true) => glide(chapter,phone,ratio,time+=1000/fps,active);
      for (let i=0;i<=fps;i++) moving = fly(4.04+.52*i/fps);
      const coast = fly(4.56);
      const heading = Math.sign(storyPass(4.56,phone,ratio).x-storyPass(4.04,phone,ratio).x);
      assert.ok(coast.moving && (coast.x-moving.x)*heading > 0 && moving.bank*heading > .05);
      let rest;
      for (let i=0;i<fps;i++) rest = fly(4.56);
      assert.ok(!rest.moving && Math.abs(rest.bank)<5 && Math.abs(rest.roll)<.01);
      assert.ok(Math.abs(rest.x-storyPass(4.56,phone,ratio).x)<.01);
      assert.ok(!fly(7.9).moving, 'a chapter jump clears momentum');
      assert.equal(fly(8,false).roll,0);
    }
  }
});

test('each visit gets a calm random route that sweeps left, curves through chapters 6 to 9 and lines up for the approach', () => {
  const patterns = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    setRoute(seed);
    for (const phone of [false,true]) {
      const ratio = phone ? 100/159 : 100/39;
      const track = q => storyPass(q,phone,ratio);
      const [start, end] = phone ? [3.65, 10.18] : [1.65, 9.9];
      let prev = track(start), minX = prev.x, maxX = prev.x, lastDir = 0, late = 0, turns = 0;
      for (let q=start+.01;q<=end;q+=.01) {
        const sample = track(q);
        const dir = Math.sign(Math.round((sample.x-prev.x)*1e4));
        if (dir && lastDir && dir !== lastDir) { turns++; if (q > 6 && q < 9) late++; }
        if (dir) lastDir = dir;
        minX = Math.min(minX,sample.x); maxX = Math.max(maxX,sample.x);
        // Long, gentle sweeps: slow sideways travel and a shallow lean.
        assert.ok(Math.abs(sample.x-prev.x) < .45);
        assert.ok(Math.abs(sample.bank) < 25);
        prev = sample;
      }
      if (phone) assert.ok(minX > 78 && maxX < 92 && turns <= 3);
      else {
        assert.ok(minX < 40 && maxX > 58, 'swings out to the left and back');
        assert.ok(turns >= 2 && turns <= 4, 'a few sweeps, not a zigzag');
        assert.ok(late >= 1, 'still curving through chapters 6 to 9');
        patterns.add(Math.round(track(5.2).x/10));
      }
      assert.equal(prev.bank,0);
      const park = portalPass(prev.x,.2,0,phone,phone ? .46 : 1.6,.12,1,0);
      assert.equal(park.x,phone ? 55 : 52);
    }
  }
  assert.ok(patterns.size > 1, 'routes differ between visits');
  // A pinned seed retraces the same line.
  setRoute(7); const a = storyPass(5.5,false,100/39).x;
  setRoute(7); assert.equal(storyPass(5.5,false,100/39).x, a);
});

test('the final turn flows into the warp and converges on the portal centre', () => {
  for (const phone of [false,true]) {
    const x = phone ? 11 : 70;
    const route = (approach, dive) => portalPass(x,.24,0,phone,phone ? .46 : 1.6,.11,approach,dive);
    assert.deepEqual(route(0,0), {x,y:.24,bank:0});
    let last = route(1,0);
    for (let i = 1; i <= 100; i++) {
      const next = route(1,i/100);
      assert.ok(Math.abs(next.x-50) < Math.abs(last.x-50));
      assert.ok(next.y < last.y);
      assert.ok(next.bank < 0);
      last = next;
    }
    assert.ok(Math.abs(last.x-50) < .001 && Math.abs(last.y-.11) < .001);
  }
});

test('first flight stages each component once and settles in orbit', () => {
  const fly = flight();
  assert.equal(fly(0,0).state,'READY');
  assert.equal(fly(.58,0,0,50).state,'LAUNCHING');
  assert.equal(fly(1.3,.04,0,60).state,'ASCENDING');
  const srb = fly(1.9,.13,0,30);
  assert.ok(srb.release > 0 && srb.release < 1);
  assert.equal(srb.separation,0);
  const tank = fly(2.8,.24,0,40);
  assert.ok(tank.release > srb.release);
  assert.ok(tank.separation > 0 && tank.separation < 1);
  const orbit = fly(3.2,.33,0,140);
  assert.equal(orbit.state,'ORBITING');
  assert.equal(orbit.release,1);
  assert.equal(orbit.separation,1);
  assert.equal(orbit.animating,false);
});

function afterLanding() {
  const advance = createFlightPath();
  advance(0,0,0,0,false);
  for (let t=16;t<=1200;t+=16) advance(4,.51,0,t,false);
  let last = 4;
  let state;
  for (let t=1216;t<=3600;t+=16) {
    state = advance(0,0,0,t,false);
    assert.ok(state.altitude <= last && state.altitude >= 0);
    last = state.altitude;
  }
  assert.equal(state.state,'GROUNDED');
  assert.equal(state.animating,false);
  return (ms,target=.25,still=false) => advance(target,Math.max(0,Math.min(1,(target-1)/6)),
    target >= 8 ? 1 : 0,4000+ms,still);
}

test('failed launch decelerates, hangs, then pitches into an accelerating fall', () => {
  const fly = afterLanding();
  const poses = [0,300,600,900,1200,1330,1540,1760,1960,2160,2360].map(t=>fly(t));
  const y = poses.map(p=>p.failed.y);
  assert.ok(y[0]-y[5] > .25 && y[0]-y[5] < .35);
  for (let i=1;i<4;i++) {
    assert.ok(y[i] > y[i+1]);
    assert.ok(y[i-1]-y[i] > y[i]-y[i+1]);
  }
  assert.equal(y[5],y[6]);
  assert.equal(poses[6].state,'FAILED_LAUNCH');
  assert.equal(poses[7].state,'FALLING');
  assert.ok(poses[10].failed.bank < -135);
  for (let i=8;i<10;i++) assert.ok(y[i+1]-y[i] > y[i]-y[i-1]);
  for (const p of poses) {
    assert.equal(p.release,1);
    assert.equal(p.separation,1);
    assert.equal(p.animating,true);
    assert.equal(p.captured,false);
  }
  assert.equal(fly(3100).state,'GROUNDED');
});

test('trackpad noise, direction, frame cadence and portal scrolling cannot scrub or restart a failure', () => {
  const normal = afterLanding(), fling = afterLanding();
  for (const t of [-300,-200,-100]) assert.equal(fling(t,.08).state,'GROUNDED');
  normal(0); fling(0);
  for (const [t,target] of [[90,.6],[455,8],[760,0],[1290,5],[1550,.2],[1840,8],[2210,0],[2680,3]]) {
    for (let step=t-60;step<t;step+=10) normal(step);
    assert.deepEqual(fling(t,target),normal(t));
  }
  for (const [t,target] of [[3500,8],[3800,.5],[4300,.23],[4550,.17],[4780,.3]]) {
    const p = fling(t,target);
    assert.equal(p.state,'GROUNDED');
    assert.equal(p.animating,false);
    assert.equal(p.captured,false);
  }
  fling(5000,0);
  assert.equal(fling(5400,.25).state,'FAILED_LAUNCH');
});

test('a fast return followed by another fling commits to landing before any retry', () => {
  const fly = flight();
  fly(5,.6,0,80);
  assert.equal(fly(0,0).state,'RETURNING');
  const retry = fly(8,1,1,105);
  assert.equal(retry.state,'FAILED_LAUNCH');
  assert.equal(retry.captured,false);
  assert.equal(fly(8,1,1,230).state,'GROUNDED');
});

test('reduced motion skips the stall and never restores spent hardware', () => {
  const fly = afterLanding();
  fly(0);
  const skipped = fly(600,.35,true);
  assert.equal(skipped.state,'GROUNDED');
  assert.equal(skipped.animating,false);
  assert.equal(skipped.failed,undefined);
  assert.equal(fly(1000,8).captured,false);
  const reduced = flight();
  reduced(3,.3,0,1,true);
  reduced(0,0,0,1,true);
  const retry = reduced(4,.5,0,1,true);
  assert.equal(retry.state,'GROUNDED');
  assert.equal(retry.animating,false);
  assert.equal(retry.separation,1);
});

test('a fresh document starts with a new stack after the previous one was consumed', () => {
  const first = flight();
  first(3,.3,0,60);
  const warp = first(8,1,1,35);
  assert.ok(warp.phase > 0 && warp.phase < 1);
  assert.equal(warp.state,'CONSUMED');
  assert.equal(first(0,0,0,160).state,'CONSUMED');
  assert.equal(first(1,0).phase,1);
  const next = flight()(.8,0,0,60);
  assert.equal(next.state,'LAUNCHING');
  assert.equal(next.release,0);
  assert.equal(next.separation,0);
});

test('an early abort jettisons the entire stack before a powerless retry', () => {
  const fly = flight();
  fly(.83,0,0,60);
  const abort = fly(.53,0,0,10);
  assert.equal(abort.state,'RETURNING');
  assert.ok(abort.release>0 && abort.separation>0);
  assert.equal(fly(0,0,0,130).state,'GROUNDED');
  const retry = fly(.45,0,0,10);
  assert.equal(retry.state,'FAILED_LAUNCH');
  assert.equal(retry.release,1);
  assert.equal(retry.separation,1);
});

test('the return banks toward Earth from either side and stays inside the screen', () => {
  for (const phone of [true,false]) {
    for (const x of [11,93]) {
      const start = { x, y:.28, bank:4, depth:1, altitude:5 };
      const first = returnPass(start,5,0,.6,.25,phone);
      assert.equal(first.x,x);
      assert.equal(first.y,start.y);
      assert.equal(first.side, x===11 ? -1 : 1);
      let last = first;
      for (let i=1;i<=150;i++) {
        const turn = Math.min(1,i/45);
        const descent = Math.max(0,(i-30)/120);
        const next = returnPass(start,5*(1-descent),turn,.6*(1-descent),.25*(1-descent),phone);
        assert.ok(next.y>.1 && next.y<.75);
        assert.ok(next.x>0 && next.x<100);
        assert.ok(Math.abs(next.x-last.x)<2);
        last = next;
      }
      assert.equal(last.x,phone ? 92 : 76);
    }
  }
});

test('the print rolls down from a fixed edge without stretching or folding back', () => {
  let lastContact = 0;
  for (let i=0; i<=100; i++) {
    const { strips, contact } = paperCurve(i/100);
    assert.ok(contact >= lastContact);
    lastContact = contact;
    assert.equal(strips[0].x,0);
    assert.equal(strips[0].z,0);
    for (let j=1; j<strips.length; j++) {
      const prev = strips[j-1], next = strips[j];
      assert.ok(next.x > prev.x && next.z >= prev.z);
      assert.ok(Math.abs(Math.hypot(next.x-prev.x,next.z-prev.z)-1/strips.length) < 1e-12);
      if (i === 100) assert.deepEqual(next,{x:j/strips.length,z:0,angle:0});
    }
  }
  const edge = t => paperCurve(t).strips.at(-1).z;
  assert.ok(edge(.5) > .15 && edge(.5) > edge(.72) && edge(.72) > 0);
});

test('even on short screens the approach stays below the stationary centre', () => {
  for (const [phone,aspect,centre] of [[true,.46,.12],[false,1.6,.096],[false,2.2,.26]]) {
    const pass = dive => portalPass(50,.195,0,phone,aspect,centre,1,dive);
    assert.ok(pass(0).y-centre >= .18);
    for (let i=0; i<100; i++) {
      const { x,y,bank } = pass(i/100);
      const angle = bank*Math.PI/180;
      assert.ok((.5-x/100)*aspect*Math.sin(angle)+(y-centre)*Math.cos(angle)>0);
    }
    assert.equal(pass(1).x,50);
    assert.ok(Math.abs(pass(1).y-centre)<1e-10);
  }
});

test('booster burnout, main cutoff and tank release continue in order on a scroll pause', () => {
  for (const progress of [.12,.27]) {
    const advance = createFlightPath();
    const frame = t => advance(2,progress,0,t,false);
    assert.equal(frame(0).enginePower,1);
    const first = frame(500);
    assert.ok(first.release>0 && first.separation===0 && first.enginePower===1);
    assert.ok(frame(800).enginePower>0 && frame(810).enginePower<1);
    assert.equal(frame(900).enginePower,0);
    assert.equal(frame(910).separation,0);
    assert.ok(frame(950).separation>0);
    assert.equal(frame(3000).separation,1);
    assert.equal(frame(3100).enginePower,0);
  }
});
