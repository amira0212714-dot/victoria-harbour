/**
 * 《維港風雲》車輛物理模組單元測試 (Task: VEH-C)
 * 執行方式：node vehicle-physics.test.mjs
 */

import assert from 'node:assert/strict';
import {
  VEHICLE_PRESETS,
  createVehicleConfig,
  createVehicleState,
  getMaxSteerAngle,
  stepVehicle,
} from './vehicle-physics.mjs';

const TARGET_100_KMH_MPS = 100 / 3.6; // 27.7778 m/s
let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`[FAIL] ${name}`);
    console.error(`       ${err.message}`);
  }
}

function assertAllFinite(state, label = '') {
  const keys = [
    'x',
    'y',
    'curSpd',
    'latSpd',
    'yaw',
    'yawRate',
    'steerAngle',
    'speed',
    'longAccel',
    'latAccel',
    'slipAngleFront',
    'slipAngleRear',
    'skidIntensity',
    'visualPitch',
    'visualRoll',
  ];
  for (const k of keys) {
    assert.ok(
      Number.isFinite(state[k]),
      `${label} state.${k} must be finite, got ${state[k]}`
    );
  }
}

function measure0To100(presetName, dt = 1 / 60, maxTime = 45) {
  const cfg = createVehicleConfig(presetName);
  const state = createVehicleState();
  let t = 0;
  while (t < maxTime && state.curSpd < TARGET_100_KMH_MPS) {
    stepVehicle(state, { throttle: 1, brake: 0, steer: 0, handbrake: 0 }, cfg, dt);
    t += dt;
    assertAllFinite(state, presetName);
  }
  return { time: t, state };
}

// 1. 起步與五種香港車型 0–100 km/h 加速目標測試
runTest('起步與 5 種車型 0–100 km/h 加速符合目標秒數區間', () => {
  const specs = [
    { preset: 'supercar', min: 2.5, max: 3.5 },
    { preset: 'luxury', min: 4.0, max: 6.0 },
    { preset: 'taxi_van', min: 11.0, max: 14.0 },
    { preset: 'minibus', min: 18.0, max: 22.0 },
    { preset: 'bus', min: 25.0, max: 35.0 },
  ];

  for (const { preset, min, max } of specs) {
    const { time, state } = measure0To100(preset);
    assert.ok(
      state.curSpd >= TARGET_100_KMH_MPS,
      `${preset} 未能達到 100 km/h (最終 ${state.curSpd.toFixed(2)} m/s)`
    );
    assert.ok(
      time >= min && time <= max,
      `${preset} 0–100 km/h 耗時 ${time.toFixed(2)}s 超出目標 [${min}, ${max}]s`
    );
    assert.ok(state.x > 0, `${preset} 前進位移應為正值`);
    assert.ok(state.visualPitch > 0, `${preset} 加速時應有正向車頭仰起視覺俯仰角`);
  }
});

// 2. 急煞與靜止鎖定測試（不倒退、不震盪）
runTest('急煞減速俯衝且煞停後持續踩煞車保持完全靜止', () => {
  const cfg = createVehicleConfig('luxury');
  const state = createVehicleState({ curSpd: 25 }); // 90 km/h
  const dt = 1 / 60;
  let sawNoseDive = false;
  let stopTime = -1;

  for (let i = 0; i < 600; i++) {
    stepVehicle(state, { throttle: 0, brake: 1, steer: 0 }, cfg, dt);
    if (state.visualPitch < -0.005) sawNoseDive = true;
    if (stopTime < 0 && state.curSpd === 0) {
      stopTime = (i + 1) * dt;
    }
    assert.ok(state.curSpd >= 0, `急煞不可變為倒車負速度: ${state.curSpd}`);
    assertAllFinite(state, 'emergency-brake');
  }

  assert.ok(sawNoseDive, '急煞時應產生車頭下沉視覺俯仰角 (visualPitch < 0)');
  assert.ok(stopTime > 1.5 && stopTime < 5.0, `煞停時間應在合理範圍，實際 ${stopTime}s`);
  assert.equal(state.curSpd, 0, '持續踩住煞車後 curSpd 應精確為 0');
  assert.equal(state.latSpd, 0);
  assert.equal(state.yawRate, 0);
});

