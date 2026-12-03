# Map performance diagnosis (updated 2026-10-31)

**Status (2026-10-31):** Targeted collision and AI route-planning optimizations and worker isolation are implemented and Node-verified. The user's measured observation that the map is snappy while paused motivated isolating the live simulation. Manual browser checks and Firefox profiling remain pending; Node protocol timings do not guarantee browser FPS or resolve every source of lag.

## Measurements

`game/tools/profile_map_runtime.mjs` uses production map, settings and sim/bot code. It warms up for 50 ticks, then records 500 ticks. The balanced full-roster case stages 20 crew per clan, with 30 civilians, 8 police and the match's two bot brains. This is a controlled stress case, not a natural late-match save. The combat case orders the roster into an encounter. Timings are per simulated tick, in milliseconds.

| Scenario | Entities (standing) | Sim mean | Total mean | Total p95 | Total max |
|---|---:|---:|---:|---:|---:|
| Startup | 61 (61) | 2.123 | 3.069 | 4.636 | 47.436 |
| Full rosters | 119 (111) | 13.549 | 14.839 | 22.333 | 62.036 |
| Combat | 116 (114) | 8.585 | 10.616 | 20.058 | 94.679 |

Map observation averaged 0.105–0.169 ms and snapshot preparation 0.008–0.010 ms across these cases. The combat case's p99 total was 49.721 ms; bot work peaked at 88.328 ms. These are Node measurements and do not include browser events, DOM/layout, painting, GPU work or frame presentation.

## Findings and limits

The scoped full-roster CPU profile points to `sim/game.js` `separate()`: it checks street-unit pairs quadratically, including civilians and police, and repeated `statsOf`/`baseStats` calls rebuild merged stats to read collision radius. Geisha focus and recovery scans are secondary costs. Strategic Shinobi contract/hunt path planning contributes spikes; the current route cache already uses a 100-tick TTL.

An isolated experiment against a temporary copy cached each unit's radius once per separation pass. In that single balanced run, mean simulation time fell from 13.549 to 10.270 ms (about 24%), and total mean from 14.839 to 11.699 ms. That experiment was preliminary; the production implementation and its parity checks are summarized below.

The results show simulation CPU cost grows substantially with roster size and identify a concrete hotspot. They do **not** establish that simulation is the cause of the reported map lag: the benchmark has no browser rendering and is not a late-match save. Compare responsiveness while paused and collect a Firefox performance profile when the lag occurs.

## Implemented optimization and verification

Collision separation now caches each street body's radius once per pass, uses a dynamic spatial hash to choose nearby pairs, preserves legacy ascending pair order, and reindexes/rechecks after pushes so chain reactions remain covered. Axis checks avoid unnecessary distance work while the existing distance and response logic remain in use.

Pathfinding's A* and smoothing work can advance under a budget; synchronous `findPath` drives the same core to completion. Strategic route planning uses a queue capped at 128 jobs and a combined 1,024 work units per bot simulation tick, with duplicate-call protection and stale-origin cancellation. Static street routes use a bounded 0.5 m cell cache. Bots wait for complete candidate routes rather than continuing stale walks; reactive combat and defense still run, and Shinobi bandit jobs wait for pending routes.

The optimized balanced run measured startup (63 entities): sim mean 1.456 ms, total mean 3.178 ms, total p95 5.595 ms, max 20.940 ms; full rosters (116 entities, 116 standing): sim 8.117 ms, total 9.476 ms, p95 12.773 ms, p99 21.095 ms, max 66.276 ms; combat (109 entities, 85 standing): sim 3.314 ms, total 5.197 ms, p95 9.232 ms, p99 14.366 ms, max 19.694 ms. The full-roster baseline was 13.549 ms sim / 14.839 ms total mean; combat baseline max total was 94.679 ms. One 66 ms Node outlier remains.

