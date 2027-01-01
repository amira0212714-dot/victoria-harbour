# INT-06 Phantom Extended Series II

## Source and fidelity

User's uploaded 2022 Rolls-Royce Phantom Extended Series II GLB: 65,258,424 bytes, SHA-256 `9ee398afe4582e8a3d6356420070d3b1b0df13bc07444fcd36c74578428b90a8`. Author [ig.ghazigfx](https://sketchfab.com/ig.ghazigfx), [original model](https://sketchfab.com/3d-models/2022-rolls-royce-phantom-extended-series-ii-1923bdcbc32f442e97dd49201aa2c928), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- Original 49 meshes, 773,765 triangles, 2,317,137 vertex records. Exact source corners/UVs (including normal bits and seams) are preserved. Source authored a different normal for almost every corner; exact attribute deduplication does not eliminate many corners.
- The source contains **actual authored four door skins, interior seat cushions/backrests/headrests, door liners, dashboard, steering wheel, tyre tread and RR badge, wing mirrors, bonnet, grille, glass and lamp geometry**. No stand-in car body, cabin, or tyres.
- Two side glass surfaces were joined across all side doors, so their original surface is subdivided exactly on B-pillar/quarter-window seam planes, preserving linearly interpolated attributes. Original source triangles 773,765 → 774,741 with +976 only due to subdivision. Total area error ~0.000000036%. No exact-position coincident faces at 0.05 mm quantization.
- Independent source audit: 733,379 non-glazing triangles all full position/normal/UV corner bytes identical in a triangle multiset comparison. All original 11 glTF material definitions and the badge PNG are byte-identical; only factory-owned PBR material instances are tuned. Glass face area 7,902,855.2901548445 → 7,902,855.322835673 mm²; area-weighted position, normals, oriented area integrals agree.
- 59 production meshes, 2,319,070 vertex records. 11 independent transport BINs each <7 MB plus original PNG and model JSON. Authored geometry is dense; no silent decimation/replacement. Raw asset bytes 64.20 MB; lossless GZIP across BINs ~28.77 MB before base64. Not a measured website download size.
- Actual model dimensions, calibrated uniformly: **5.982000 × 2.150138 (mirrors incl.) × 1.638756 m**. Four real radii **0.39577965 m** and tyre contact y **0.004 m**. Visual source wheelbase 3.753519 m; calibrated physical profile can target manufacturer extended 3.772 m. Left/right wheel centres x=-.825668/+ .829190 m, track ~1.655 m.

## Production factory

`light/phantom-presentation.mjs` exports `preparePhantomModel(gltf,T,clone,city)` with stable ID `rolls_royce_phantom_extended`. Front and rear wheel yaw are separate pivots, four wheel roll axes independent from sprung body. The separately authored RR wheel badges are self-righting: no wheel-roll rotation. Steering column pivot uses PCA of the genuine steering-ring plane and not a global-axis guess. Four actual door meshes and glass/trim/lining animate independently, aft-hinged rear coach doors open in the opposite yaw direction to conventional front doors. Driver-only auto open/close hook is one timer with existing game semantics (not doubled), source left-hand-drive.

Black/silver body paint preserves the authored two-tone colour and adds shared city-probe Fresnel/clearcoat reflection and contact-only scuffs. Real transparent glazing (separate laminated windshield, side and rear attenuation), dark nonmetallic tyres, restrained charcoal source cabin material and original badge image. All lamp functions use the supplied original optical components; no billboard or whole-body flash. The supplied simple dashboard has no authored live instrument atlas; only game HUD speed/gear remains live. Model stock dimensions/colour fidelity is retained; exact upholstery textures not supplied in the original.

## Repeatable tests

- `python tests/phantom-repack.py USER_ORIGINAL.glb game/source/vehicle-integration/assets/rolls-royce-phantom-extended` prepares source from exact original.
- `python tests/phantom-source-audit.py USER_ORIGINAL.glb game/source/vehicle-integration/assets/rolls-royce-phantom-extended` independent triangle-attribute and glass surface conservation test **PASS**.
- `node tests/phantom-asset-audit.cjs` exact shipped Three.js/GLTFLoader, all real geometry/image decoded, factory rig, contact, upright badges, physical-scale tyre material, no global suspension wheel displacement, four actual doors + coach hinge signs + driver only timing, steering, illumination roles, localized contact wear and repair. **PASS**. Local file parse 182–398 ms / rig 11–19 ms (not network load timing or GPU performance).
- `tests/phantom-visual-fixture.html`: isolated front/rear, driver cabin, four doors, wheel studio fixture. Rendering can be checked in the managed browser via the approved preview route; no full game hardware FPS claim made from the Node test.

No public deployment, central fleet or physics source edits are made by this asset lane; parent handles integration/public release.