// 3. 倒車與高速行進間掛倒檔保護測試
runTest('倒車加速、倒車轉向方向與前進掛倒檔先煞停保護', () => {
  const cfg = createVehicleConfig('taxi_van');
  const state = createVehicleState();
  const dt = 1 / 60;

  // 原地倒車 + 向右打方向盤 (steer: +1)
  for (let i = 0; i < 180; i++) {
    stepVehicle(state, { throttle: 1, steer: 0.6, reverse: true }, cfg, dt);
  }
  assert.ok(state.curSpd < -3 && state.curSpd >= -cfg.maxReverseSpeed - 0.1, '倒車速度應為受限負值');
  assert.ok(state.yawRate < 0, '倒車且正向轉舵時 yawRate 應為負值');

  // 高速前進 (15 m/s) 時直接切換 reverse: true + throttle: 1，應先減速過零再倒車
  const fwdState = createVehicleState({ curSpd: 15 });
  let crossedZeroCleanly = false;
  for (let i = 0; i < 360; i++) {
    const prevU = fwdState.curSpd;
    stepVehicle(fwdState, { throttle: 1, reverse: true }, cfg, dt);
    if (prevU >= 0 && fwdState.curSpd <= 0) crossedZeroCleanly = true;
    assertAllFinite(fwdState, 'reverse-transition');
  }
  assert.ok(crossedZeroCleanly && fwdState.curSpd < -1, '前進切倒車應平滑減速過零後再倒退');
});

// 4. 漸進轉向、自動回正與低速/停止穩定性測試
runTest('鍵盤滿舵漸進轉向、放開自動回正，原地打舵不漂移、低速轉彎穩定', () => {
  const cfg = createVehicleConfig('taxi_van');
  const state = createVehicleState();
  const dt = 1 / 60;

  // 單幀輸入滿舵不可瞬間跳到最大角度
  stepVehicle(state, { steer: 1 }, cfg, dt);
  assert.ok(
    state.steerAngle > 0 && state.steerAngle < cfg.maxSteerLow * 0.25,
    '單幀滿舵輸入必須漸進增加轉向角'
  );
  assert.equal(state.yawRate, 0, '原地靜止打方向盤不得產生 yawRate');
  assert.equal(state.yaw, 0, '原地靜止打方向盤不得改變車頭 yaw');

  // 持續打滿 1 秒後放開 1.5 秒應自動回正至 0
  for (let i = 0; i < 60; i++) stepVehicle(state, { steer: 1 }, cfg, dt);
  assert.ok(state.steerAngle > cfg.maxSteerLow * 0.9, '持續滿舵應到達最大轉向角');
  for (let i = 0; i < 90; i++) stepVehicle(state, { steer: 0 }, cfg, dt);
  assert.ok(Math.abs(state.steerAngle) < 1e-3, `放開方向盤應自動回正，剩餘 ${state.steerAngle}`);

  // 低速 (約 2.5 m/s) 滿舵繞圈不抖動、不發散
  const lowSpd = createVehicleState({ curSpd: 2.5 });
  for (let i = 0; i < 240; i++) {
    stepVehicle(lowSpd, { throttle: 0.18, steer: 1 }, cfg, dt);
    assertAllFinite(lowSpd, 'low-speed-turn');
  }
  assert.ok(lowSpd.yawRate > 0.2 && lowSpd.yawRate < 2.0, '低速轉向角速度應平穩合理');
});

// 5. 高速轉向限制與穩定性測試
runTest('高速最大轉向角隨車速縮減且滿舵不瞬間失控翻轉', () => {
  const cfg = createVehicleConfig('supercar');
  const lowMax = getMaxSteerAngle(2, cfg);
  const highMax = getMaxSteerAngle(35, cfg);
  assert.ok(highMax < lowMax * 0.35, '高速最大轉向角應顯著小於低速最大轉向角');

  const state = createVehicleState({ curSpd: 35 }); // 126 km/h
  const dt = 1 / 60;
  for (let i = 0; i < 180; i++) {
    stepVehicle(state, { throttle: 0.3, steer: 1 }, cfg, dt);
    assertAllFinite(state, 'high-speed-turn');
    assert.ok(
      Math.abs(state.steerAngle) <= getMaxSteerAngle(Math.abs(state.curSpd), cfg) + 1e-5,
      '實際轉向角不可超過當前車速上限'
    );
    assert.ok(Math.abs(state.yawRate) < 1.5, `高速滿舵不得過度急轉: yawRate=${state.yawRate}`);
  }
});