These before/after runs are indicative rather than directly comparable: populations and AI outcomes differ (notably 114 standing units in baseline combat versus 85 afterward), and hardware/JIT variation applies. They do not prove browser FPS, exact end-to-end parity, or that all reported lag is gone. The separate collision parity test covers 100 seeded 80-body cases, including dense overlap, blocked movement and cross-cell chain pushes. `test_separation_performance`, `test_bot`, `test_ninja_bot`, `test_map_performance`, Rally/assignment checks and changed-JS syntax/diff checks passed per coordinator. Adaptive AI's nine openings, live three-clan match and decision scenarios passed; the bounded-planning tuning scenarios also passed in a scoped run. Two obsolete night-only Mark timing cases were removed from that tuning file because they contradicted the established all-day contract behavior. `test_contract_anytime` and `test_contract_pacing` provide the canonical coverage and passed.

## Worker isolation (2026-10-31)

The authoritative match and bots now run in one permanent module Worker. The main thread builds a read-only `createGame`/`setupMatch` replica for existing UI queries and static geometry; it never steps the sim or runs bots. There is no private RNG or path-planner handoff when opening the map.

The Worker publishes world deltas at 20 Hz. Map updates are capped at 4 Hz and include only own-crew detail, visible markers, selected visible details, own deployment/contracts, and public scores, businesses and timers. Map snapshots omit world VFX and rival deployments. Signature-based diff records carry changes; fog uses a compact sparse-or-full typed buffer that can be transferred. A single in-flight map update with acknowledgements applies backpressure. Commands are ordered and applied once; movement keeps only the latest input and expires after 250 ms. Pausing does not advance or catch up the simulation. World painting resumes after a fresh world snapshot, and a failure banner reports a stopped simulation.

The Node worker test exercises the actual Worker entry and client, including pause/resume, command aliases, query parity, visibility projection, backpressure and once-only commands. The coordinator reports `test_sim_worker`, `test_map_performance`, `test_match_setup`, `test_door_interaction`, changed-JS syntax and diff checks passing. The door-interaction helper/fix is included as a bootstrap dependency for this checkpoint; remaining recruitment and rear-entry work stays in follow-up phase 2 of [the playtest plan](playtest_followup_plan.md).

In the synthetic 121-entity protocol microbenchmark, world encode/clone/apply took 0.374/0.453/0.121 ms at 24.5 KiB; map encode/clone/apply took 0.709/0.098/0.024 ms at 5.5 KiB. These numbers measure protocol work only, not rendering, browser UI, or FPS. Runtime diagnostics are available at `window.infamy.mapPerformance` for worker encode/sim/max/apply timings, packet counts and grid bytes.

## Sprite-sheet load duplication (2026-10-31)

observed RAM rising roughly 850 MB–1 GB after hiring many riflemen, staying high, with lag even while paused. A targeted code audit found that the sprite-sheet cache was filled only after every asynchronous atlas load finished; simultaneous requests for the same model could each decode separate atlases. The loader now caches the pending promise immediately, shares one atlas-object set among concurrent units, and evicts a failed load for retry. The focused sheet-cache test passed 30 concurrent requests with one load and one shared object set.

Mercenary PNG headers indicate six color atlases cost about 118.75 MiB decoded, or about 158.3 MiB with mipmaps, without glow atlases. Several duplicate sets could fit the reported climb, but this is not proof of the browser cause or that every leak is fixed. The Worker one-in-flight queue checks still pass. Reload and manually batch-recruit riflemen, then compare long-session RAM and paused responsiveness; no browser gameplay check is claimed here.

Follow-up (2026-10-31): reports the recruitment RAM climb is fixed. A later lag screenshot coincided with the offline Chrome sprite exporter using roughly 70% CPU and 1 GB RAM; it finished and no exporter process remains. Separate Firefox and Codex process aggregates do not prove a game leak. Avoid exports and profiling while playtests. Long-session browser responsiveness is still unverified; no all-lag-resolved claim is made.

