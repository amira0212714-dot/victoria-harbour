# INT-13 | Warm asset reads, not a synthetic loading bar

**Scope**: Only after a real game start. No new preload on the title, no service worker, no GPU-format downgrade, no fewer city layers, facades or camera headings. The on-disk game keeps its direct-file fallback. Does not remove the need to build Three.js scene objects, compile GPU programs, upload textures, or verify the live game's full click-to-input time.

## Why INT-12 could still be slow

* INT-12 retained verified compressed source bytes for the 158 split media paths. Source bytes do not contain the ready-to-upload texture for the device. Every one of the 135 `v6/tex/` KTX2 files has vkFormat=0 (Basis); a raw-bytes hit still ran the worker transcoder.
* In the existing full-arrival fixture, 176 of 277 distinct requested paths (54,995,806 bytes) were outside the split-media table. They include native geometry, road/bank meshes, photos, and 48 V7 district/frontage layouts. An HTTP request can cost a round trip even without resending all bytes.
* The old per-renderer PBR bank only published finished textures after **the entire fetchSet call** succeeded. Overlapping landmark/street sets could transcode and allocate the same material twice. The old V7 distant-zone preflight fetched one district at a time.

## Change and fallback

1. Completed **and in-flight** material triples are shared on a renderer, including the correct small/full source variant. A renderer-global queue caps material work at 2 mobile / 3 desktop. Failure disposes just the incomplete triple and permits retry, not tiles held by another system.
2. `v6/mips13.js` persists only supported 2D compressed mip arrays, not GPU handles. Keys include source SHA from the verified media manifest, loader/Basis JS+WASM/THREE build revisions, and the full GPU-support flag vector. Verify the derivative checksum, header and entire chain before reconstructing a fresh Three texture. Retain authored dimensions, bytes, format, mip count, alpha and sampler behavior. Missing, incompatible, denied, corrupt or evicted entries use the original decode. Writes serialize one map at a time, are not awaited for play, and reserve 24–96 MiB when origin quota estimates are available. No storage permission prompts. First post-update run still needs to make the derivatives; writes can remain outstanding if the page is closed immediately.
3. `vh-media.js` has a 590-entry actual content-hash table for **ordinary** same-origin resources (additional to the existing 158 split IDs). Only needed bytes are read/written. Cosmetic pages, JavaScript, HTML, remote URLs and saves are not cached this way. Keep explicit request overrides; each consumer can independently abort without killing a shared fetch. A newly deployed ordinary same-origin response whose bytes differ is passed through, not stored under the wrong SHA. A bad split-media source retains its existing checksum failure.
4. Post-entrance V7 row preparation keeps all 16 districts and 48 data files, with at most 2/3 districts progressing concurrently. No new drawing or distant matrix upload.

## Reproduction (run from v7.3/game)

* `python ../tests/stamp-city13.py --check`: confirms every one of the 590 new content hashes against the checkout. Regenerate with the same command **without** `--check` after changing stamped assets. If modifying the codec, change its toolchain ID, also checked by the mip test.
* `node ../tests/city-cache13.mjs`: real 176-route fixture, simulation of browser Cache Storage in fresh VM documents. 54,995,806 bytes and 176 source requests cold; zero source requests warm, all 176 byte-identical. Also tests idle title, simultaneous independent aborts, corrupt storage recovery, denied storage, rolling upgrade and cache/Range bypass. Does not use a public network.
* `node ../tests/mip-cache13.mjs`: genuine shipped Basis WASM + Three KTX2 in a Node worker; same/changed GPU format keys; exact level-by-level hash equality/checksum corruption healing; concurrent triples share texture instances on the same renderer; failed 404 retried; cache/quota failures stay playable.
* `node --expose-gc ../tests/mip-cache13.mjs --arrival-set`: the 33 material triples (99 authored KTX files) found in the full arrival fixture. One production Basis WASM worker. On this CPU and local temp volume (not a GPU/device or actual browser-disk trace), 5.625 s cold → 0.526 s on readback. All 1,095 restored mip levels, format and color space exactly matched cold. Warm had **0 source requests, 0 transcodes**; 201,370,503 derivative-cache bytes read. This **is not** 0.526 s to launch the game.
* `node ../tests/arrival-int06.mjs`: genuine glTF/meshopt with test texture handles: 36 cells, 58 LODs, 16 V7 zones × 3 files, 14/14 wanted facades resident, 76 old meshes retired; eight unique headings and eleven draws; failed draw still prevents Ready.
* `node ../tests/street-cache12.integration.mjs`: prior 10 split-media cases still pass, including invalid delivery, one-time retry and no title requests.

## Device diagnosis

On the actual game origin, `window.__vhMipStats13` includes hits, sourceLoads, readMs, decodeMs, writes, queued, invalid, writeErrors and skippedForSpace. `window.__vhStreetCacheStats` now also includes cityRequests, cityHits, cityDownloads, cityHitBytes, cityDownloadedBytes and cityVersionMismatch. Concurrent elapsed times in individual sums **are not wall time**; use actual click → first controllable frame with GPU/browser/device/network named. A fast asset fixture cannot rule out CPU main-thread or shader delays in the complete game.