// 6. 濕地與爆胎懲罰測試
runTest('雨天濕地與爆胎會延長煞車距離、降低抓地並產生前輪爆胎偏向', () => {
  const cfg = createVehicleConfig('taxi_van');
  const dt = 1 / 60;

  const dryBrake = createVehicleState({ curSpd: 22 });
  const wetBrake = createVehicleState({ curSpd: 22 });
  for (let i = 0; i < 300; i++) {
    stepVehicle(dryBrake, { brake: 1 }, cfg, dt, { wetness: 0 });
    stepVehicle(wetBrake, { brake: 1 }, cfg, dt, { wetness: 1 });
  }
  assert.ok(wetBrake.x > dryBrake.x * 1.15, `濕地煞車距離 (${wetBrake.x.toFixed(1)}m) 應明顯長於乾地 (${dryBrake.x.toFixed(1)}m)`);

  // 爆胎降低加速能力且單側前輪爆胎產生偏向
  const healthy = createVehicleState();
  const burst = createVehicleState();
  for (let i = 0; i < 240; i++) {
    stepVehicle(healthy, { throttle: 1 }, cfg, dt);
    stepVehicle(burst, { throttle: 1 }, cfg, dt, {
      flatTires: { fl: false, fr: true, rl: true, rr: false },
    });
  }
  assert.ok(burst.curSpd < healthy.curSpd * 0.9, '爆胎應降低加速表現');
  assert.ok(Math.abs(burst.y) > 0.3, '單側前輪爆胎直線行駛應產生側向拉扯偏移');
});

// 7. 手煞車側滑測試
runTest('過彎拉手煞車會降低後輪抓地並顯著放大側滑速度與後輪滑移角', () => {
  const cfg = createVehicleConfig('taxi_van');
  const dt = 1 / 60;
  const normalTurn = createVehicleState({ curSpd: 18 });
  const driftTurn = createVehicleState({ curSpd: 18 });

  let maxLatNormal = 0;
  let maxLatDrift = 0;
  let maxRearSlipNormal = 0;
  let maxRearSlipDrift = 0;

  for (let i = 0; i < 90; i++) {
    stepVehicle(normalTurn, { throttle: 0, steer: 1, handbrake: 0 }, cfg, dt);
    stepVehicle(driftTurn, { throttle: 0, steer: 1, handbrake: 1 }, cfg, dt);
    maxLatNormal = Math.max(maxLatNormal, Math.abs(normalTurn.latSpd));
    maxLatDrift = Math.max(maxLatDrift, Math.abs(driftTurn.latSpd));
    maxRearSlipNormal = Math.max(maxRearSlipNormal, Math.abs(normalTurn.slipAngleRear));
    maxRearSlipDrift = Math.max(maxRearSlipDrift, Math.abs(driftTurn.slipAngleRear));
  }

  assert.ok(
    maxLatDrift > maxLatNormal * 1.6 && maxRearSlipDrift > maxRearSlipNormal * 1.5,
    `手煞車應顯著增加側滑 (latSpd: ${maxLatDrift.toFixed(2)} vs ${maxLatNormal.toFixed(2)})`
  );
});