## Sprite atlas packing experiment (offline checks complete 2026-10-31)

- [x] **1. Back up and audit:** a checksum-verified backup of catalog/config and every unique referenced color/glow sheet (232 files, 221.9 MiB) was made before scanning or writing proof PNGs. Original hashes remained unchanged. The sequential audit covered 29 catalog models, 226 unique referenced textures and 39,808 frame slots, including civilians and police; none were missing. Peak audit process RSS was 234 MiB.
- [x] **2. Prove visual equivalence:** temporarily pack rival_yakuza_great_sword_slash and glow, then decode and reconstruct all 15 frames × 8 directions at original positions. Every alpha and visible RGBA pixel matched; the entire reconstructed sheets were byte-equivalent, including transparent RGB. Checks covered 327,302 nonzero-alpha color pixels and 38,362 glow pixels. Estimated allocation for this pair fell from 50.0 to 9.33 MiB with mips.
- [x] **3. Report memory:** real no-rotation MaxRects layouts used 8 px transparent padding on each side and power-of-two pages no larger than 2048. Estimates count exact RGBA8 full-mip allocations and page overhead:

| Scope | Source → packed MiB | Estimated reduction |
|---|---:|---:|
| All unique catalog textures | 5279.9 → 1504.6 | 71.50% |
| Civilians + police | 1697.9 → 529.0 | 68.84% |
| Combat + police | 3821.6 → 1062.5 | 72.20% |
| Large-framing models | 2003.3 → 336.2 | 83.22% |
| Masked tank | 693.3 → 104.0 | 85.00% |
| Kuroda tank | 506.7 → 81.2 | 83.98% |
| Mercenary | 158.3 → 58.7 | 62.95% |

Group unions deduplicate shared files, but groups overlap and their totals must not be added. No individual layout grew. Four-pixel padding would estimate 76.74% all-catalog reduction; the primary estimate keeps safer 8 px padding. Packing creates 530 pages versus 226 source textures, a possible texture-switching cost.

Commands: node tools/audit_sprite_packing.mjs audit [experiment-folder]; node tools/audit_sprite_packing.mjs validate [experiment-folder] [sheet-stem]. The backup manifest is in assets/sprites_archive/sprite_packing_2026-10-31_backup/manifest.json; audit.json, summary.txt and the one-pair validation outputs are in look_tests/perf/sprite_packing_2026-10-31/. The sprite-packing test, existing sheet-cache test, syntax and diff checks passed.

These are estimated texture allocations, not measured total Firefox RAM, FPS or simultaneous residency of all catalog sheets. CPU reconstruction does not validate GPU mip/filter bleed, shader/glow/trail appearance or frame time. No live runtime, catalog, original art, game/browser run, KTX2, resolution or frame-rate change was made in this audit.

## One-character runtime packing trial (built and Node-verified; browser review pending 2026-10-31)

- [x] Verify existing sprite backups and make a pre-change code/catalog backup.
- [x] Pack the full Kuroda spear hero (rival_yakuza) animation set, color and glow, with original sheets preserved as fallback. Preserve full-canvas UV positions and offline blade-axis metadata.
- [x] Add opt-in per-model catalog loading for this hero and an original-sheet comparison URL.
- [x] Pass focused Node checks for pixels, UVs, load fallback and weapon effects.
- [ ] Have compare visuals at normal and zoomed scale, indoors and outside, and compare RAM. Browser appearance and memory improvement remain unverified until that review.

The source and pre-change runtime backups are in `assets/sprites_archive/sprite_packing_2026-10-31_backup/` and `assets/sprites_archive/rival_yakuza_v1_runtime_backup/`. All 12 original hero PNG hashes were verified. Six unique color/glow animation pairs were packed; guard shares idle pages. Decoded PNG checks covered all 2,016 frame slots and 3,016,397 nonzero-alpha pixels, preserving original positions, pixels and blade axes. Estimated RGBA8 plus mip allocation is 79.3 MiB packed versus 420.0 MiB for the unique originals, an 81.1% reduction in this estimate. This is not measured browser RAM.

