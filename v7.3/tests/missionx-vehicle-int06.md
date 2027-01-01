# VEH-01 INT-06: Porsche Mission X Concept (2023)

## Source and license

User-supplied GLB, authored by Ddiaz Design.
Original model: https://sketchfab.com/3d-models/2023-porsche-mission-x-concept-cbd902adcef444a7b0584b21a69427a6
Original metadata declares CC BY-NC-SA 4.0. Attribution and same-license adapted files are included under `game/source/vehicle-integration/assets/porsche-mission-x/CREDITS.md`. This is a non-commercial game integration; not a claim of commercial rights.

* Original GLB 52,952,400 bytes. External production asset dependencies total 52,971,667 bytes (including glTF JSON), 7 geometry buffers and 49 original PNG files. Original bytes and metadata retained. Largest geometry buffer 7,496,304 bytes, sole oversized original 2048² Alcantara normal map 8,410,205 bytes (losslessly preserved).
* All 1,772 accessors, 49 PNG byte arrays, 50 original source materials and 217 source meshes verified against original GLB. Source glTF hash and payload hashes recorded in integrity.json. Reproduction script produces byte-identical output when invoked with the original source GLB and a fresh destination.
* 590,774 authored triangles; suppress 7,720 exactly coincident invisible inner-glass triangles and 801 same-material coincident triangles. Retain 582,253 triangles, batch compatible material/rig/attribute sets into 119 draws rather than 217. The 84 small cross-material coincident trim triangles use targeted cabin overlay priority, not blanket body offsets.
* Adapted runtime retained-source surface area 65.1773814 m² vs source 65.1773830 m²; independent normal incidence / UV integral checks pass.

## Rig and optics

* Real metres: dimensions 4.558699 m long × 2.034665 m wide × 1.189786 m high. Actual wheelbase 2.72994 m, front/rear track ≈1.634/1.693 m. Four independent tire radii .371682/.371664/.381205/.381191 m. Front and rear assemblies aligned individually to 4 mm above game road reference; all four measured 0.004000 m at rest.
* Separately spinning original wheels, genuine rubber atlas and normal maps, non-spinning calipers attached to uprights, independent front yaw steering, body sprung about separate root. No placeholder car body/tires.
* Original left-hand cockpit steering wheel and front cabin retained, instrument art retained as authored (not a live digital cluster). FPV offset measured/approximated around driver seat; cockpit steering wheel is independently articulated.
* Actual original Le Mans-style roof/A-pillar door surfaces, seals, trim and glass assigned to two real pivots. Driver and passenger each contain 16,869 and 16,923 authored triangles. Approximate hinge axes based on actual front roof/side seam, not a manufacturer CAD hinge. Maximum door height from 1.193 to 1.770 m; outward travel about 0.525 m. Timer auto-closes driver independently; all doors open on O. Node tests verify no wheel mutation, both doors clear ground during motion and close to original pose.
* Original bronze and carbon-fiber PBR, calibrated clearcoat and city-probe reflection through existing shared vehicle optics; localized contact scuffs with unchanged geometry and actual restoration. Real transparent original panorama/door glazing (no opaque inner duplicate), wheel-cover clear lenses, original 49 source textures including tire, cabin, labels. Material transformations are instance-local.
* Original authored white front/rear red emitter geometry controlled by common headlights and brake state. The concept did not include manufacturer-certified indicator or reverse definitions: assign original lower front and outer rear light bands to amber indicators, and a small neutral original rear light insert to reversing; this is a game approximation, not a verified production lamp sequence.

## Tests

Run from repository root:
```sh
node v7.3/tests/missionx-asset-audit.cjs "/path/to/2023_porsche_mission_x_concept.glb"
```
The optional original source enables deep byte comparison. Without it, all shipped payload hashes still verified independently and every unique PNG zlib stream is decoded. Production Three.js / GLTFLoader parses all source records, verifies 47 unique PNG byte streams /49 image rows, creates real runtime geometry, measures dimensions/contacts, checks preserved triangle area/UV/normal integrals, wheel/caliper/steering isolation, true door elevations/timing, optics/lamp roles, and scuff clearing. All checks pass. Source converter `missionx-source-prepare.py` tested into a fresh folder; diff returned no differences.

Visual GPU QA, native device FPS, real-city driving and cockpit view are not proven by this Node rig/loader audit. Managed preview requires supported browser QA; no unsupported browser installation or proxy test performed. Concept actual performance values are not production telemetry; physical settings use explicit gameplay estimates.