// 8. 不同幀率一致性與可重現性測試
runTest('15 / 30 / 60 / 120 / 240 FPS 軌跡一致且相同輸入完全可重現', () => {
  const simulateAtFps = (fps) => {
    const cfg = createVehicleConfig('luxury');
    const state = createVehicleState();
    const dt = 1 / fps;
    const totalSteps = Math.round(6 * fps);

    // Same timestamped control events at each FPS. 15 FPS cannot represent
    // 2.5s or 4.5s on frame boundaries; split only the frames spanning events.
    for (let i = 0; i < totalSteps; i++) {
      let t = i * dt;
      const end = (i + 1) * dt;
      while (end - t > 1e-10) {
        const phase = t < 2.5 - 1e-10 ? 0 : t < 4.5 - 1e-10 ? 1 : 2;
        const next = Math.min(end, [2.5, 4.5, Infinity][phase]);
        const input = [
          { throttle: 1, steer: 0.4 },
          { throttle: 0.5, steer: -0.6 },
          { throttle: 0, brake: 0.7, steer: 0 },
        ][phase];
        stepVehicle(state, input, cfg, next - t, { wetness: 0.3 });
        t = next;
      }
    }
    return state;
  };

  const ref120 = simulateAtFps(120);
  const ref120Clone = simulateAtFps(120);
  assert.deepEqual(ref120, ref120Clone, '相同幀率與輸入必須 100% 可重現');

  for (const fps of [15, 30, 60, 240]) {
    const s = simulateAtFps(fps);
    assert.ok(Math.abs(s.curSpd - ref120.curSpd) < 0.25, `${fps} FPS 速度誤差過大`);
    assert.ok(Math.abs(s.yaw - ref120.yaw) < 0.04, `${fps} FPS 朝向誤差過大`);
    assert.ok(Math.hypot(s.x - ref120.x, s.y - ref120.y) < 0.8, `${fps} FPS 位置誤差過大`);
  }
});

// 9. 長時間數值穩定性與非法輸入防護測試
runTest('連續 10 分鐘極限混合操駕與異常 NaN/超大 dt 輸入不發散', () => {
  const cfg = createVehicleConfig('bus');
  const state = createVehicleState();
  const dt = 1 / 60;

  // 模擬 600 秒 (36,000 幀) 劇烈隨機感確定性切換操作
  for (let i = 0; i < 36000; i++) {
    const phase = i % 300;
    const input = {
      throttle: phase < 180 ? 1 : 0,
      brake: phase >= 180 && phase < 240 ? 1 : 0,
      steer: Math.sin(i * 0.05),
      handbrake: phase >= 150 && phase < 180 ? 1 : 0,
      reverse: i % 900 >= 600,
    };
    const env = {
      wetness: 0.5 + 0.5 * Math.sin(i * 0.01),
      flatTires: { fl: i % 1200 > 900, fr: false, rl: i % 1500 > 1200, rr: false },
    };
    stepVehicle(state, input, cfg, dt, env);
    if (i % 1000 === 0) assertAllFinite(state, `long-run-${i}`);
  }

  assertAllFinite(state, 'long-run-final');
  assert.ok(Math.abs(state.yaw) <= Math.PI, 'yaw 應恆保持於 [-PI, PI]');

  // 異常輸入防護 (NaN / Infinity / 負 dt / 巨幅卡頓 dt)
  stepVehicle(
    state,
    { throttle: NaN, brake: Infinity, steer: -Infinity, handbrake: -5 },
    cfg,
    NaN
  );
  stepVehicle(state, { throttle: 1, steer: 1 }, cfg, -1);
  stepVehicle(state, { throttle: 1, steer: 1 }, cfg, 10.0);
  assertAllFinite(state, 'malformed-inputs');
});

// 10. Missing config uses a complete default; 240 FPS accumulates a full tick.
runTest('省略 config 仍可行駛，兩個 240 FPS 幀等價於一個 120 FPS 物理 tick', () => {
  const a = createVehicleState();
  const b = createVehicleState();
  const c = createVehicleConfig('taxi_van');
  stepVehicle(a, { throttle: 1 }, undefined, 1 / 240);
  stepVehicle(a, { throttle: 1 }, undefined, 1 / 240);
  stepVehicle(b, { throttle: 1 }, c, 1 / 120);
  assertAllFinite(a, 'default-config');
  assert.ok(a.curSpd > 0);
  assert.deepEqual(a, b);
});