At this trial checkpoint, only `rival_yakuza` used the packed catalog entry. A packed load failure disposes successful packed textures and falls back to originals; `?sprites=original` bypasses packed fetches for comparison. Focused Node checks passed for decoded crops, UVs, gutters, axes, aliases, bypass, load failures, late cleanup, sheet cache, sprite packing, weapon lightning and Kuroda pose. The game had not been run in a browser for this checkpoint. still needs to compare idle, walk, run, attacks, abilities and death in each facing at normal and near/far zoom, indoors and outside, including feet, blade effects and fringe; compare Firefox RAM/FPS under matching conditions.

Follow-up: observed multiple atlas poses projected during Iron Formation. The buff/downed outline and afterimage shaders had copied the texture and frame UVs without the packed crop bounds. They now share the packed sampling rule and copy texture, frame UVs, crop bounds and packed mode; afterimages retain their captured pose. Focused Node checks cover the effect bounds, packed/original mode changes and live versus frozen frames. Iron Formation still needs a browser visual retest, and the overall visual/RAM review remains open.

## Full catalog packing batch (built and Node-verified; browser review pending 2026-10-31)

- [x] Back up and SHA-verify the original sheets; keep the earlier Kuroda trial and pre-change code/catalog backup.
- [x] Pack all 29 models, preserving source pixels, frame positions, directions and timing; roundtrip-check every source frame.
- [x] Load shared atlas pages through a reference-counted cache with at most four concurrent texture loads; retain per-model fallback to originals.
- [x] Pass focused catalog, hero, sheet-cache, sprite-packing and weapon-lightning checks.
- [ ] Compare all-roster visuals and Firefox RAM/FPS in the browser against `?sprites=original`, including geisha, enforcers, glows, buffs, rally, death and zoom.

The batch contains 226 unique source textures across 157 animation stems, with 530 shared PNG pages and 29 model manifests in `assets/sprites_packed/catalog_v1/`. Its pre-change code/catalog backup is `assets/sprites_archive/catalog_v1_runtime_backup/`. Estimated RGBA8 plus mip allocation falls from 5,279.9 to 1,504.6 MiB (71.5%); this is an allocation estimate, not measured Firefox RAM or FPS. The catalog check covered 29 models, 530 unique loads and 43,756 crop addresses including aliases, plus shared texture ownership and bounded loading. No browser playtest or export was run for this batch. `?sprites=original` now bypasses packing for every character.

reported smoother midgame map movement and animations after the catalog batch, and confirmed the Iron Formation visual fix looked correct. Manual Firefox RAM/FPS measurement and the full-roster visual comparison remain open. The small PNG files hid very large decoded texture allocations; packing empty canvas space while preserving source pixels reduced the estimated allocation. The outline/ghost incident showed that every secondary sampler must carry packed crop bounds, not just the main sprite shader. Future sprite batches should verify backup hashes, pack unique sources, roundtrip-check pixels, test UVs/effects/failure fallback, use a bounded shared decode cache, retain original-sheet fallback, then compare visuals and RAM in the browser. Original sheets remain active for `?sprites=original` and load failure; `catalog_v1` is the active packed set. The earlier `rival_yakuza_v1` packed trial and superseded Kuroda review previews are archived locally. Generated perf audit files remain locally because the packer reads them.

## City decisions at 2 Hz while away (2026-11-05)

Lag step 1 done: while no player hero is in the city, crew/police/geisha target searches, sector cleanup and recovery threat scans run at 2 Hz (`settings.json` `cityDecisions.awayHz`, 0 = off); movement and swings stay at 20 Hz. Measured 12.2 → 9.1 ms per tick. Guard test `game/tools/test_city_decisions.mjs`. Step 2 (spatial grid for vision and targets) is still parked. See the lag note in L3.9 of `frontier_build_steps.md`.

