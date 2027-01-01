# VEH-01 INT-02: authentic model replacement

User-reported failure: body sunk below the pavement, opaque white glazing, flat paint and no visible cockpit. The prior integration assigned the entire road-positioned root to `chassisBodyNode`; `animateHKVehicleParts` then overwrote that root's absolute world Y every frame. The actual source wheel bounds also extended below its origin (about -0.117 m).

Changes: road root is never a suspension node; local geometry calibrated to 0.004 m contact clearance; four actual wheel anchors with separate steering and spin pivots; transparent six-window glazing and physical clearcoat for eight yellow panels; retained carbon textures, original left-drive race cockpit, matte interior trim and live speed/gear instrument on source panel geometry. One exact duplicate rear panel and overlapping alternate lower-detail front bumper excluded at runtime. Source glTF buffers and images remain byte-identical. Unsupported old procedural road car models, model builders and selections removed from active game; road traffic route/lifecycle code, original saves, ferries, map and character systems retained. Car load is awaited before gameplay initialization, with retry from vehicle menu rather than any old-model fallback.

## Browser isolated acceptance (real public vehicle media origin, exact bundled Three engine)
- Ground contact: 0.0040000000000000036 m.
- Source size: 2.1682597399 x 1.3987571895 x 5.3481335640 m.
- Four wheel centres in root coordinates: [-.838086,.354970,-1.506288], [.837885,.354970,-1.506288], [-.839837,.351616,1.486782], [.834380,.351616,1.486782].
- Four radii: 0.355431 m.
- 117 active mesh nodes, 430,871 triangles (original 119 meshes / 469,387 triangles, two conflicting nodes removed).
- Eight painted panels, six transparent window meshes, thirteen original mapped carbon meshes, six named interior-material meshes, real dynamic cluster.
- 200 isolated wheel/steering/lamp/cluster updates without changing road root position.
- All original source/model media hashes match; no GitHub runtime dependency on the original public game origin.

VEH-C 14/14, original integration contract 10/10, and V7.4 offline checks pass. Cloud browser lacks WebGL2 hardware context, so isolated geometry/material tests do not establish rendered visual parity or gameplay/FPS on PC/Neo8. Blender studio inspection uses original geometry and corresponding materials; not a game screenshot. Remaining: actual player validation of visuals, camera, collision and frame rate. Original model is a left-hand-drive race car; no fabricated claim of real right-hand drive or extra passenger seating.