// 11. Handbrake release must recover, not remain locked in yaw/side slip.
runTest('甩尾放手煞後可重新前進並恢復穩定', () => {
  const cfg = createVehicleConfig('taxi_van');
  const state = createVehicleState({curSpd:18});
  for (let i=0; i<90; i++) stepVehicle(state, {steer:1, handbrake:1}, cfg, 1/60);
  for (let i=0; i<240; i++) stepVehicle(state, {throttle:0.2, steer:0, handbrake:0}, cfg, 1/60);
  assertAllFinite(state, 'handbrake release');
  assert.ok(state.curSpd > 0 && Math.abs(state.latSpd) < 0.15 && Math.abs(state.yawRate)<0.05);
  assert.equal(state.steerAngle, 0);
});

// 12. Independent review: sustained full steering on dry/wet surfaces,
// including coasting and approximate speed maintenance. Test intended in-game limits.
runTest('5 類車乾／濕地滿舵滑行及維速不意外打轉', () => {
  const limits = {supercar:300,luxury:240,taxi_van:160,minibus:100,bus:80};
  for (const [name, maxKmh] of Object.entries(limits)) {
    const cfg = createVehicleConfig(name);
    const speeds = new Set([maxKmh]);
    for (let k=15;k<=Math.min(maxKmh,140);k++) speeds.add(k);
    for (let k=145;k<=maxKmh;k+=5) speeds.add(k);
    for (const wetness of [0,1]) for (const mode of ['coast','maintain']) {
      for (const k of speeds) {
        const target=k/3.6;
        const st=createVehicleState({curSpd:target});
        for(let i=0;i<240;i++) {
          const throttle=mode==='coast'?0:Math.max(0,Math.min(1,.3+(target-st.curSpd)*.15));
          stepVehicle(st,{steer:1,throttle},cfg,1/60,{wetness});
          assertAllFinite(st,name);
          if(st.speed>2) assert.ok(Math.abs(Math.atan2(st.latSpd,st.curSpd))<=Math.PI/4,
            `${name} ${k}km/h wet=${wetness} ${mode} 意外打轉`);
        }
      }
    }
  }
});

// 13. Brakes must share tyre capacity; aerodynamic/rolling resistance add separately.
runTest('5 類車乾／濕地腳煞與手煞共用抓地，煞停距離不超物理上限', () => {
  for(const name of ['supercar','luxury','taxi_van','minibus','bus']) {
    const cfg=createVehicleConfig(name);
    const u0=100/3.6;
    for (const wetness of [0,1]) {
      const distances=[];
      for (const handbrake of [0,1]) {
        const st=createVehicleState({curSpd:u0});
        for(let i=0;i<2400&&st.curSpd>0;i++)stepVehicle(st,{brake:1,handbrake},cfg,1/120,{wetness});
        assert.ok(st.curSpd===0 && st.x>0,`${name} 應停止`);
        const effectiveDecel=u0*u0/(2*st.x);
        const maxTyre=cfg.tireGrip*(1-wetness*cfg.wetGripLoss)*9.81;
        const maxResistance=cfg.rollingResistance*9.81 + .5*1.225*cfg.cdA*u0*u0/cfg.mass;
        assert.ok(effectiveDecel<=maxTyre+maxResistance+.05,`${name} wet=${wetness} braking exceeds grip`);
        distances.push(st.x);
      }
      assert.ok(distances[1]>=distances[0]*.95,`${name} handbrake gives unrealistic additional stopping`);
    }
  }
});

// 14. Low-speed kinematic blend cannot erase sideways velocity instantly on ice.
runTest('低抓地低速側滑減速度受摩擦限制', () => {
  const cfg=createVehicleConfig('taxi_van');
  const st=createVehicleState({latSpd:1.9});
  let peak=0,t=0;
  while(t<5&&Math.abs(st.latSpd)>.05) {
    const prev=st.latSpd;
    stepVehicle(st,{},cfg,1/120,{surfaceGrip:.1});
    peak=Math.max(peak,Math.abs(st.latSpd-prev)*120);
    t+=1/120;
  }
  assert.ok(peak<=.18*9.81+.05,`低速側滑減速度 ${peak}`);
  assert.ok(t>.9 && t<3,`低抓地停止時間 ${t}`);
});

console.log(`\n測試完成：${passed} 通過，${failed} 失敗`);
if (failed > 0) {
  process.exitCode = 1;
}

