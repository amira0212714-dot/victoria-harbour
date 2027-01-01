/**
 * VEH-01 Xiaomi SU7 Ultra integration boundary.
 *
 * This module does not reimplement VEH-C and never writes a world transform.
 * Inject the existing VEH-C step function at runtime. A legacy step function can
 * be injected for the old-physics feature flag fallback.
 */
export const VEH_C_EXPECTED_COMMIT = 'a95f1324beba6d6816fc8384b0a33b21d997f1af';
export const BASELINE_COMMIT = '6a721a6fdc4c8880097254128b7930a589b77039';
export const FEATURE_FLAG = 'vehicleIntegration.xiaomiSu7Ultra';

export const SU7_ULTRA_PRESET = Object.freeze({
  id: 'xiaomi-su7-ultra',
  modelPath: 'v7.3/game/source/vehicle-integration/assets/xiaomi-su7-ultra/source/xiaomi_su7_ultra_nurburgring.gltf',
  forwardAxis: '-Z',
  upAxis: '+Y',
  assetScale: Object.freeze([1, 1, 1]),
  gameUnitsPerMeter: 1,
  wheelRadius: 0.3614256531,
  maxSteerRadians: 0.55,
  wheels: Object.freeze([
    Object.freeze({ id: 'front-left', node: 'wheel_lf.child_41', center: Object.freeze([-0.8634802327, 0.2416657507, -1.4472023398]), steer: true }),
    Object.freeze({ id: 'front-right', node: 'wheel_lf.child.002_43', center: Object.freeze([0.8632790074, 0.2416657507, -1.4472023398]), steer: true }),
    Object.freeze({ id: 'rear-left', node: 'wheel_lf.child.001_42', center: Object.freeze([-0.8652311787, 0.2383118421, 1.5458675474]), steer: false }),
    Object.freeze({ id: 'rear-right', node: 'wheel_lf.child.003_44', center: Object.freeze([0.8597741351, 0.2383118421, 1.5458675474]), steer: false })
  ]),
  lights: Object.freeze({
    headlights: Object.freeze(['headlight_l_14', 'headlight_r_15']),
    brake: Object.freeze(['brakelight_7']),
    reverse: Object.freeze(['reversinglight_l_36', 'reversinglight_r_37']),
    tail: Object.freeze(['taillight_l_39', 'taillight_r_40']),
    indicators: Object.freeze(['indicator_lf_21', 'indicator_rf_23', 'indicator_lr_22', 'indicator_rr_24'])
  }),
  camera: Object.freeze({
    seatAnchor: Object.freeze([-0.3906420842, 1.02, -0.3027135432]),
    lookDirection: Object.freeze([0, 0, -1]),
    calibrationStatus: 'provisional'
  })
});

const ZERO = Object.freeze([0, 0, 0]);

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, finite(value, min)));
}

function vector3(value) {
  if (!Array.isArray(value) || value.length < 3) return [0, 0, 0];
  return [finite(value[0]), finite(value[1]), finite(value[2])];
}

/**
 * VEH-C input contract.
 * throttle/brake are 0..1, steer is -1..1, and reverse is an explicit mode.
 */
export function normalizeVehicleInput(input = {}) {
  return Object.freeze({
    throttle: clamp(finite(input.throttle, 0), 0, 1),
    brake: clamp(finite(input.brake, 0), 0, 1),
    steer: clamp(finite(input.steer, 0), -1, 1),
    handbrake: Boolean(input.handbrake),
    reverse: Boolean(input.reverse),
    headlights: Boolean(input.headlights),
    leftIndicator: Boolean(input.leftIndicator),
    rightIndicator: Boolean(input.rightIndicator)
  });
}

export function stoppedState(previous = {}) {
  return {
    curSpd: 0,
    latSpd: 0,
    yaw: finite(previous.yaw),
    yawRate: 0,
    displacement: [0, 0, 0],
    reverse: Boolean(previous.reverse)
  };
}

/**
 * State reset is intentionally shared by collision, teleport, forced stop, and
 * reverse-mode transition. The host remains owner of the world transform.
 */
export function resetVehicleState(previous = {}, reason = 'explicit') {
  return {
    ...stoppedState(previous),
    resetReason: reason,
    stateReset: true
  };
}

function normalizePhysicsOutput(result = {}, previous = {}) {
  return {
    curSpd: finite(result.curSpd, finite(previous.curSpd)),
    latSpd: finite(result.latSpd, finite(previous.latSpd)),
    yaw: finite(result.yaw, finite(previous.yaw)),
    yawRate: finite(result.yawRate, finite(previous.yawRate)),
    displacement: vector3(result.displacement),
    reverse: Boolean(result.reverse ?? previous.reverse)
  };
}

