/**
 * 《維港風雲》平面車輛物理模組 (Task: VEH-C)
 * 純 ES Module、零外部依賴、SI 單位、支援低速運動學/高速動力學平滑過渡之平面 Bicycle Model。
 */

const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;
const TWO_PI = Math.PI * 2;

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function finiteOr(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function wrapAngle(rad) {
  if (!Number.isFinite(rad)) return 0;
  let a = (rad + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * 飽和輪胎側向力（簡化 Pacejka 曲線：線性區剛性精確為 Ca，峰值達 Fmax，大滑移角保留約 89% 滑動抓地）
 */
function computeLateralTireForce(slipAngle, corneringStiffness, maxForce) {
  if (maxForce <= 1e-6) return 0;
  const x = (corneringStiffness * slipAngle) / maxForce;
  const C = 1.3;
  const B = 1 / C;
  const E = -0.3;
  const bx = B * x;
  const inner = bx - E * (bx - Math.atan(bx));
  return maxForce * Math.sin(C * Math.atan(inner));
}

/**
 * 香港常見車型預設參數（SI 單位）
 * 0–100 km/h (27.78 m/s) 目標區間：
 * - supercar:  2.5–3.5 s
 * - luxury:    4.0–6.0 s
 * - taxi_van: 11.0–14.0 s
 * - minibus:  18.0–22.0 s
 * - bus:      25.0–35.0 s
 */
export const VEHICLE_PRESETS = Object.freeze({
  supercar: Object.freeze({
    name: 'supercar',
    mass: 1550,
    lf: 1.45,
    lr: 1.20,
    cgHeight: 0.44,
    inertiaFactor: 1.02,
    maxDriveForce: 15200,
    maxPower: 415000,
    maxBrakeForce: 17500,
    maxSpeed: 92,
    maxReverseSpeed: 15,
    reverseForceRatio: 0.45,
    cdA: 0.68,
    rollingResistance: 0.014,
    engineBrakeForce: 1400,
    tireGrip: 1.22,
    driveFrontBias: 0.30, // AWD 偏後驅
    driveEfficiency: 0.90,
    brakeFrontBias: 0.64,
    corneringStiffnessFront: 15.0,
    corneringStiffnessRear: 17.2,
    maxSteerLow: 0.50,
    minSteerHigh: 0.045,
    steerSpeedRef: 13.0,
    steerRate: 3.2,
    steerCenterRate: 4.2,
    throttleResponse: 18,
    handbrakeRearGripLoss: 0.64,
    handbrakeDragRatio: 0.78,
    pitchGain: 0.024,
    rollGain: 0.032,
    maxVisualPitch: 0.045,
    maxVisualRoll: 0.055,
    suspensionResponse: 12,
  }),

  luxury: Object.freeze({
    name: 'luxury',
    mass: 2100,
    lf: 1.42,
    lr: 1.53,
    cgHeight: 0.58,
    inertiaFactor: 1.12,
    maxDriveForce: 14500,
    maxPower: 225000,
    maxBrakeForce: 20500,
    maxSpeed: 68,
    maxReverseSpeed: 13,
    reverseForceRatio: 0.45,
    cdA: 0.85,
    rollingResistance: 0.014,
    engineBrakeForce: 1500,
    tireGrip: 1.08,
    driveFrontBias: 0.35, // AWD
    driveEfficiency: 0.86,
    brakeFrontBias: 0.66,
    corneringStiffnessFront: 13.5,
    corneringStiffnessRear: 15.6,
    maxSteerLow: 0.56,
    minSteerHigh: 0.05,
    steerSpeedRef: 12.5,
    steerRate: 2.7,
    steerCenterRate: 3.6,
    throttleResponse: 15,
    handbrakeRearGripLoss: 0.62,
    handbrakeDragRatio: 0.75,
    pitchGain: 0.042,
    rollGain: 0.062,
    maxVisualPitch: 0.07,
    maxVisualRoll: 0.09,
    suspensionResponse: 9,
  }),

  taxi_van: Object.freeze({
    name: 'taxi_van',
    mass: 1850,
    lf: 1.32,
    lr: 1.43,
    cgHeight: 0.62,
    inertiaFactor: 1.15,
    maxDriveForce: 6800,
    maxPower: 76500,
    maxBrakeForce: 15500,
    maxSpeed: 46,
    maxReverseSpeed: 11,
    reverseForceRatio: 0.55,
    cdA: 1.06,
    rollingResistance: 0.015,
    engineBrakeForce: 1200,
    tireGrip: 0.96,
    driveFrontBias: 0.0, // RWD
    driveEfficiency: 1.0,
    brakeFrontBias: 0.68,
    corneringStiffnessFront: 12.4,
    corneringStiffnessRear: 14.4,
    maxSteerLow: 0.62,
    minSteerHigh: 0.055,
    steerSpeedRef: 11.5,
    steerRate: 2.5,
    steerCenterRate: 3.3,
    throttleResponse: 13,
    handbrakeRearGripLoss: 0.72,
    handbrakeDragRatio: 0.75,
    pitchGain: 0.05,
    rollGain: 0.075,
    maxVisualPitch: 0.08,
    maxVisualRoll: 0.11,
    suspensionResponse: 8,
  }),

  minibus: Object.freeze({
    name: 'minibus',
    mass: 4200,
    lf: 1.88,
    lr: 2.05,
    cgHeight: 0.88,
    inertiaFactor: 1.20,
    maxDriveForce: 11500,
    maxPower: 118000,
    maxBrakeForce: 29500,
    maxSpeed: 36,
    maxReverseSpeed: 9,
    reverseForceRatio: 0.55,
    cdA: 2.70,
    rollingResistance: 0.015,
    engineBrakeForce: 2600,
    tireGrip: 0.88,
    driveFrontBias: 0.0, // RWD
    driveEfficiency: 1.0,
    brakeFrontBias: 0.65,
    corneringStiffnessFront: 11.2,
    corneringStiffnessRear: 13.2,
    maxSteerLow: 0.64,
    minSteerHigh: 0.055,
    steerSpeedRef: 10.5,
    steerRate: 2.0,
    steerCenterRate: 2.7,
    throttleResponse: 11,
    handbrakeRearGripLoss: 0.58,
    handbrakeDragRatio: 0.70,
    pitchGain: 0.055,
    rollGain: 0.088,
    maxVisualPitch: 0.085,
    maxVisualRoll: 0.125,
    suspensionResponse: 7,
  }),

  bus: Object.freeze({
    name: 'bus',
    mass: 14500,
    lf: 3.40,
    lr: 2.80,
    cgHeight: 1.38,
    inertiaFactor: 1.26,
    maxDriveForce: 29000,
    maxPower: 285000,
    maxBrakeForce: 88000,
    maxSpeed: 33.5,
    maxReverseSpeed: 7.5,
    reverseForceRatio: 0.50,
    cdA: 6.85,
    rollingResistance: 0.014,
    engineBrakeForce: 8500,
    tireGrip: 0.82,
    driveFrontBias: 0.0, // 後置引擎後驅
    driveEfficiency: 1.0,
    brakeFrontBias: 0.60,
    corneringStiffnessFront: 10.5,
    corneringStiffnessRear: 12.6,
    maxSteerLow: 0.66,
    minSteerHigh: 0.05,
    steerSpeedRef: 9.5,
    steerRate: 1.5,
    steerCenterRate: 2.1,
    throttleResponse: 9,
    handbrakeRearGripLoss: 0.50,
    handbrakeDragRatio: 0.65,
    pitchGain: 0.058,
    rollGain: 0.105,
    maxVisualPitch: 0.09,
    maxVisualRoll: 0.145,
    suspensionResponse: 5.5,
  }),
});

const PRESET_ALIASES = Object.freeze({
  luxury_suv: 'luxury',
  suv: 'luxury',
  sedan: 'luxury',
  taxi: 'taxi_van',
  van: 'taxi_van',
});

const DEFAULT_ENV_CONFIG = Object.freeze({
  frontLateralBalance: 0.80, // provisional arcade handling balance; validate in game
  wetness: 0, // 0 = 乾地, 1 = 暴雨濕地
  wetGripLoss: 0.32, // 滿濕地抓地折減比例
  surfaceGrip: 1.0, // 路面基礎摩擦倍率
  flatTires: Object.freeze({ fl: false, fr: false, rl: false, rr: false }),
  flatGripLossPerTire: 0.30, // 單輪爆胎對該軸側向/驅動抓地折減
  flatRollingAddPerTire: 0.018, // 單輪爆胎額外滾阻係數
  flatPowerLossPerTire: 0.14, // 單輪爆胎動力折減
  flatFrontPullAngle: 0.022, // 單側前輪爆胎偏向角 (rad)
  maxFrameDt: 0.1, // 單幀最大允許步長 (s)，防止背景切回暴衝
  targetSubStepDt: 1 / 120, // 內部受限子步長上限 (s)
});

/**
 * 建立車輛配置（支援預設名稱或自訂覆寫）
 */
export function createVehicleConfig(presetOrCustom = 'taxi_van', overrides = {}) {
  let base = VEHICLE_PRESETS.taxi_van;
  let custom = overrides;

  if (typeof presetOrCustom === 'string') {
    const key = PRESET_ALIASES[presetOrCustom] || presetOrCustom;
    if (!VEHICLE_PRESETS[key]) {
      throw new Error(`Unknown vehicle preset: "${presetOrCustom}"`);
    }
    base = VEHICLE_PRESETS[key];
  } else if (presetOrCustom && typeof presetOrCustom === 'object') {
    const key = PRESET_ALIASES[presetOrCustom.preset] || presetOrCustom.preset;
    if (key && VEHICLE_PRESETS[key]) {
      base = VEHICLE_PRESETS[key];
    }
    custom = { ...presetOrCustom, ...overrides };
  }

  const merged = {
    ...DEFAULT_ENV_CONFIG,
    ...base,
    ...custom,
  };

  merged.flatTires = {
    fl: Boolean(merged.flatTires?.fl),
    fr: Boolean(merged.flatTires?.fr),
    rl: Boolean(merged.flatTires?.rl),
    rr: Boolean(merged.flatTires?.rr),
  };

  merged.wheelbase = merged.lf + merged.lr;
  merged.yawInertia =
    finiteOr(custom?.yawInertia, 0) > 0
      ? custom.yawInertia
      : merged.mass * merged.lf * merged.lr * merged.inertiaFactor;

  return merged;
}

const DEFAULT_VEHICLE_CONFIG = createVehicleConfig('taxi_van');

/**
 * 建立初始車輛狀態（全 SI 單位）
 */
export function createVehicleState(initial = {}) {
  const curSpd = finiteOr(initial.curSpd, 0);
  const latSpd = finiteOr(initial.latSpd, 0);
  return {
    x: finiteOr(initial.x, 0),
    y: finiteOr(initial.y, 0),
    curSpd,
    latSpd,
    yaw: wrapAngle(finiteOr(initial.yaw, 0)),
    yawRate: finiteOr(initial.yawRate, 0),
    steerAngle: finiteOr(initial.steerAngle, 0),
    speed: Math.hypot(curSpd, latSpd),
    longAccel: 0,
    latAccel: 0,
    slipAngleFront: 0,
    slipAngleRear: 0,
    skidIntensity: 0,
    visualPitch: finiteOr(initial.visualPitch, 0),
    visualRoll: finiteOr(initial.visualRoll, 0),
    throttleApplied: clamp(finiteOr(initial.throttleApplied, 0), 0, 1),
    physicsRemainder: Math.max(0, finiteOr(initial.physicsRemainder, 0)),
  };
}

/**
 * 重設現有狀態物件（零配置重用）
 */
export function resetVehicleState(state, initial = {}) {
  const fresh = createVehicleState(initial);
  return Object.assign(state, fresh);
}

/**
 * 計算車速相關的最大轉向角 (rad)
 */
export function getMaxSteerAngle(absForwardSpeed, config) {
  const ratio = absForwardSpeed / Math.max(config.steerSpeedRef, 0.5);
  return (
    config.minSteerHigh +
    (config.maxSteerLow - config.minSteerHigh) / (1 + Math.pow(ratio, 1.85))
  );
}

function sanitizeState(state) {
  state.x = finiteOr(state.x, 0);
  state.y = finiteOr(state.y, 0);
  state.curSpd = finiteOr(state.curSpd, 0);
  state.latSpd = finiteOr(state.latSpd, 0);
  state.yaw = wrapAngle(finiteOr(state.yaw, 0));
  state.yawRate = finiteOr(state.yawRate, 0);
  state.steerAngle = finiteOr(state.steerAngle, 0);
  state.visualPitch = finiteOr(state.visualPitch, 0);
  state.visualRoll = finiteOr(state.visualRoll, 0);
  state.throttleApplied = clamp(finiteOr(state.throttleApplied, 0), 0, 1);
}

/**
 * 推進車輛物理狀態一個時間步 (原地更新 state 並回傳 state，適合手機高頻呼叫)
 *
 * @param {object} state     車輛狀態物件 (由 createVehicleState 建立)
 * @param {object} input     控制輸入 { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: 0..1, reverse: boolean }
 * @param {object} config    車輛配置 (由 createVehicleConfig 建立)
 * @param {number} dt        幀時間步長 (秒)
 * @param {object} [env]     選填即時環境/損壞覆寫 { wetness, surfaceGrip, flatTires }
 */
export function stepVehicle(state, input = {}, config, dt, env) {
  sanitizeState(state);

  if (!Number.isFinite(dt) || dt <= 0) {
    state.speed = Math.hypot(state.curSpd, state.latSpd);
    return state;
  }

  const cfg = config || DEFAULT_VEHICLE_CONFIG;
  const L = (cfg.lf || 1.32) + (cfg.lr || 1.43);
  const Iz = cfg.yawInertia || cfg.mass * cfg.lf * cfg.lr * (cfg.inertiaFactor || 1.15);

  // 正規化輸入
  const rawThrottle = clamp(finiteOr(input?.throttle, 0), 0, 1);
  const rawBrake = clamp(finiteOr(input?.brake, 0), 0, 1);
  const rawSteer = clamp(finiteOr(input?.steer, 0), -1, 1);
  const rawHandbrake = clamp(finiteOr(input?.handbrake, 0), 0, 1);
  const wantReverse = Boolean(input?.reverse);

  // 環境與爆胎參數計算
  const wetness = clamp(finiteOr(env?.wetness, cfg.wetness), 0, 1);
  const surfaceGrip = clamp(finiteOr(env?.surfaceGrip, cfg.surfaceGrip), 0.1, 2.0);
  const flats = env?.flatTires || cfg.flatTires || DEFAULT_ENV_CONFIG.flatTires;
  const flFlat = flats.fl ? 1 : 0;
  const frFlat = flats.fr ? 1 : 0;
  const rlFlat = flats.rl ? 1 : 0;
  const rrFlat = flats.rr ? 1 : 0;
  const frontFlatCount = flFlat + frFlat;
  const rearFlatCount = rlFlat + rrFlat;
  const totalFlats = frontFlatCount + rearFlatCount;

  const wetFactor = 1 - wetness * cfg.wetGripLoss;
  const baseMu = cfg.tireGrip * surfaceGrip * wetFactor;
  const muFront = Math.max(0.18, baseMu * (1 - frontFlatCount * cfg.flatGripLossPerTire));
  const muRear = Math.max(0.18, baseMu * (1 - rearFlatCount * cfg.flatGripLossPerTire));
  const muRearLat = Math.max(0.12, muRear * (1 - rawHandbrake * cfg.handbrakeRearGripLoss));

  const effRollingCoeff = cfg.rollingResistance + totalFlats * cfg.flatRollingAddPerTire;
  const powerScale = Math.max(0.35, 1 - totalFlats * cfg.flatPowerLossPerTire);
  const frontPullBias = (frFlat - flFlat) * cfg.flatFrontPullAngle;

  // 受限子步長切分（兼顧不同幀率一致性與手機效能）
  // Fixed physics ticks with remainder; rendering FPS no longer changes the integrator.
  const clampedDt = Math.min(dt, clamp(finiteOr(cfg.maxFrameDt, 0.1), 1 / 120, 0.1));
  const h = clamp(finiteOr(cfg.targetSubStepDt, 1 / 120), 1 / 480, 1 / 120);
  const accumulated = clampedDt + clamp(finiteOr(state.physicsRemainder, 0), 0, h);
  const steps = Math.floor((accumulated + 1e-10) / h);
  state.physicsRemainder = Math.max(0, accumulated - steps * h);

  const FzFrontStatic = (cfg.mass * GRAVITY * cfg.lr) / L;
  const FzRearStatic = (cfg.mass * GRAVITY * cfg.lf) / L;
  const Caf = cfg.corneringStiffnessFront * FzFrontStatic * (0.88 + 0.12 * wetFactor);
  const Car = cfg.corneringStiffnessRear * FzRearStatic * (0.88 + 0.12 * wetFactor);

  for (let stepIdx = 0; stepIdx < steps; stepIdx++) {
    let u = state.curSpd;
    let v = state.latSpd;
    let r = state.yawRate;

    // 1. 漸進轉向與自動回正
    const maxSteer = getMaxSteerAngle(Math.abs(u), cfg);
    const steerTarget = rawSteer * maxSteer;
    const steerDiff = steerTarget - state.steerAngle;
    const isCentering =
      Math.abs(rawSteer) < 0.01 || steerTarget * state.steerAngle < 0;
    const speedCenterBoost = 0.45 + 0.55 * clamp(Math.abs(u) / 5.0, 0, 1);
    const activeSteerRate = isCentering
      ? Math.max(cfg.steerRate, cfg.steerCenterRate * speedCenterBoost)
      : cfg.steerRate;
    const maxDeltaSteer = activeSteerRate * h;

    if (Math.abs(steerDiff) <= maxDeltaSteer) {
      state.steerAngle = steerTarget;
    } else {
      state.steerAngle += Math.sign(steerDiff) * maxDeltaSteer;
    }
    state.steerAngle = clamp(state.steerAngle, -maxSteer, maxSteer);

    // 單側前輪爆胎在行駛時產生微幅拉扯偏向
    const pullScale = clamp(Math.abs(u) / 3.0, 0, 1);
    const effSteer = clamp(
      state.steerAngle + frontPullBias * pullScale,
      -cfg.maxSteerLow,
      cfg.maxSteerLow
    );

    // 2. 換向保護：前進時掛倒檔踩油門（或倒車時掛前進檔踩油門）先轉為煞車直到接近靜止
    let driveThrottle = rawThrottle;
    let extraReverseBrake = 0;
    if (wantReverse && u > 0.4 && rawThrottle > 0) {
      driveThrottle = 0;
      extraReverseBrake = rawThrottle;
    } else if (!wantReverse && u < -0.4 && rawThrottle > 0) {
      driveThrottle = 0;
      extraReverseBrake = rawThrottle;
    }

    const throttleAlpha = 1 - Math.exp(-cfg.throttleResponse * h);
    state.throttleApplied += (driveThrottle - state.throttleApplied) * throttleAlpha;
    const effBrakeInput = clamp(rawBrake + extraReverseBrake, 0, 1);

    // 3. 準靜態縱向荷重轉移
    const prevAx = clamp(state.longAccel, -1.2 * GRAVITY, 1.2 * GRAVITY);
    const loadTransfer = clamp(
      (cfg.mass * prevAx * cfg.cgHeight) / L,
      -0.35 * cfg.mass * GRAVITY,
      0.35 * cfg.mass * GRAVITY
    );
    const FzFront = Math.max(0.15 * cfg.mass * GRAVITY, FzFrontStatic - loadTransfer);
    const FzRear = Math.max(0.15 * cfg.mass * GRAVITY, FzRearStatic + loadTransfer);

    // 4. 縱向驅動力與阻力
    const frontDriveGrip = muFront * FzFront;
    const rearDriveGrip = muRear * FzRear;
    const maxDriveTraction =
      cfg.driveFrontBias > 0 && cfg.driveFrontBias < 1
        ? (frontDriveGrip + rearDriveGrip) * cfg.driveEfficiency
        : cfg.driveFrontBias >= 1
          ? frontDriveGrip * cfg.driveEfficiency
          : rearDriveGrip * cfg.driveEfficiency;

    let driveForce = 0;
    if (state.throttleApplied > 1e-4) {
      const absU = Math.abs(u);
      if (!wantReverse) {
        const powerForce = (cfg.maxPower * powerScale) / Math.max(absU, 1.0);
        let rawEngineForce = Math.min(cfg.maxDriveForce * powerScale, powerForce);
        if (absU > 0.92 * cfg.maxSpeed) {
          rawEngineForce *= clamp((cfg.maxSpeed - absU) / (0.08 * cfg.maxSpeed), 0, 1);
        }
        driveForce = state.throttleApplied * Math.min(rawEngineForce, maxDriveTraction);
      } else {
        const revMaxForce = cfg.maxDriveForce * cfg.reverseForceRatio * powerScale;
        const revPowerForce =
          (cfg.maxPower * cfg.reverseForceRatio * powerScale) / Math.max(absU, 1.0);
        let rawRevForce = Math.min(revMaxForce, revPowerForce);
        if (absU > 0.85 * cfg.maxReverseSpeed) {
          rawRevForce *= clamp(
            (cfg.maxReverseSpeed - absU) / (0.15 * cfg.maxReverseSpeed),
            0,
            1
          );
        }
        driveForce = -state.throttleApplied * Math.min(rawRevForce, maxDriveTraction);
      }
    }

    const aeroDrag = 0.5 * AIR_DENSITY * cfg.cdA * u * Math.abs(u);
    const maxFootBrakeGrip = muFront * FzFront + muRear * FzRear;
    const footBrakeMag = effBrakeInput * Math.min(cfg.maxBrakeForce, maxFootBrakeGrip);
    const handbrakeMag = rawHandbrake * muRear * FzRear * cfg.handbrakeDragRatio;
    const rollingMag = effRollingCoeff * cfg.mass * GRAVITY;
    const engineBrakeMag = (1 - state.throttleApplied) * cfg.engineBrakeForce *
      clamp(Math.abs(u) / 3.0, 0, 1);

    // Service brake, rear handbrake and engine braking share each axle's tyre budget.
    // Aerodynamic drag and rolling resistance are separate from tyre braking.
    const frontBrake = Math.min(frontDriveGrip,
      footBrakeMag * cfg.brakeFrontBias + engineBrakeMag * cfg.driveFrontBias);
    const rearBrake = Math.min(rearDriveGrip,
      footBrakeMag * (1 - cfg.brakeFrontBias) + handbrakeMag + engineBrakeMag * (1 - cfg.driveFrontBias));
    const tyreBrake = frontBrake + rearBrake;
    const totalPassiveStopForce = tyreBrake + rollingMag;

    // Consistent axle braking forces used for the combined longitudinal/lateral budget.
    const activeBrakeScale = Math.abs(u) > 0.05 ?
      Math.min(1, Math.abs(u) * cfg.mass / Math.max(tyreBrake * h, 1e-9)) : 0;
    const FxFrontLong = driveForce * cfg.driveFrontBias - Math.sign(u || 1) * frontBrake * activeBrakeScale;
    const FxRearLong = driveForce * (1 - cfg.driveFrontBias) - Math.sign(u || 1) * rearBrake * activeBrakeScale;

    // 5. 摩擦圓與前後輪側滑角 / 飽和側向力
    const rhoFront = clamp(Math.abs(FxFrontLong) / (muFront * FzFront + 1), 0, 0.88);
    const rhoRear = clamp(Math.abs(FxRearLong) / (muRear * FzRear + 1), 0, 0.92);

    const FyFrontMax = muFront * FzFront * Math.sqrt(1 - rhoFront * rhoFront) *
      clamp(finiteOr(cfg.frontLateralBalance, 0.8), 0.5, 1);
    const FyRearMax = muRearLat * FzRear * Math.sqrt(1 - rhoRear * rhoRear);

    const cosSteer = Math.cos(effSteer);
    const sinSteer = Math.sin(effSteer);

    // 前輪局部座標速度
    const vFrontY = v + cfg.lf * r;
    const vFwLong = u * cosSteer + vFrontY * sinSteer;
    const vFwLat = -u * sinSteer + vFrontY * cosSteer;
    const vRearLat = v - cfg.lr * r;

    const vReg = 2.6; // 低速分母正則化，保證顯式積分特徵值穩定
    const alphaFront = Math.atan2(vFwLat, Math.abs(vFwLong) + vReg);
    const alphaRear = Math.atan2(vRearLat, Math.abs(u) + vReg);

    const FyFrontWheel = -computeLateralTireForce(alphaFront, Caf, FyFrontMax);
    const FyRear = -computeLateralTireForce(alphaRear, Car, FyRearMax);

    // 投影回車體座標
    const FyFrontBody = FyFrontWheel * cosSteer;
    const FxSteerScrub = -FyFrontWheel * sinSteer;

    // 6. 剛體保範數旋轉耦合 + 縱向更新（防止急煞過零震盪）
    const rotAngle = r * h;
    const cosRot = Math.cos(rotAngle);
    const sinRot = Math.sin(rotAngle);
    const uRot = u * cosRot + v * sinRot;
    const vRot = -u * sinRot + v * cosRot;

    const uAfterActive = uRot + ((driveForce - aeroDrag + FxSteerScrub) / cfg.mass) * h;
    const maxPassiveDeltaU = (totalPassiveStopForce / cfg.mass) * h;

    let uNext;
    if (
      Math.abs(uAfterActive) <= maxPassiveDeltaU &&
      Math.abs(driveForce) <= totalPassiveStopForce
    ) {
      uNext = 0;
    } else {
      uNext = uAfterActive - Math.sign(uAfterActive) * maxPassiveDeltaU;
    }

    // 動力學側向與偏航更新
    const vDyn = vRot + ((FyFrontBody + FyRear) / cfg.mass) * h;
    const rDyn = r + ((cfg.lf * FyFrontBody - cfg.lr * FyRear) / Iz) * h;

    // 7. 低速運動學 <-> 高速動力學平滑混合（消除極低速/停止數值抖動與翻轉）
    const dynBlend = smoothstep(1.0, 3.6, Math.hypot(uNext, vRot * 1.8));
    const rKin = (uNext / L) * Math.tan(effSteer);
    const vKin = cfg.lr * rKin;

    let vNext;
    let rNext;
    if (dynBlend >= 0.999) {
      vNext = vDyn;
      rNext = rDyn;
    } else {
      const kinDamp = 1 - Math.exp(-18 * h);
      // Even the low-speed kinematic blend must respect available lateral grip.
      const maxDv = muRear * GRAVITY * h;
      const vKinStep = vRot + clamp((vKin - vRot) * kinDamp, -maxDv, maxDv);
      const rKinStep = r + (rKin - r) * kinDamp;
      vNext = vKinStep * (1 - dynBlend) + vDyn * dynBlend;
      rNext = rKinStep * (1 - dynBlend) + rDyn * dynBlend;
    }

    // 完全靜止鎖定
    if (
      uNext === 0 &&
      Math.abs(driveForce) <= totalPassiveStopForce &&
      Math.abs(vNext) < 0.03 &&
      Math.abs(rNext) < 0.02
    ) {
      vNext = 0;
      rNext = 0;
    }

    // 8. 車體加速度、視覺俯仰與側傾（僅視覺參數，不回饋碰撞）
    const longAccel = (uNext - uRot) / h;
    const latAccel = (vNext - vRot) / h + uNext * rNext;

    const targetPitch = clamp(
      (longAccel / GRAVITY) * cfg.pitchGain,
      -cfg.maxVisualPitch,
      cfg.maxVisualPitch
    );
    const targetRoll = clamp(
      (latAccel / GRAVITY) * cfg.rollGain,
      -cfg.maxVisualRoll,
      cfg.maxVisualRoll
    );
    const suspAlpha = 1 - Math.exp(-cfg.suspensionResponse * h);
    state.visualPitch += (targetPitch - state.visualPitch) * suspAlpha;
    state.visualRoll += (targetRoll - state.visualRoll) * suspAlpha;

    // 9. 世界座標與朝向積分（梯形中點朝向）
    const midYaw = state.yaw + 0.5 * rNext * h;
    const cosYaw = Math.cos(midYaw);
    const sinYaw = Math.sin(midYaw);
    state.x += (uNext * cosYaw - vNext * sinYaw) * h;
    state.y += (uNext * sinYaw + vNext * cosYaw) * h;
    state.yaw = wrapAngle(state.yaw + rNext * h);

    state.curSpd = uNext;
    // The limit may tighten during acceleration inside the tick.
    const nextMaxSteer = getMaxSteerAngle(Math.abs(uNext), cfg);
    state.steerAngle = clamp(state.steerAngle, -nextMaxSteer, nextMaxSteer);
    state.latSpd = vNext;
    state.yawRate = rNext;
    state.longAccel = longAccel;
    state.latAccel = latAccel;

    const speedNow = Math.hypot(uNext, vNext);
    state.speed = speedNow;
    if (speedNow > 0.3) {
      state.slipAngleFront = alphaFront;
      state.slipAngleRear = alphaRear;
      const peakSlip = Math.max(Math.abs(alphaFront), Math.abs(alphaRear));
      state.skidIntensity = clamp((peakSlip - 0.08) / 0.35, 0, 1);
    } else {
      state.slipAngleFront = 0;
      state.slipAngleRear = 0;
      state.skidIntensity = 0;
    }
  }

  sanitizeState(state);
  state.speed = Math.hypot(state.curSpd, state.latSpd);
  return state;
}

