import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSu7UltraIntegration,
  normalizeVehicleInput
} from '../src/su7-ultra-vehicle.mjs';

function fakeVehC({ input, dt, state }) {
  const direction = input.reverse ? -1 : 1;
  const acceleration = input.throttle * 8;
  const braking = input.brake * 12;
  const handbrakeLoss = input.handbrake ? 6 : 0;
  const nextSpeed = state.curSpd + direction * acceleration * dt - Math.sign(state.curSpd || direction) * (braking + handbrakeLoss) * dt;
  const curSpd = Math.abs(nextSpeed) < 0.001 ? 0 : nextSpeed;
  const latSpd = input.steer * Math.abs(curSpd) * 0.15;
  const yawRate = input.steer * Math.abs(curSpd) * 0.08;
  const yaw = state.yaw + yawRate * dt;
  return {
    curSpd,
    latSpd,
    yaw,
    yawRate,
    displacement: [latSpd * dt, 0, -curSpd * dt],
    reverse: input.reverse
  };
}

test('normalizes throttle, brake, and steer without changing named inputs', () => {
  assert.deepEqual(normalizeVehicleInput({
    throttle: 2,
    brake: -1,
    steer: -2,
    handbrake: 1,
    reverse: 0
  }), {
    throttle: 1,
    brake: 0,
    steer: -1,
    handbrake: true,
    reverse: false,
    headlights: false,
    leftIndicator: false,
    rightIndicator: false
  });
});

test('accelerates and returns VEH-C displacement exactly once', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC });
  const frame = vehicle.step({ input: { throttle: 1 }, dt: 0.5 });
  assert.equal(frame.physics.curSpd, 4);
  assert.deepEqual(frame.physics.displacement, [0, 0, -2]);
  assert.equal(frame.applyDisplacement, false);
  assert.equal(frame.translationOwner, 'VEH-C');
  assert.equal(frame.physics.fallback, false);
});

test('brakes, handbrakes, and reports lateral speed and yaw rate', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC });
  vehicle.step({ input: { throttle: 1 }, dt: 1 });
  const braking = vehicle.step({ input: { brake: 1 }, dt: 0.25 });
  assert.ok(braking.physics.curSpd < 8);
  const turning = vehicle.step({ input: { steer: 0.8 }, dt: 0.25 });
  assert.ok(Math.abs(turning.physics.latSpd) > 0);
  assert.ok(Math.abs(turning.physics.yawRate) > 0);
  const handbrake = vehicle.step({ input: { handbrake: true }, dt: 0.25 });
  assert.ok(Math.abs(handbrake.physics.curSpd) < Math.abs(turning.physics.curSpd));
});

test('steers front wheels and rotates all wheel meshes from displacement', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC });
  const frame = vehicle.step({ input: { throttle: 1, steer: 0.5 }, dt: 0.5 });
  assert.equal(frame.render.wheelVisuals.length, 4);
  const front = frame.render.wheelVisuals.filter((wheel) => wheel.id.startsWith('front'));
  const rear = frame.render.wheelVisuals.filter((wheel) => wheel.id.startsWith('rear'));
  assert.ok(front.every((wheel) => wheel.steerRadians > 0));
  assert.ok(rear.every((wheel) => wheel.steerRadians === 0));
  assert.ok(frame.render.wheelVisuals.every((wheel) => wheel.spinDeltaRadians > 0));
});

test('maps headlights, brake, tail, reverse, and indicators to named nodes', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC });
  const frame = vehicle.step({
    input: { headlights: true, brake: 1, reverse: true, leftIndicator: true }
  });
  assert.equal(frame.render.lights.headlights, true);
  assert.equal(frame.render.lights.brake, true);
  assert.equal(frame.render.lights.tail, true);
  assert.equal(frame.render.lights.reverse, true);
  assert.equal(frame.render.lights.leftIndicator, true);
  assert.equal(frame.render.lights.rightIndicator, false);
  assert.equal(frame.render.camera.calibrationStatus, 'provisional');
});

test('collision, teleport, and forced-stop reset curSpd, latSpd, and yawRate', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC });
  vehicle.step({ input: { throttle: 1, steer: 1 }, dt: 1 });
  for (const reason of ['collision', 'teleport', 'forcedStop']) {
    const reset = vehicle.reset(reason);
    assert.equal(reset.curSpd, 0);
    assert.equal(reset.latSpd, 0);
    assert.equal(reset.yawRate, 0);
    assert.equal(reset.resetReason, reason);
  }
});

test('reverse transition resets state before stepping in the new mode', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC });
  vehicle.step({ input: { throttle: 1 }, dt: 1 });
  const frame = vehicle.step({ input: { reverse: true, throttle: 0 }, dt: 0 });
  assert.equal(frame.physics.reverse, true);
  assert.equal(frame.physics.curSpd, 0);
});

test('missing VEH-C does not throw and uses stopped safe fallback', () => {
  const vehicle = createSu7UltraIntegration();
  const frame = vehicle.step({ input: { throttle: 1 }, dt: 0.5 });
  assert.equal(frame.usedFallback, true);
  assert.equal(frame.physics.curSpd, 0);
  assert.deepEqual(frame.physics.displacement, [0, 0, 0]);
  assert.equal(frame.applyDisplacement, false);
});

test('legacy physics fallback is injectable and marked as fallback', () => {
  let called = false;
  const vehicle = createSu7UltraIntegration({
    legacyPhysicsStep: ({ input }) => {
      called = true;
      return { curSpd: input.throttle, latSpd: 0, yaw: 0, yawRate: 0, displacement: [0, 0, -input.throttle] };
    }
  });
  const frame = vehicle.step({ input: { throttle: 1 }, dt: 1 });
  assert.equal(called, true);
  assert.equal(frame.usedFallback, true);
  assert.equal(frame.physics.curSpd, 1);
});

test('missing model or preset is safe and exposes render fallback flags', () => {
  const vehicle = createSu7UltraIntegration({ physicsStep: fakeVehC, preset: null, modelAvailable: false });
  const frame = vehicle.step({ input: { throttle: 1 }, dt: 0.1 });
  assert.equal(frame.render.presetFallback, true);
  assert.equal(frame.render.modelFallback, true);
  assert.equal(frame.physics.curSpd, 0.8);
});
