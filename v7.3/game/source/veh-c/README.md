# VEH-C — standalone vehicle physics candidate

Task: VH-VEH-001 / VEH-C. Base game commit: `acd79869803376ea7d16669ee9c8bc72a7c15055`. This is an independent ES module and test suite, not integrated into `light/game.js` or deployed to the website. It is based on the user-provided Gemini draft, with fixes and validation by 小安.

## Files and API

- `vehicle-physics.mjs`: `VEHICLE_PRESETS`, `createVehicleConfig(presetOrCustom, overrides)`, `createVehicleState(initial)`, `resetVehicleState(state, initial)`, `getMaxSteerAngle(speed, config)`, `stepVehicle(state, input, config, dt, env)`.
- `vehicle-physics.test.mjs`: run `node vehicle-physics.test.mjs` (no dependencies other than Node built-in assert).

SI: metres, m/s, radians, seconds, kg, N. `yaw=0` points along +x; confirm mapping to the actual game world axes. `curSpd` is signed longitudinal velocity, `latSpd` lateral velocity, `yawRate`, `steerAngle`, `visualPitch`, `visualRoll`, and `skidIntensity` are exposed. `stepVehicle` mutates the state; input is throttle/brake/handbrake 0..1, steer -1..1, reverse boolean, optional wetness/surfaceGrip/flatTires. Default physics tick is 1/120 s, retaining fractional time across render frames; a maximum 0.1 s/frame guards pauses. Input is held during the supplied interval. Feed timestamped control changes as separate intervals if exact replay across render rates is required; the module cannot know events that were not reported. No renderer interpolation supplied. Collision, game coordinate conventions and vehicle input mapping belong to the integration adapter; avoid integrating position twice. Preserve old physics as a fallback until acceptance.

## Changes and actual validation

Original draft: 6/9 tests passing. Fixes: clamp reported steering to the speed-dependent limit after velocity update; use fixed physics ticks/remainder; restore complete default config; tune taxi/van rear lateral grip under handbrake from 0.65 to 0.72. Add default config/two-half-frame equivalence and release/recovery checks. The original 15 FPS test changed control phase at a later time (2.5333 / 4.5333 seconds instead of 2.5 / 4.5); the revised test splits the render frame at the same event timestamps, with original speed/yaw/position tolerances retained. Real render-frame-only control sampling can still yield different trajectories owing to input latency.

Command actually executed: `node vehicle-physics.test.mjs`: **11 passed, 0 failed**. Verified five acceleration presets against the supplied simulation range, braking, reversal, progressive steering, high-speed limit, wetness and punctures, handbrake slip and release/recovery, five render FPS at equal input timestamps, determinism and 10-minute stability. This is standalone numerical testing, not a full-game or hardware benchmark. No realme Neo8/RTX 5060 Laptop FPS or visual driving acceptance yet. Independent review and real-game integration remain pending.

## Integration open points

The original vehicle spec simultaneously requests a bus top speed of 80 km/h and a 0–100 km/h time for buses. The current provisional numerical presets are not final in-game speed limits; resolve contradictory benchmarks before final tuning (e.g. 0–80 for a bus with an 80 km/h cap), and verify acceleration, brake distances and speed caps in the game. Validate scale, frame/input sampling and collision interactions; do not infer real-world handling accuracy from these numerical tests.
