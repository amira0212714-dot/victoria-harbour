# VEH-01 INT-03 — vehicle driving and material correction

Baseline: `f446b24972f60c3e74d0f713f6e6e36a1e4c5fbb` (INT-02). The user reported catastrophic driving, white tyres and cabin, and flickering body surfaces. Only the genuine SU7 remains; do not reintroduce the procedural fleet or fallback. No map, character, or legacy asset changes.

## Physics

The previous SU7 call path ran the legacy arcade accelerator before the vehicle solver each frame, making the speed synchronization overwrite solver state. The new active SU7 branch is a single 120 Hz four-contact road solver in `game/source/veh-c/su7-road.mjs`. It shares the actual world collision/grade, normal-contact and bollard logic, uses one integrated displacement, retains brake-before-reverse, keeps front/rear contact angles and wheel speeds separate, and uses a body-only local sprung-body pivot. See `SU7-ROAD.md` for assumptions and references; tyre/mass/CG parameters are game estimates, not measured vehicle telemetry.

Reproduced program-level tests: 15/15 direct shipping-control scenarios, original VEH-C 14/14 and old isolated contract 10/10, and offline check74 --no-egl pass. Ordinary full acceleration 0–100 km/h 2.900 s; track full 2.342 s (no one-foot rollout); 100→near stop on simulated dry 31.31 m, wet 43.44 m, ice 120.56 m. Stable update rates 20/30/60/120/144 Hz. The actual two-shore paint triangle masks now provide SU7 support height: measured asphalt .781m, sidewalk .883m, curb .895m (base GROUND_Y=.75m); correct height retained on elevated slopes and fallback scene areas. The independent planar test does not establish wheel climbing dynamics for every decorative curb. Full game device handling not measured.

## Rendering

Actual source used the same all-white texture for wheel submeshes. The four tyre meshes now have dedicated dark, nonmetallic tread/sidewall geometry UVs and bump details; metal rims, discs and calipers use their own materials. Retained original cabin detail maps, darkened the pale liner and seat/dash physically, adjusted tinted glazing and disabled its duplicate passes. Exact duplicate triangles in glazing/door patches removed (5,766); selected closely overlapping overlay layers use controlled depth bias. Two blank decals on the doors hidden. Source asset bytes and public media mapping are unchanged. Authoritative vehicle meshes explicitly excluded from city/traffic solid and depth batching.

Root independent managed-browser test uses the shipped engine and actual public media origin (no local mesh substitute): `tests/su7-int03-combined.html`. PASS: 117 mesh nodes / 425,105 index triangles, four rubber and rim materials, six glazing meshes, eight painted panels; wheel contact heights 0.004–0.007354 m, ordinary zero-to-100 2.9 s; sprung body rotation leaves road-root Y and wheel anchor positions unchanged; live instrument update passed.

**Limitations:** cloud browser cannot create full-game WebGL2 hardware context. Model/physics tests and standalone studio material assessment establish component fixes, not actual game shading, complete driving feel, GPU FPS or absence of every flicker on user hardware. The public game must still be checked on the user's real PC; no fabricated device or screenshot acceptance.