## Remaining diagnosis

During the final playtest, compare map/input responsiveness while paused versus running, exercise normal movement and bot contracts, and capture a Firefox performance profile if the lag is present. The Node harness excludes browser events, DOM/layout, paint, GPU and frame presentation. Manual browser checks remain pending. Workers cannot directly access the DOM and require message-based data transfer.

Reference guidance: [MDN collision performance](https://developer.mozilla.org/en-US/docs/Games/Techniques/2D_collision_detection#collision_performance) recommends broad- and narrow-phase collision checks instead of testing every entity pair; [web.dev long-task guidance](https://web.dev/articles/optimize-long-tasks) describes how long main-thread tasks delay input; [MDN Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) documents worker isolation and message passing; and [Firefox performance best practices](https://firefox-source-docs.mozilla.org/performance/bestpractices.html) recommends profiling and measuring before and after changes.

## Frontier worker lag spike (2026-11-08)

- On the policecapbug save the 350-500 ms hitch at tick 202 is gone.
- Cause: the island route graph was built the first time a worker detoured. It is now built at save load.
- A shorter first route search was added (`sim/areas.js`, `data/world_chunks.json`).
- Only one worker sets out on a new trip per tick (`sim/frontier/workers.js`).
- Two smaller bumps of about 70-90 ms remain; they are not from workers.

## Sprite page memory (2026-11-15)
- Packed character pages: a page's decoded picture (ImageBitmap) is closed after upload to the graphics card; a compressed page's levels are dropped the same way (render/characters.js). The hero preview keeps its own uncompressed full pages.
- Detail levels (render/sprite_detail.js): screen pixels per page pixel = zoom x pixel ratio. Below 0.55 the half pages load after the zoom has rested 2 s; above 0.68 the full pages load at once. The swap is in place on the same texture. A missing half or compressed page falls back to the PNG.
- Model sheets that no sprite has used for 180 s are unloaded (sweepSheets, every 5 s from view.js) and load again when needed.
- Video settings, Compressed sprites: Far zoom only (default; half pages compressed), Everywhere (also full pages; needs `make_ktx2_pages.mjs --full`), Off. Read when the game starts. Transcoder: three 0.186.1 basis files from the CDN.
- Graphics memory per page with mip levels: 4 bytes a pixel as PNG, 1 byte compressed. The P readout (seven lines since 2026-12-02) no longer shows sprite page counts; it shows fps, main-thread work, the whole frame with the graphics card time, the draw parts, the frame parts and the costliest panels.
- Sizes: catalog_v1 914 pages 409 MB on disk; half PNGs 145 MB; half KTX2 98 MB.
- Tests: tools/test_sprite_detail.mjs.

## Frontier frame rate on Sharp (2026-12-03)
Sharp video setting (3196x1504), Firefox, RTX 2070, riding at max zoom: 25 to 38 fps before, 42 fps after; main-thread work 21 to 15.4 ms; graphics card about 18.6 to 9.2 ms.
- Per-object three.js cost (about 5 microseconds for each drawn object, 800 to 2,400 draws): prop batcher, view-box draw sort, far props rest, one matrix update a frame.
- Island ground shader: the driver read all 24 material slots at every pixel (96 texture reads); now the 8 strongest materials are picked first and only those are read (32 reads).
- HUD text rewritten every frame with the same words forced layouts: text now goes through src/set_text.js, and hud_layout.js measures a panel only after it changed.
- Shader recompiles on each dash: render/keep_shaders.js.
- Ground chunks built in the frame (60 to 160 ms each): chunk worker.
- Card timing: timer query where the browser has it, else a one-pixel read-back every 64 frames, kept out of the work figure.

## Frontier frame rate, second round (2026-12-03)
- Rides 9 to 12 on Sharp (Firefox, max zoom, gallop): 44, 50, 50, 60 fps; game work per frame 14.0 to 9.0 ms. Ride 12: whole frame 16.7 ms, 10 of 475 frames late, 1 of them from work.
- Causes fixed:
  - Whole buffers sent every frame: idle particle systems and ship foam (draw range 0 still uploads), the crow flock, prop batch runs. Now addUpdateRange on the used or changed rows only, and idle particle systems are hidden.
  - Prop set refresh every 12 units of camera travel rebuilt the whole draw-order overlap base (about 8 ms hitch once a second at a gallop). draw_order.js carryOver keeps pairs of things whose screen box is unchanged; rebuild 8.3 to 1.7 ms.
  - About 75 HUD writes a frame that set the value already there (each a style check in Chromium). src/dom_quiet.js quietDom() skips them.
  - Closed menus (police, clinic, land office) still did their work each frame; they now return at once.
  - The unit list (Object.values of entities) was built about 21 times a frame in view.js and abilityfx.js; now once.
  - Far things are measured in full only when the view could have reached them (view.js farOdo).
- Reading the fps panel: "late, last 8 s: N of M frames (K from work)". Late = more than 25 ms since the frame before; from work = that frame's game work was over 15 ms. Late frames not from work are the graphics side or the browser.
- A lower resolution did not raise fps (one step below Sharp: graphics time hardly moved with under half the pixels), so the game is not pixel-bound. Do not ask for lower-resolution tests.
- The "card about" figure in Firefox tracks the refresh (15.4 at a steady 60 fps); not a cost to chase.
- The test browser pane and Node tests run on the player's own PC and lag a game being played there (fake naval lag seen 2026-12-03). Never run them during a playtest.

## 100-a-side battles (2026-11-21)

Ticks about 20-25% faster in a 100-a-side battle, same fight results.

- `sim/combat.js`: units with no clan that are not town workers (riderless war horses, scenery) drop out of target searches on the cheap checks; the attackers of a target come from an index built by engage (`attackersOf`) instead of scanning every unit.
- `sim/util.js`: the spatial squares are also split by owner (`nearOthers`), so a search for enemies skips its own side.
- `sim/separation.js`: number keys per square instead of text keys; the neighbour list is reused unless the unit moved to another square.
- `sim/large_fights.js`: the pair search is shortened; groups and their order are unchanged.
- `sim/frontier/town_grid.js`: each camp keeps the box round all of its blocker boxes, so `tryMove` skips far camps.
- `sim/game.js`: the push pass memoizes nearby blockers per unit and skips the search when there are none.
- `sim/game.js`: `loadState` refreshes the per-tick unit indexes.
- The tick-0 burst of about 400 path searches is left as is: 400 simultaneous orders do not happen in play.
- Still left: target search.


## Worker routes (2026-11-22)

- Worker routes read a per-town blocked-cell lookup (`sim/frontier/town_grid.js` `townBlockedCells`); the route cache holds 512 and keeps in-use routes (`frontier.json`). Route search time is about a third of before on wartest1camp.
## Governor and general reviews (2026-11-23)
- Towns take turns for the governor review (sim/frontier/governor.js, s.govPhase), still every reviewTicks economy ticks. The general's 30 s town check works the same way (sim/war_general_brain.js, townsDue).
- zones.js linkedRoads and streets.js streets compare their cache keys in parts. Street wobble is precomputed per town. The results are unchanged.
- On wartest1camp the worst tick is about a third of what it was (about 195 to 70 ms in the cloud).
- Fog banks (render/weather.js) discard pixels outside their oval before running the noise (speed only, pixel-identical). Fog banks are almost all of the weather's GPU cost, at any fog amount.
- Still open: the economy tick (about 12 ms), crewStep (about 5 ms a step), and a 15 to 45 ms review for the largest towns.
