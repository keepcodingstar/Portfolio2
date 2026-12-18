// Run with node --test scripts/test-flight.mjs (Node 24).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlightPath, orbitalTrack, portalPass, storyPass } from '../components/zones/flightPath.ts';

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
  for (const frames of [4, 110]) {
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

test('the straight launch gives way to banked flybys behind the prints', () => {
  for (const [phone, ratio] of [[false,100/39], [false,100/44], [true,100/159]]) {
    const track = q => storyPass(q, phone, ratio);
    assert.equal(track(2.75).blend, 0);
    const behind = track(phone ? 4.7 : 3.69);
    assert.equal(behind.blend, 1);
    assert.ok(behind.scale < track(5.1).scale);
    assert.ok(behind.bank < 0);
    assert.ok(track(phone ? 6.6 : 7.65).bank > 0);
    let last = track(2.75);
    for (let i = 1; i <= 820; i++) {
      const next = track(2.75 + i/100);
      assert.ok(next.x > 4 && next.x < 96);
      assert.ok(Math.abs(next.x-last.x) < 1.5);
      assert.ok(Math.abs(next.bank-last.bank) < 6);
      assert.ok(next.heave-last.heave < .01, 'the ship continues forward through each turn');
      last = next;
    }
  }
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
      assert.equal(Math.sign(next.bank), phone ? 1 : -1);
      last = next;
    }
    assert.ok(Math.abs(last.x-50) < .001 && Math.abs(last.y-.11) < .001);
  }
});
