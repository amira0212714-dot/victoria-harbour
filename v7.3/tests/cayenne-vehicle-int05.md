# ROAD-INT-05 · Porsche Cayenne Turbo GT (2022)

Original car selected on demand, not a reskin or SU7 substitute. Model title, source URL, author and CC BY-NC-SA 4.0 + adaptation notice: [asset credits](../game/source/vehicle-integration/assets/porsche-cayenne-turbo-gt/CREDITS.md).

## Source → runtime

| Verified property | Result |
|---|---|
| Authored source | 1,412 meshes, 24 glTF material slots, 36 distinct PNGs, 250,917 triangles |
| Final fully visible vehicle | **75 draws**, 250,917 triangles, 206,454 final vertex records; 94.7% fewer draws than a naive 1,412 primitive draws, not 94.7% less frame time |
| World convention | Original +Z nose converted to Three −Z with orientation-preserving 180° Y rotation and uniform scale. Ground is local Y=0. No nonuniform stretching. |
| Measured mesh dimensions | 4.93972 m long × 2.19578 m wide (mirrors included) × 1.62863 m tall. These are model measurements, not manufacturer certification. |
| Tyre | Front radius 0.38065 m; rear 0.37596 m. All four lowest vertices are 0.00400 m above road under no load. |
| Surface preservation | Original vs runtime 106.3975348 vs 106.3975369 m²; every triangle accounted for. All PNG bytes and raw geometric buffer bytes checked; normal incidence, mirrored tangent sign and area-weighted UV integrals checked independently. |
| Motion ownership | Four independently spinning wheels, four non-spinning calipers; two front steering hubs. Body pitch/roll does not move wheels. Actual left-hand wheel and cockpit, four real door assemblies including door trim/window/mirror where appropriate. The doors contain 9,022 / 9,270 / 5,759 / 5,818 triangles (FL, FR, RL, RR). |
| Materials | Real graphite/bronze paint under city clearcoat/reflections; sidewall/tread share the original sourced texture+normal atlas, not alloy-metal settings. Inner/outer pane winding is opposite in the source: use front-face-only on each rather than double opacity. Cab retains its 512² cabin atlas and normal map. |
| Optical/lighting interactions | Original headlamps, red tail/brake bar, lower reverse lamps and indicators react to driving state. Localized damage does not globally swap paint. 16 exact rear-light/paint and three speaker-grille/liner coincident triangles get material-specific depth priority, no deletion. |
| Not asserted | Instrument and infotainment artwork remain the original source; no live digital gauge or media screen is advertised. No opening bonnet/tailgate or powered windows. These tests do not establish target-device FPS or matrix-by-matrix full-city acceptance. |

## Reproduce

- `node v7.3/tests/cayenne-asset-audit.cjs` exercises the shipped model, engine, real source PNG files and actual preparation module with no npm packages required. It decodes compressed PNG data, performs source vs runtime surface checks, spins wheels and front hubs, opens the left-hand hinged driver door, rolls/pitches the sprung body, toggles the lamps, and applies/clears a local contact mark.
- To verify pixels, serve `v7.3` with a static HTTP server and open `tests/cayenne-visual-fixture.html`. This uses production Three.js, GLTFLoader, textures and geometry in a **controlled studio**, not gameplay footage. Five actual headless Chromium/ANGLE SwiftShader WebGL2 views were captured: front, rear, cockpit, four doors open, tyre close-up. JS errors, failed resource requests and shader link failures: zero in this test. `?cityprobes` compiles the real game's local reflection shader using controlled test probe texels; the front/cockpit fixture passed separately.
- [Unedited front screenshot](fleet-studio/cayenne/exterior.jpg) · [Unedited driver view](fleet-studio/cayenne/cockpit.jpg).
- `python v7.3/tests/cayenne-repack.py <original.glb> <asset-directory>` regenerates the split media, licence metadata and verified motion recipes (NumPy + SciPy). Images and the three geometry buffers concatenate byte-for-byte to the original contiguous geometry; provenance hashes are in `integrity.json`.