function lightState(input) {
  return {
    headlights: input.headlights,
    brake: input.brake > 0.05,
    reverse: input.reverse,
    tail: input.headlights || input.brake > 0.05,
    leftIndicator: input.leftIndicator,
    rightIndicator: input.rightIndicator
  };
}

function wheelVisualState(physics, input, dt, preset) {
  const displacement = vector3(physics.displacement);
  // Model forward is -Z. This scalar is used only for wheel animation.
  const signedLongitudinalDistance = -displacement[2];
  const spinDelta = signedLongitudinalDistance / preset.wheelRadius;
  const steerRadians = input.steer * preset.maxSteerRadians;
  return preset.wheels.map((wheel) => ({
    id: wheel.id,
    node: wheel.node,
    steerRadians: wheel.steer ? steerRadians : 0,
    spinDeltaRadians: spinDelta,
    dtSeconds: dt
  }));
}

function safeFallbackState(previous = {}) {
  return {
    ...stoppedState(previous),
    fallback: true
  };
}

/**
 * Create an isolated integration object. The injected physics functions must
 * return VEH-C's output contract. No position or rotation is mutated here.
 */
export function createSu7UltraIntegration({
  physicsStep = null,
  legacyPhysicsStep = null,
  preset = SU7_ULTRA_PRESET,
  featureEnabled = true,
  modelAvailable = true
} = {}) {
  const presetFallback = !preset || !Array.isArray(preset.wheels) || !preset.camera;
  const activePreset = presetFallback ? SU7_ULTRA_PRESET : preset;
  const modelFallback = modelAvailable === false;
  let state = stoppedState();
  let lastOutput = safeFallbackState(state);

  function reset(reason = 'explicit') {
    state = resetVehicleState(state, reason);
    lastOutput = { ...state, fallback: false };
    return { ...lastOutput };
  }

  function step({ input: rawInput = {}, dt = 0, context = {} } = {}) {
    const input = normalizeVehicleInput(rawInput);
    const deltaSeconds = Math.max(0, finite(dt));

    if (context.resetReason) reset(context.resetReason);
    if (input.reverse !== Boolean(state.reverse)) reset('reverseToggle');

    if (!featureEnabled) {
      state = safeFallbackState(state);
      lastOutput = { ...state, fallback: true, reason: 'featureDisabled' };
      return makeFrame(lastOutput, input, deltaSeconds, activePreset, true, presetFallback, modelFallback);
    }

    const fn = typeof physicsStep === 'function' ? physicsStep : legacyPhysicsStep;
    let physics;
    let usedFallback = typeof physicsStep !== 'function';

    if (fn) {
      try {
        physics = normalizePhysicsOutput(fn({
          input,
          dt: deltaSeconds,
          state: { ...state },
          preset,
          context
        }), state);
      } catch (error) {
        physics = safeFallbackState(state);
        usedFallback = true;
        physics.fallbackError = error instanceof Error ? error.message : String(error);
      }
    } else {
      physics = safeFallbackState(state);
      usedFallback = true;
    }

    state = { ...state, ...physics, stateReset: false };
    lastOutput = { ...state, fallback: usedFallback };
    return makeFrame(lastOutput, input, deltaSeconds, activePreset, usedFallback, presetFallback, modelFallback);
  }

  function makeFrame(physics, input, dt, activePreset, usedFallback, presetWasFallback, modelWasFallback) {
    return {
      physics: { ...physics },
      render: {
        wheelVisuals: wheelVisualState(physics, input, dt, activePreset),
        lights: lightState(input),
        camera: { ...activePreset.camera },
        presetFallback: presetWasFallback,
        modelFallback: modelWasFallback
      },
      applyDisplacement: false,
      translationOwner: 'VEH-C',
      usedFallback,
      featureFlag: FEATURE_FLAG
    };
  }

  return Object.freeze({
    step,
    reset,
    getState: () => ({ ...state }),
    getLastOutput: () => ({ ...lastOutput }),
    contract: Object.freeze({
      expectedVehCCommit: VEH_C_EXPECTED_COMMIT,
      baselineCommit: BASELINE_COMMIT,
      inputNames: Object.freeze(['throttle', 'brake', 'steer', 'handbrake', 'reverse']),
      outputNames: Object.freeze(['curSpd', 'latSpd', 'yaw', 'yawRate', 'displacement']),
      translationOwner: 'VEH-C',
      duplicateMovementGuard: true
    })
  });
}
