# Frontier build steps

Ordered, self-contained build phases for the frontier expansion described in
[frontier_campaign_plan.md](frontier_campaign_plan.md). Each step is a card that one thread can run
alone, following [step_runner_guide.md](step_runner_guide.md) (read it first: it holds the tags,
rules, test pattern and regression set).

Drafted 2026-11-01. Proposed home: `docs/frontier_build_steps.md`. **Nothing here is approved to
build until OKs a phase.** Numbers in `data/frontier.json` are placeholders for to tune.

## Blueprint and presentation workflow

Settled (2026-11-03):

- Structure: coastlines, rivers/lakes, ranges, routes, crossings and authored locations belong to the blueprint sources. Current inputs are `docs/images/frontier/blueprint/blueprint.py`, its generated `world_blueprint_v2.json`, the authored `docs/images/frontier/blueprint/world_reshape_v1.json` overlay, and `game/data/world_overrides.json`. Keep generator-script and generated-blueprint edits reproducible; do not hand-edit `game/data/world.json`.
- Review the combined effective blueprint, including overrides and generator adjustments. Apply approved structural changes through `tools/seed_world.mjs`, validate, then refresh world/atlas references together. An old design preview is not evidence of the current world.
- Presentation: illustration, textures, decorative prop density, labels and UI styling follow the structure. Changes to walkability or gameplay behavior belong to structure/simulation even when prompted by an art issue. Preserve exact coordinate registration; never move gameplay features to fit a painting.
- Simulation owns rules and live state. Rendering/UI read them; an illustration is not a second source of geometry, locations or discovery state.
- Current effective blueprint reference: run `node tools/prepare_atlas_reference.mjs --version v2` after applying approved source edits. It checks that base blueprint + reshape overlay + overrides + generator reproduce the current world, then exports the terrain, exact feature layer, structural snapshot and human review sheet in `assets/environment/island/atlas/`. It does not change runtime files. The older `v2_*.png` design previews are historical, not this combined current view.
- Before art generation or map integration, run `node tools/prepare_atlas_reference.mjs --check --version v2`. It fails for changed inputs, missing/modified exports or blueprint/world disagreement. `node tools/seed_world.mjs --check` checks only the blueprint/world match, without writing the world or preview. Both checks ignore JSON key ordering during world comparison. References fingerprint blueprint/config/generator/helper inputs and export content; they do not automatically update an existing illustration.

### Mountain and lake reshape before atlas completion (2026-11-03)

**Status (2026-11-03):** approved revision 2; MR0–MR3 complete and the reshaped world is applied. MR4 Node checks pass; confirms the reshaped geography is in game and looks nice; full traversal coverage is not claimed. L1/L2 approved outlines retained; a local V4 shoulder adjustment preserves cache K37 and S42 retains its original buildable clearing substrate. All authored locations and 20 passes/17 crossing anchors are fixed; capital/port unchanged. [Current effective review](../assets/environment/island/atlas/atlas_review_v2.png), [blueprint overlay](images/frontier/blueprint/world_reshape_v1.json), [build report](../assets/environment/island/reshape/reshape_build_report_v2.json). Original proposal/reference/illustration sources remain preserved. Save migration waived; no save deleted/reset.

**Fishing grounds moved (2026-11-24):** the 8 rich fishing grounds (N069 N071 N073 N078 N089 N094 N106 N107) were moved to the nearest walkable shore (20 to 464 units; 5 sat behind coast cliffs, N107 out in a marsh lake) and re-pinned there in world_reshape_v1.json, with matching world_overrides.json move entries. Only their node records changed in world.json. The generator's corridor drift (10 corridors) was already there and is left as is.

**Goal:** make the six existing ranges read as natural mountain systems through bends, varied widths, tapering ends, foothill pockets and occasional secondary ridges. Preserve their regional identity and strategic role, especially the central barrier and dry range. Avoid replacing straight bands with equally uniform zigzags or random disconnected rocks. Also reshape the two main lakes (L1 Lake of Still Bells and L2 Reedmirror Lake) into believable basins with varied widths, irregular but coherent shores, modest coves and tapered ends. Avoid circular stamps, uniform-width ovals and noisy starburst outlines.

**Bounded scope:** keep the island outline, islets, capital/harbors, broad biome regions, lake identities/general locations and river network. Preserve authored site/node/camp/set-piece identities and positions, pass identities and usable connections, and the 9 bridge/8 ford records. Range-local hills and the dry skirt may change with the new relief; main-lake footprints and shoreline/marsh edges may change within approved envelopes. Prefer reshaping mountains around protected locations; list any unavoidable pass/source/location adjustment for before applying it. Routes are derived and may change legitimately.

| Phase | Work / deliverable | Exit check |
|---|---|---|
| [x] MR0 Baseline and constraints | Record current source/world hashes, six range footprints, both main-lake footprints/widths, 20 passes, river sources and all crossing/location records. Make one readable current/proposed overlay with protected points. Use the existing atlas snapshot and Git checkpoint; preserve original reference/art files. | Baseline inventories and source provenance recorded; no world edits. |
| [x] MR1 Shape proposal | Design a coherent new spine/width/taper for each range in blueprint coordinates. Prioritize the central spine and northern belt, then dry/southern/eastern ranges. Propose both main-lake basin outlines, length/width profiles, surface areas and bounding envelopes in world units, fitted to nearby relief and the Reedmirror wetland. Show before/after terrain masks, lake shores, hill changes, passages and source relationships on a label-clean preview. | **Approval needed: mountain/lake shapes, proposed lake widths and any listed exceptions before applying them.** |
| [x] MR2 Deterministic source pipeline | Add the approved authored range and lake geometry to the blueprint source. Separate terrain rebuilding from procedural placement so existing sites, resources, camps and set pieces remain pinned. Preserve stable IDs; keep preview/candidate outputs separate from live files until validated. | Repeated builds from identical sources agree; inventory diff shows only approved changes. Script + generated blueprint stay reproducible. |
| [x] MR3 Apply and derive | Generate the candidate world from blueprint + overrides, including shoreline rounding, coastal cliffs and dry-skirt rules. Recompute corridors, pass/crossing use, site access and stats; compare against the baseline. Apply the approved candidate through the generator, never by hand-editing world.json. | World validation passes; protected locations remain usable; every retained pass/crossing has an actual open connection; lake inlet/outlet continuity and protected shore access hold; no unexpected relocated/deleted records. Blueprint/world synchronization passes. |
| [ ] MR4 Runtime checks and playtest | Check terrain, cliff/rim/corner placement, high-ground biome selection, lake-bank fit/rounding and water transitions, water/source joins, prop blockers and movement along the new ranges/shores. tours central/northern/dry ranges, both lake shores and affected passes/crossings using the existing playtest setup. | Focused Node checks pass and accepts shape, art and traversal. Report pre-existing failures separately; no blanket all-tests-pass claim. |
| [ ] MR5 Refresh atlas and handoff | Rebuild the effective blueprint/reference and inspect changed terrain/feature overlays. Produce a new versioned illustration from that reference using the accepted style; compare registration before atlas UI integration. | Freshness gate passes; approves the updated map art/alignment. Retain old illustration as a style/history source, not current geography. Return to atlas UI, actual bridge/ford art/fitting, then W4. |

**Applied implementation (2026-11-03):** the base blueprint is unchanged. The authored reshape overlay composes geometry and pins all locations before overrides/derived routing; no placement RNG is rerun. Variable-width sampled range spines/spurs and irregular lake outlines include compatibility bounds. `seed_world.mjs --output <candidate.json> --preview <candidate.png>` validates before any write; protected-point drift rejects the build. Base-blueprint fingerprint changes require explicit overlay rebase/review. The ordinary-prop rounding fix validates emitted coordinates before land/ownership checks. No shader, economy, combat or density changes.

**Implementation guardrails:**

- **Ashen Wash (V4):** include a few broad, asymmetric meanders through the drylands in MR1's before/after proposal; avoid a straight diagonal, regular sine wave or tightly pinched bends. Keep source and mouth anchors, general valley corridor, river identity and existing width/taper behavior. Preserve the six V4 ford IDs and their usable connections; if crossing coordinates must follow the new channel, show each proposed shift and affected route in the approval preview rather than leaving markers at the old river. Keep protected shore locations clear. Update river points, rasterized channel, crossing metadata, derived routes and atlas overlays together in MR2–MR4. Other rivers remain unchanged except already-approved join fixes; source-pool redesign is still separate.
- Existing `blueprint.py` computes passes, water sources and procedural placements from terrain and shared random sequences. Do not simply edit `RANGES` and overwrite its outputs: that could move unrelated content. MR2 must explicitly preserve those placements and report deltas before MR3 writes live outputs.
- Current range metadata uses spines/half-widths. If variable widths or secondary ridges require a schema extension, update the blueprint producer, `seed_world.mjs` and range-art selection together; terrain rows and range metadata must describe the same mountains. Keep simulation pure and seeded; use existing art and placement systems.
- Lake outlines must be authored/reproducible, rasterized into the authoritative terrain and reflected in lake metadata. Audit radius-only consumers before introducing an outline/width schema; retain compatible bounds or update consumers explicitly. Keep water continuous without thin artificial necks, isolated water specks or stranded shore features. Preserve marsh character and existing inland-bank widths unless a geometry fix is demonstrated. Tiny source tarns and full river-source redesign remain separate.
- Pass approaches need usable clearance on both sides. River sources must remain connected to their actual channels; do not invent waterfalls, cut rivers off with new mountain cells, or widen crossings silently. Full source-pool redesign and new bridge/ford art remain separate work; the two main-lake outlines/widths are included here.
- Review the **effective** result after overrides and generator repairs, not only the raw design mask. Current source/world reproducibility is confirmed with the active authored reshape overlay; keep `node tools/seed_world.mjs --check` as the synchronization gate.
- No new art generation until the new mountain/lake geography passes MR4. Existing atlas freshness must fail after source/world changes until references are rebuilt. A source hash alone does not certify illustrated geography.

**Targeted files:** `docs/images/frontier/blueprint/blueprint.py` and its generated JSON, `game/data/world_overrides.json`, `tools/seed_world.mjs`, generated `game/data/world.json`, and range-art helpers/config only where the new shape requires them. Reuse `tools/prepare_atlas_reference.mjs` for current effective previews. Do not change combat, economy, discovery rules, clustering density or the accepted water shader for this phase.

**MR4 checks:** `validateWorld`/`test_world_data.mjs` and `test_frontier_world.mjs` for world/access invariants; `test_island_edges.mjs`, `test_p3_edges.mjs`, `test_inland_banks.mjs` and `test_world_coast.mjs` for terrain/water/movement; `test_world_paint.mjs`, `test_chunk_gen.mjs` and `test_prop_clusters.mjs` for streamed ground/props. Add one focused reshape regression for protected-record preservation, pass/source connectivity and deterministic output. If terrain fixtures need relocation, first demonstrate that their invariant still holds; do not weaken old assertions to obtain a pass. Run only relevant checks during implementation, the listed set at the phase checkpoint, then manual review; no browser automation or broad simulation runs.

**MR5 progress (2026-11-03):** current reference v2 and post-reshape illustration trial v2 are saved; source v1 remains preserved. confirmed the geography appears in game and looks nice. approved the v2 art look. Full overlay/runtime alignment and detailed traversal coverage remain open.

**Each phase:** update its box only after its exit check; Docs keeper commits completed work locally, no push. Stop for the two design/art approvals and the runtime playtest. MR1 design approval is recorded; MR4 manual acceptance and MR5 new artwork remain pending.

### Atlas reference checkpoint (2026-11-03)

- [x] Step 1: combined current blueprint preview and freshness gate; 14,000 × 8,000 world units map to a north-up 2,800 × 1,600 artwork rectangle with no padding or crop (5 units/pixel).
- [x] Step 2a: save exact illustration prompt and generate one terrain-only trial with the built-in image tool (2026-11-03). Native output 1659 × 948, correct 7:4 aspect; source preserved without resizing.
- [x] Step 2b style: likes the trial's illustrated look (2026-11-03).
- [ ] Step 2b geography: mountain/lake reshape is applied and reference v2 refreshed; updated illustration v2 is generated; approved the v2 look; full overlay/runtime alignment acceptance remains pending. Current v1 is a style trial; it has not been accepted as final runtime geography. [Trial manifest](../assets/environment/island/atlas/atlas_illustration_manifest_v1.json).
- [x] Step 3 build (2026-11-03): chosen Map first. Installed the native v2 illustration with a compact top rail, shared marker/key geometry and counts, exact zone/biome/grid/coordinate hover, layer switches, Fit island and Your location. Full terrain is visible; sites/camps/resources require discovery. All 9 bridges (H), 8 fords (X) and 20 passes (hollow diamond) show when Crossings & passes is enabled, with matching key and type/ID hover. Zone names uses the named blueprint regions confirmed, with collision-aware labels and persistent region hover. Fixed World CSS overriding the closed/hidden state; travel/details now occupy a row above the map within the viewport, without scrollbars. Closing clears pending travel/pin drafts. No live units/camera footprint; City/minimap behavior retained. Focused atlas, world-map and command-UI checks pass, including marker locations, zone labels/bounds/hover and hidden-state CSS priority.
- [ ] Step 3 playtest: calls the runtime map phenomenal (2026-11-03); refresh/review crossing/pass markers, zone labels, closing via button/M/Esc and the travel bar placement. Retain full artwork/overlay alignment, layers/key, hover, discovery, pins, pan/zoom/location/fit, dev travel and City checks. No browser automation; checks the look. Illustration aspect/coordinate registration alone does not certify every painted feature matches the world.
- [ ] Linked crossing phase: actual bridge/ford art and world fitting; reference records 9 bridges and 8 fords, without claiming those 17 records have been fitted or validated as usable crossings.

Reference roles (current revision v2; v1 retained as historical style-trial input): `atlas_blueprint_v2.png` is the clean artwork input; `atlas_registration_v2.png` adds data features in the same rectangle. `atlas_review_v2.png` has a separate 240px header/legend and must not be used as the artwork target. `atlas_effective_blueprint_v2.json` is a generated combined structural snapshot, not an editable second source. `atlas_features_v2.json/.svg` preserve exact positions for later overlays. Full terrain/feature review references include undiscovered records; that does not authorize exposing undiscovered sites in the game UI.

Runtime registration: `game/data/world_atlas.json` records the installed `game/art/maps/world_atlas_v2.png`, exact world bounds and source hashes. After structural/painting changes, refresh the reference, run `node game/tools/test_world_atlas.mjs` and review/regenerate the illustration before updating these hashes. The reference freshness command does not replace or certify the painting. Original illustration/reference versions remain preserved.

## Basic campaign loop pass (approved, 2026-11-03)

approved a broad functional **explore → found → gather → build → fight** build using existing art and simple readable UI: "yea can you do it in phased checkpoints" (2026-11-03). Approval persists across the Claude handoff; no repeat build-permission request is needed within this scope. Reuse built F2 economy and F4 town controls. These are slices through the existing phases below, not replacement systems or permission to mark whole phases complete.

| Slice | Deliverable | Exit check |
|---|---|---|
| [x] Loop 1: usable wilderness (built 2026-11-04, OK to commit) | Finish the atlas refresh check and basic crossing fitting; add authored W4 camps, node/site props and scouting with existing assets. Carry required campaign city-away safeguards from C into the prerequisite work. | Explore, cross rivers/passes, find resources and scout a founding location; camp claims survive unloading/save-load. |
| [x] Loop 2: expedition and founding (built 2026-11-04, OK to commit; E5 stand-in art) | E2–E5: hire settlers at HQ, escort them, found on valid buildable ground using the settled E1 rules, and draw a starter town from its real settlement record. | One real expedition creates a persistent owned town; invalid founding changes nothing. |
| [ ] Loop 3: gather and build | Build the town design in [Loop 3 design](#loop-3-design-tim-2026-11-04): town grid with a big core, housing/farm/work zones with health and housing growth stages, placed buildings (town hall, storehouse, node camps, stockade, gates), town roads and the trap check, workers as shuttle records, small resource spots plus rich deposits, and the build bar (mock first). Step cards are written in detail just before the loop is built. | Workers carry stock from spots to drop-offs; construction spends stock and work; zones grow, abandon and recover; finished buildings change town output/capacity. No manual resource grind. |
| [ ] Loop 4: complete the playthrough | Use existing hero/crew combat against W4 camps, persistent rewards, resupply and basic town defence. Exercise departure, founding, production, construction and fighting in one save. | Complete the loop through ordinary commands; save/load and walk away/return preserve outcomes. Players and bots use the same rules. |
| [ ] Loop 5: scale the functional world | Increase representative active camps/units and founded towns in the canonical playtest setup; measure sim, chunk/render cost and UI responsiveness. | Report measured limits and fix the first actual bottleneck before increasing load again. Distant towns keep correct economy without permanently active chunks. |

Keep new character/building art, full inter-town trade/shipments, strategic army battles, sieges and native/story expansion in their existing later cards unless a real prerequisite is identified. First combat here is hero/crew against camps, not a claim that F6 (war) is complete. Keep all new rules in the sim, tuning in data, state saveable and structural edits blueprint-first. Commit each tested slice locally and stop at its playable checkpoint for the review. Reuse the existing save and test setup; do not reset the capital save.

**Build order (2026-11-04):** finish Loops 3 and 4 first (one playable save). After each loop, tick the phase steps it really closed. Then continue the phases as "deepen" passes (F3, rest of F5, F6 war). Loop 5 (scale) runs after F3.

### Loop 3 design (2026-11-04)

Settled in the design session "Add build detail to frontier plan" ("yes that is everything all perfect"). Replaces the earlier Loop 3 design notes; the node-count question is answered by Resources below. Numbers are placeholders in `frontier.json`.

**Town building**
1. **Core rule.** Zones decide HOW MUCH a town makes; placed buildings decide WHAT it can do.
   - Zones (grown): housing, farm, work for now (more kinds later). Output = painted cells × zone level × zone health. Buildings in a zone are its look (stage and variety), not separate rules.
   - Placed (one by one, RTS style): town hall, storehouse and drop-offs, node camps, walls, gates, stockade, and anything with a menu (barracks, market, shrine, clinic). Click one to train workers or units, upgrade its tier or research tech. Warfare uses the same placed pattern.
   - The governor fills whatever the player hasn't placed or zoned, and never repaints the player's cells.
   - Erased cells are never re-zoned by the governor; the orders goal step stays done after Initiative is turned Off (2026-11-21; `campaign_goals.js` town.initiativeOnce, `commands.js`, `placement.js`).
   - Today's types map to: house → housing zone, farm → farm zone, workshop → work zone; lumber_camp and quarry → placed node camps (drop-offs); town_hall, storehouse and stockade are placed.
2. **Zone health** = needs met (food, workers, road access). Healthy zones grow; only housing grows in stages for now (hut → house → bigger house). A zone short of needs for N economy ticks is abandoned: empty, no output; it recovers when needs return, nothing is destroyed. Building looks show zone health. Later, a zone's level unlocks options when clicked.
3. **Town hall tiers.** Upgrades on resource/tech goals unlock the next tier of buildings, zones and tech (ties into the F6 war hall tiers). **Updated (2026-11-05):** one build ring per hall tier (150 / 300 / 600 units) replaces the separate core, and tiers cap the cells per zone type; see [Economy balance pass](#economy-balance-pass-b0-b7).
4. **Grid.** A grid of cells around the town hall replaces the spiral slots in `sim/frontier/town_layout.js`. 1 cell = 1 small building; big buildings take 2 × 2. The grid covers the town's 600-unit work range. Zones, town buildings, walls and gates go only inside the tier's build ring (150 / 300 / 600 units; 2026-11-05, replaces the separate core); only roads and work camps may go outside. Farm zones go anywhere in the grid with a road, with a bonus on fertile land. Beyond 600 units a farm is a placed farmstead camp (same rule as F5.7 work camps).
5. **Construction phases:** cleared → frame → finished. Stock is paid at the start, then workers and time. Overgrown cells are cleared by workers automatically. Founding paints a cleared-ground patch under the new town; the current dirt-trail ground patch is the stand-in for the clearing texture.
6. **Build bar (town panel).** Roads, walls, zone brushes (housing, farm, work), eraser, plus the placed buildings. Click-drag rectangles; the ghost is green (allowed) or red with the reason; right click or Esc cancels. Buildable ground only, not road or water. Zone cells grow only within a few cells of a town road ("needs road" otherwise). Farm cells become crop fields with a farmhouse every few cells. The zone tint shows only while the build bar is open, plus a health tint overlay. Clicking a building shows a tooltip: what it is, its zone, its state and the zone's state. Mock first, approves before building.
7. **Roads and walls for Loop 3:** town roads, stockade ring, gates and the "would trap" check. World roads wait for F3.

**Workers**
8. Houses give people; the town hall trains workers. Each worker is a saved record `{ node, dropoff, phase 0-1, carrying }` shuttling between a resource spot and the nearest drop-off (town hall, storehouse, node camp). Output = loads per round trip, so distance matters.
9. Off screen the sim advances `phase` with math. When a player, bot army or raid comes within about 3 screens (number in data), records become real walking units at their phase and carrying state, so they are already there on arrival; they turn back into records when everyone leaves. Many workers can spawn over a few ticks, or one record can stand for a small group. Same records for every player and bot.
10. Workers can only be attacked while their area is loaded.
11. The governor sends idle workers to the nearest needed spot. Player RTS control (select workers, right-click a spot) is built early, for when the player manages the town.

**Resources**
12. Two layers:
    - **Small spots everywhere** (new): timber 5-20 trees, stone 2-5 rocks, fish 2-4 shore markers, optional forage 3-6 bushes. Real added props, auto-clustered by a seeded tool and placed on top of the existing art (the tool clears natural props under each cluster; other natural props stay as they are). Size = amount. Fixed all over the map (not spawned at founding), drawn only in nearby chunks.
    - **Rich deposits** = the existing 107 nodes: much higher yield, worth far work camps and fighting over; ore (gold later) comes only from deposits. Same piece system with bigger, rarer art (old-growth forest 20-40 trees, quarry face 6-10 rocks); always on the maps once discovered.
    - Food comes mainly from farm zones (fertile bonus) plus fishing.
13. Harvest stages per piece: tree full → stump → sapling → full; rock full → chipped → rubble → slowly back. The last piece never drops below a trickle (never runs dry, no grind).
14. The tool writes a generated data file the sim reads (the sim owns locations, art follows). It prints a coverage report (every buildable spot has some timber and stone within 600 units, less timber in dry lands); OKs the numbers. Only worked spots are saved (changes-only list).
15. Hover: a small twinkle (not a glow) and a tooltip (kind, amount left, state, who works it). The minimap shows spots only nearby or zoomed in; the World map has a layer toggle; fog applies.
16. Until the tool exists, forest terrain counts as timber anywhere, plus a small node bump. Core resources already work at full speed anywhere and nodes add up to +60% each (Loop 2 follow-up). Later pass: a fuller RTS resource system (gold, ore, more kinds).

**Feel (later brainstorm):** visible workers carrying goods, production chains and builders walking to sites, Settlers style.

**Still open (placeholders, not blockers):** numbers (worker cost and training time, core size, zone growth speed, spot yields, tier goals); art (spot and deposit pieces with harvest stages; stand-ins from existing props until then); the build bar mock.

### Loop 3 build cards (OK, 2026-11-04)

Built from the Loop 3 design above. These cards replace the old F5.1–F5.4 and F5.x detail for this loop; F5 keeps its later cards (F5.5 art, F5.7 work camps). the answers (2026-11-04): once a town has workers, idle `forage` stops (L3.5); old towns migrate to the grid (L3.1, L3.3); the test starter frontier towns stay for now and are removed after E6 (card E6b). Card format and rules: `docs/step_runner_guide.md`.

#### Shared for every Loop 3 card

**Reads:** START_HERE.md, docs/usage.md, step_runner_guide.md, the whole plan, the card, and the
files the card names. Function lists only (grep `^export\|function `) for anything else.

**Code that exists today (verified 2026-11-04):**
- Hub `game/src/sim/frontier/frontier.js` `createFrontier`: `modules` list, each with
  `econTick(ctx)` and/or `command(e, c, ctx)`; economy runs every `data.cadenceTicks` sim ticks.
- `construction.js`: `queue(sid, type, cell, opts)`, `authorize`, `cancel`, `finish`, `econTick`
  (one project at a time, pays stock, then `progress += s.builders`).
- `economy.js`: `assignJobs`, `produce` (output per worker x `traitFactor`), `forage`, `eat`,
  `grow`, `review`. `governor.js`: `rules`, `promote`, `review`, `approve`.
- `commands.js` actions: `setPriority setBudget setAutoBuild approveSuggestion setTax authorize
  cancel queue`. `founding.js`: `siteTraits`, `createFounding`.
- `town_layout.js` `townSlot(i)` spiral, spacing 11 units, used by `construction.queue` (cell = int)
  and `game/src/town_props.js` (`townProps`, `townPlots`, `plotInfo`).
- `game/src/sim/camps.js` `suspend(rec)` / `wake(c, rec)`: the pattern for records that become
  units when their chunk is active (`areas.js` `loadRadius`). `game/src/world_features.js`
  `nodePropsInChunk`, `siteReport`, `featureTip`.
- `frontier.json` buildings: town_hall house farm lumber_camp quarry workshop storehouse stockade.
- Controls panel: `game/index.html` line ~508, section `<h4>Frontier towns</h4>`.
- Screen width is about 52 world units, so "3 screens" is about 160 units.

**Do not touch (any Loop 3 card):** `world.json` (generated; nodes are read, never edited),
`world_paint.json`, `biome_props.json` and `sim/prop_clusters.js` (natural props stay as they
are), `sim/camps.js` (copy its pattern, don't edit it), combat, bandits, city code, the atlas and
shaders, the capital save. `sim/game.js`: one hook line per card at most, named in the card.

**Every checkpoint:** game starts, the card's test passes, the regression set has no new failures,
changed browser files pass the `.mjs` syntax copy, and a one-line done note goes to the
coordinator. All new numbers go in `frontier.json` with `"_note": "placeholder, to tune"`.

**Save shape:** bump `frontier.json` `version`. `world.js` migrates old towns when it loads (spiral
slot -> grid cell at the same world spot; house/farm/workshop -> 1-cell zones; L3.3).


#### L3.0. Build bar mock and numbers  [TIM] — [x] done 2026-11-04 ("all perfect")
A SMALL thread makes one mock image of the town panel build bar (Road, Wall, Gate, Housing, Farm,
Work, Eraser, placed-building picker), a ghost rectangle (green and red with a reason), the zone
health tint, and a building tooltip. It also lists every placeholder number from L3.1–L3.6 in one
table. approves the mock and the numbers before L3.7/L3.8. L3.1–L3.6 can start before this.

#### L3.1. Town grid  [SMALL] — [x] done 2026-11-04 ("all perfect")
Needs: Loop 2
Files: new `game/src/sim/frontier/town_grid.js` (pure), `construction.js` (`queue` default cell),
`world.js` (migration), `founding.js` (grid at founding), `game/src/town_props.js` (positions),
`frontier.json` (`townGrid`), new `game/tools/test_town_grid.mjs`.
Do:
  1. `frontier.json` `townGrid: { cellSize: 11, radius: 600, coreRadius: 250, corePerTier: 100 }`.
  2. `town_grid.js` exports `gridSize(data)` (cells per side), `cellToWorld(s, i)`,
     `worldToCell(s, x, z)`, `inCore(s, i, data)`, `makeGrid(s, worldData, data)`.
  3. `settlement.grid = { n, ground, use, zone, by, stage }`. Each is a string of `n*n` chars:
     ground `x` unbuildable, `o` overgrown, `c` cleared; use `.` free, `r` road, `w` wall, `g` gate,
     `B` building; zone `.`, `h` housing, `f` farm, `k` work; by `.` none, `p` player, `g` governor;
     stage `0`–`3`. Strings, not arrays, keep saves small.
  4. Founding calls `makeGrid`, which marks water, mountain, river and marsh cells `x`. The town
     hall takes the centre cell (`B`).
  5. Buildings and projects keep `cell` as a grid index. `queue` without a cell takes the nearest
     free cleared core cell. `town_props.js` uses `cellToWorld` in place of `townSlot`.
  6. Migration: an old town's spiral cells are moved to the grid cell under the same world spot.
     `town_layout.js` stays for that migration only.
Check (pass/fail): `cellToWorld`/`worldToCell` round-trip; founding over a lake edge marks those
cells `x`; a migrated old save draws every building within half a cell of its old spot; the grid
survives save/load; `queue` never picks an `x` or used cell.
In game: the town looks the same as before.
Done note: "L3.1 town grid in."

#### L3.2. Place and remove, with the trap check  [SMALL] — [x] done 2026-11-04 ("perfect")
Needs: L3.1
Files: new `game/src/sim/frontier/placement.js` (module in `frontier.js` `modules`),
`commands.js` (route the actions), `frontier.json` (`size` per building, `placeCosts`), new
`game/tools/test_frontier_place.mjs`.
Do:
  1. Action `{ type: 'frontier', action: 'place', town, kind, cells: [i, ...], dryRun }`. `kind`
     is `road`, `wall`, `gate` or a placed building type (`size` 1 or 2 means 1x1 or 2x2).
  2. Receipt `{ ok, reason, cost, cells }`. Reasons: `outside grid`, `unbuildable`, `occupied`,
     `core only`, `would trap`, `cannot afford`. `dryRun` changes nothing.
  3. Trap check: flood-fill from the gates (and from the grid edge while there are no walls) over
     roads, gates and free cells. Reject if any building or zoned cell loses every path.
  4. Overgrown cells are cleared by workers as part of the job (L3.3 work order), never by hand.
  5. A placed building queues a normal project (`construction.queue` with the cell). Its phases
     are cleared, frame, finished (`project.phase`), with stock paid at the start (unchanged).
  6. Action `remove { town, cells }` (the eraser): it removes roads, walls, gates, zones or an
     unbuilt project (refund rule unchanged), and never the town hall.
  7. The governor's placements use these same actions, with `by = 'g'`.
Check (pass/fail): a wall ring with no gate is refused (`would trap`) and the same ring with a gate
is accepted; a dry run changes no state (deep-equal before and after); a road cut that strands a
house is refused; a 2x2 building over one used cell is refused; every refusal changes nothing.
Done note: "L3.2 placement and trap check in."

#### L3.3. Zones, health and growth  [STRONG] — [x] done 2026-11-04 ("perfect")
Needs: L3.2
Files: new `game/src/sim/frontier/zones.js` (module), `economy.js` (zone output replaces
house/farm/workshop building output), `world.js` (migration), `governor.js` (auto-zone),
`frontier.json` (`zones` block), new `game/tools/test_frontier_zones.mjs`.
Do:
  1. Action `zone { town, kind: 'housing'|'farm'|'work', rect: [c0, r0, c1, r1] }`. Housing and
     work go in the core only; farm goes anywhere in the grid. Cells are on buildable ground and
     not used. `by = 'p'`. The eraser (`remove`) unzones.
  2. `frontier.json` `zones`: per kind, `needs` (food, workers per cell, road within `roadReach`
     cells), `output` per cell per level (housing: people; farm: food; work: goods recipe),
     `stages` (housing: hut, house, large_house), `growTicks`, `abandonTicks`, fertile bonus.
  3. Each review, per zone kind: health 0–1 from needs met. A cell grows one stage after
     `growTicks` healthy economy ticks. After `abandonTicks` short, the cell is abandoned: no output
     or housing, `stage` kept, recovers when needs return. Nothing is destroyed.
  4. Output = sum over cells of (stage level x health x per-cell rate x trait factor). The farm
     fertile bonus uses `traitEffects`. Cells with no road within `roadReach` stay at stage 0 with
     `waiting: 'needs road'`.
  5. Migration: an old `house`, `farm` or `workshop` building becomes its zone kind on its cell at
     the matching stage, so a migrated town gives the same totals within 5%.
  6. The governor zones cells (`by = 'g'`) only where `by == '.'`, never over `p` cells, near
     roads, following its existing priority rules.
Check (pass/fail): a housing zone next to a road grows hut -> house -> large_house, while one
with no road stays at stage 0 with `needs road`; starving a farm zone for `abandonTicks` sets its
output to 0, and refeeding it recovers it; the governor never changes a `p` cell; a migrated old
save keeps pop, food and goods totals within 5% over 100 economy ticks; no zone kind or number is
hard-coded.
Done note: "L3.3 zones, health and growth in."
Built notes (2026-11-04): the town hall counts as a road for zone growth (`hallIsRoad` in `frontier.json`); farm zones skip the food need; ground clearing for placed buildings is still instant in `construction.js` until the L3.5 worker order.

#### L3.4. Resource spots tool  [SMALL, then TIM numbers] — [x] done 2026-11-04 (approved the numbers as they are)
Needs: none (can run beside L3.1–L3.3)
Files: new `tools/seed_resource_spots.mjs`, generated `game/data/world_spots.json`, new
`game/src/sim/resource_spots.js` (pure lookups), new `game/tools/test_resource_spots.mjs`.
Do:
  1. A seeded tool reads `world.json` (terrain, biomes, nodes) and writes `world_spots.json`:
     `{ version, seed, chunkSize, spots: [{ id, kind: 'timber'|'stone'|'fish'|'forage', x, z,
     pieces: [[dx, dz, variant], ...], deposit: <nodeId>|null }], byChunk: { <chunkId>: [ids] } }`.
  2. Sizes: timber 5–20, stone 2–5, fish 2–4 (shore cells only), forage 3–6. Each of the 107 nodes
     becomes a deposit spot (timber 20–40, stone 6–10, ore, fertile, fishing) at its position.
     Density and biome rules go in a `spots` block in the tool's config, for to OK.
  3. Coverage report printed by the tool: the share of buildable land with timber and with stone
     within 600 units, by biome. The tool never places on unbuildable cells or on roads/passes.
  4. `resource_spots.js`: `spotsInChunk(id)`, `spotsNear(x, z, r)`, `spotYield(spot, stateStr)`.
     Worked spots save as `state.frontier.spots[id] = '<one stage char per piece>'`; unworked spots
     save nothing. Each piece is `f` full, `h` harvested, `s` sapling (rubble for stone). It
     regrows each economy tick at a data rate. The last piece never drops below a trickle.
Check (pass/fail): two runs give byte-identical output; no spot sits on an `x` cell; fish spots are
within 2 cells of water; every node has exactly one deposit spot; `spotYield` is never 0;
`tools/seed_world.mjs --check` still passes (world.json untouched).
In game: read the coverage report and OK the numbers.
- Site floor (2026-11-21): every town site has at least one ordinary spot (not a rich deposit) of timber, of stone and of food (fish where there is shore, else forage) within 600 (workers.range). A missing one is added 380 to 560 out, on ground reached without crossing water, so poor sites stay poor but never lack a resource type (`spots.siteFloor` in resource_spots.json, pass 3b of tools/seed_resource_spots.mjs). Added: S12, S13, S21, S28, S36, S39, S45, S56 forage; S13, S22, S52, S59 timber; S39 stone.
- Moved nodes (2026-11-24): `idAnchors` in resource_spots.json keeps the old place of nodes moved after the first seed for every spacing check, so no other spot's id changes; ordinary spots crowding a moved node are dropped (F0636, F0739). `fishWater` sets the fish layout (boats out, bollards at the waterline, cast lane).
- Fishing (2026-11-24): workers harvesting a fish spot stand on the bank facing the water and fish with a bamboo pole instead of swinging a hammer. Every ~9 s they cast: the float arcs out, lands with a ring, bobs, gets a nibble now and then and is reeled in. Drawn only (render/fishing_fx.js); harvest times and yields are unchanged. Each worker's cast point is the spot's `cast` point (world_spots.json, out on open water), fanned out a little along the shore per worker. Fish spot rowboats float a few steps out on the water and the bollards stand at the waterline, either side of a clear cast lane, tied to the nearest boat by a slack mooring rope. Harvested and regrowing pieces keep their boat or bollard art. Test: `node game/tools/test_fishing.mjs` (grounds on walkable shore within 10 units of water, boats on water, bollards on land, cast point on water clear of boats, fish trips get a cast point and the worker shows idle with fishing set). No new controls.

Done note: "L3.4 resource spots data in (coverage report attached)."

#### L3.5. Workers (records and trip math)  [SMALL] — [x] done 2026-11-04
Needs: L3.1, L3.4
Files: new `game/src/sim/frontier/workers.js` (module), `commands.js`, `economy.js` (gathering
output comes from workers; `forage` stops once a town has a worker, OK), `governor.js`
(assign idle workers), `frontier.json` (`workers` block), new `game/tools/test_frontier_workers.mjs`.
Do:
  1. Action `train { town, count }` at the town hall: costs ryo and takes 1 person each (data); the
     worker is ready after `trainTicks`.
  2. Record `settlement.workers[] = { id, spot, dropoff, phase, carrying, entity: null }`. The
     drop-off is the nearest placed town hall, storehouse or node camp. Phase 0–1 is one round trip:
     walk out, harvest `harvestTicks`, walk back, unload `load` into stock (ledger reason `gather`).
  3. Each sim tick off screen, `phase += dt / roundTripSeconds`, where roundTrip =
     `2 * dist / speed + harvest`. Integer math on ticks keeps it deterministic.
  4. Action `assign { town, workers: [ids], spot }` (the player's RTS order). The governor assigns
     idle workers to the nearest spot of the kind the town is shortest on.
Check (pass/fail): a worker twice as far delivers half as many loads (within 1); stock gained
equals loads x `load` (conservation); save mid-trip and load, then the same tick delivers as a
straight run; `assign` to an unknown or far spot is refused and changes nothing.
Done note: "L3.5 workers in (records and trip math)."

Built (2026-11-04): sequential training reserves ryo/population; saved integer-tick trips carry stock to the nearest finished drop-off and ledger it as `gather`. Governor assigns idle workers; worker records clear placed-building footprints over time; forage and passive node-camp output stop once workers exist. Added startup spot-data wiring and additive worker-state migration; frontier.json version 5 (approved updating the existing version assertion). Workers remain records; no new UI controls until L3.8. `test_frontier_workers.mjs` and 12 affected frontier/founding tests pass; browser entry/game syntax checks pass. Next: L3.6, preserving trip/cargo timing and clearing behavior.

#### L3.6. Workers become units near players  [STRONG] — [x] Node checks passed 2026-11-04; visual check pending
Needs: L3.5, W3 areas
Files: `workers.js` (`wake` / `suspend`, the pattern copied from `sim/camps.js`), `sim/game.js`
(one hook line next to the `createWorldCamps` setup), `frontier.json` `workers.spawnRadius`
(placeholder 160 units, about 3 screens), `game/tools/test_frontier_workers.mjs`.
Do:
  1. When any player unit, bot army or raid is within `spawnRadius` of a town or spot, its workers
     become real units (non-fighting, a civilian sheet, `e.worker = <id>`). They start at the
     position and load their `phase` gives along the cached path, at most `spawnPerTick` per tick.
  2. They walk with `areas.nav`. On arrival they update `phase` and `carrying` from the unit, and
     unloading credits stock exactly as the math does.
  3. When nothing is near, the unit turns back into its record with its phase (`suspend`).
  4. A loaded worker can be hit. One that is knocked out is removed from the record (gone, like a
     settler). An unloaded record can never be hit.
Check (pass/fail): 200 economy ticks with the hero standing in the town and 200 with the hero away
give the same stock (within 1 load per worker); suspend then wake puts each worker within 1 unit of
its path position; no unit exists when nobody is within `spawnRadius`; a killed loaded worker
removes exactly one record.
Done note: "L3.6 workers walk when someone is near."

Built (2026-11-04): workers wake as non-fighting laborers near activity, walk cached fine paths, and suspend with trip, cargo and wounds preserved. A loaded casualty removes one record. `areas.js` also needed worker residency exclusion and path planning for sleeping trips; workers cannot keep chunks awake. The worker test covers proximity, navigation, near/away production parity, save/load, clearing, rerouting and casualties. Relevant frontier, areas, camps, combat, inventory, business, bot, worker and settings checks passed. `test_crew.mjs:97` failed identically before and after (teahouse vs street). Visual verification remains open; next L3.7.

#### L3.7. Drawing the town and the spots  [STRONG] — [x] Node checks passed; visual check pending
Needs: L3.3, L3.4, L3.0 mock OK
Files: `game/src/town_props.js`, `game/src/render/world_ground.js`, `game/src/minimap.js`,
`game/src/world_map.js` (Spots layer toggle), `game/data/art.json` (stand-in pieces and stages),
`frontier.json` `townArt` (stages per zone kind).
Do: draw the cleared patch, roads, walls, gates and crop fields from `settlement.grid`; zone
buildings by stage from existing cutouts; abandoned cells drawn run-down (a darker tint and no
lights); spot pieces by stage using existing tree/rock props as stand-ins; a small twinkle on hover
(no glow). The minimap shows spots within its view only when zoomed in; the World map gets a Spots
layer; discovery and fog apply. Render reads the snapshot only.
Check (pass/fail): `.mjs` syntax copies pass; a pure helper `townCellsToProps(grid)` is tested.
In game: the town, its fields and its spots read clearly; harvested trees show stumps.
Done note: "L3.7 town and spots drawn."
Built notes (2026-11-05): town roads use 16 neighbour-mask road tiles (`game/art/ground/road/`, made by `game/tools/build_road_tiles.py`); crop fields use a seamless fields texture; `townGrid.cliffMargin` (1 cell) keeps town cells off cliff edges.

Built (2026-11-04): grid-derived town, construction and zone-stage art; resource pieces by harvest stage, hover twinkle and card, discovered/zoomed minimap spots and World Spots layer. Snapshot sends the own town grid and discovered changed spot states. Existing art only; no navigation or harvesting changes. `test_town_drawing.mjs` and relevant worker, frontier, map and sim checks pass; syntax/diff checks pass. Pre-existing failures: `test_crew.mjs:97` (teahouse vs street) and `test_town_world.mjs:20` (`zone:h` art assertion), both reproduced before and after. Visual review remains pending with L3.6; next L3.8. The card's file list omitted main/view/game-map wiring and the snapshot seam.

#### L3.8. Build bar, tooltips and worker orders  [STRONG] — [x] Node checks passed; visual check pending
Needs: L3.2, L3.3, L3.5, L3.0 mock OK
Files: new `game/src/frontier_build_ui.js`, `game/src/frontier_panel.js` (bar host),
`game/src/input.js` (pointer handlers only), `game/index.html` (Controls rows), `game/src/frontier_tips.js`.
Do: the build bar per the mock. Drag a rectangle to get a ghost from `place`/`zone` dry runs,
green or red with the reason under the cursor. Right click or Esc cancels. The zone tint and health
overlay show only while the bar is open. Clicking a town building or zone cell shows a tooltip
(what it is, zone, its state, zone state). Clicking a spot shows its kind, amount left, state and
workers. Workers can be selected like crew; right-clicking a spot sends `assign`.
Controls rows (Frontier towns section):
- "Build bar (town panel)": Road, Wall, Gate, zone brushes, Eraser and buildings; drag a rectangle,
  green = allowed, red shows why; right click or Esc cancels.
- "Click a town building": what it is, its zone, its state and the zone's health.
- "Select workers, right-click a resource spot": send them to harvest there; they shuttle by themselves.
Check (pass/fail): syntax copies pass; dry runs are covered in `test_frontier_place.mjs`.
Done note: "L3.8 build bar in (controls.md lines needed)."

Built (2026-11-04): build-bar tools, simulation-backed placement previews, zone/health overlay, inspectors, worker training and selection/assignment. Controls are in the in-game panel and controls.md. `test_frontier_build_ui.mjs` and relevant frontier, worker, input and shared sim checks pass; syntax/diff checks pass. The old `test_crew.mjs:97` failure is resolved by correcting its arrival fixture, with existing assertions retained. `test_town_world.mjs:20` remains a pre-existing `zone:h` art assertion failure. L3.9 visual playtest is pending. Pointer wiring required main.js and a small crew_input cancellation seam beyond the card's file list.

#### L3.9. Playtest  [TIM]
Found a town, paint housing and farm zones, lay roads, ring it with a stockade and a gate, try to
wall yourself in (it should refuse), train workers and send some to a timber spot, walk away and
come back, and watch zones grow, then starve and recover.

**In-progress checkpoint (2026-11-04):** accepted house/plot spacing, clearing look, inspector dismissal, build review/confirmation, fence placement except corners, night readability and town selection. Changes include worker groups/move/hold and stalled-route recovery, full Eraser refunds, food-warning fixes, completed-structure collision, training quantities and batch hiring. Some latest interactions still need targeted and manual QA. This is not Loop 3 acceptance.

**Additional manual playtest (2026-11-04):** Rounded plots; worker training menu, countdown/progress and confirmation; clear worker spawns around the town center; nearby discovered spots in the worker menu; worker selection and movement; harvesting and returning; growth of all three painted zone types; Eraser confirmation/refunds; clustered resource effects and cutdown graphics worked. Abandoned/low-health states appeared, but their reasons were unclear. Workers disappear beyond town/grid and get stuck on buildings: travel, visibility and pathing are not accepted. Safe founding and the full loop remain open. No new Node tests were run for this playtest.

**Dedicated fix phase before the next gameplay loop:**
1. Safety and performance: implement the founding ghost and completed-building unit clearance below; measure capital/frontier lag after teleport with many workers, including loaded workers, pathfinding and city activity, before choosing a fix.
2. Worker travel: fix building stalls and disappearance beyond the grid, keeping nearby workers visible through complete routes and suspending remote workers appropriately; separate move destinations about 1m or reuse crew spacing; prevent building footprints over small resource clusters/deposits.
3. Economy and explanations: reproduce roughly 30 timber gatherers versus six work tiles; audit yields, travel and inputs before adjusting bugs or balance. Add stock hover breakdown and Stock > Usage with active consumers, rates, state and purpose, plus click focus/double-click navigation as appropriate. Explain plot growth, health and abandonment blockers, dropoffs and stockade.
4. Selection and navigation: double-click worker/group menu entries to focus the camera; add worker main target pane, frontier minimap click navigation, and minimap workers and small discovered spots with tooltips, including workers outside the grid.
5. Harvesting and cargo: show harvest animation, collection increments/icons, progress and gathered amount; show carried resource/type/amount in the world and worker UI. Add Return resources, confirmed Drop resources with explicit loss and direct reassignment, and a red delivery notice with actual resource and amount.
6. Visual joins: fix fence corner half-span overshoots and add diagonal/45-degree joins (can provide a screenshot); round road corners and improve dirt/gravel textures. Ford mosaic and bridge art remain separate.
7. Regression and manual acceptance: founding egress, complete worker trips/groups/cargo and conservation, usage and growth reasons, gates/completed collision, walking away and back, save/load, many workers and capital/frontier transition. Add new controls to the in-game Controls panel; preserve saves and use small, Node-tested checkpoints.

**Current economy behavior:** Completed town halls, storehouses, lumber camps and quarries are all eligible dropoffs; workers use the nearest without resource-type restrictions and delivery credits town stock immediately, with no second haul. Gather-building passive jobs/output are excluded once a town has worker records. Storehouses have no storage cap; stockade defense rules remain pending F6 (war). Any specialization is future design, not current behavior.

**Fix implementation, pending playtest (2026-11-04; uncommitted):** Found now starts a mouse-following green/red hall ghost with shared validation for terrain, footprint, resources, units, range and escape approaches; right-click/Esc cancels. Legacy founding chooses an offset; construction waits for unit and escape clearance, and a one-time in-memory load repair moves embedded units to free ground while preserving worker cargo/routes. Workers wake around mid-route observers; distant owned workers have presentation-only camera-local views. Bounded non-resident planning grids, geometry-versioned route reuse and lighter snapshots address repeated work without disabling capital systems. Building and zone footprints reserve resource pieces, including regrowth; existing town contents remain intact. New worker move targets use crew spacing.

Stock hover and Usage now show supply, consumption, full demand, pending construction and consumer focus; zone and building inspectors explain blockers and current dropoff/storage/stockade behavior. A regression measures six work plots at 0.75 timber/s; new trips carry 10 units instead of the previous one-unit placeholder, leaving existing trips/cargo intact. Worker/group focus, target and inspector views, frontier minimap navigation/markers, harvesting and cargo feedback, Return, confirmed Drop and delivery notifications are implemented. Fence corners/diagonal joins and rounded gravel roads use existing art. New controls are in the in-game panel; frontier data version 6 migrates additively. This is implementation status, not visual acceptance or safe-founding acceptance; ford mosaic and bridge art remain separate.

**Fix validation reported by implementation chat:** `test_building_safety`, `test_frontier_fix_phase`, extended workers/build UI/panel tests, founding, frontier placement/construction/zones/economy/governor/snapshot/commands/data/world/guards/followup, town drawing/ground, areas, crew, Shinobi HQ, sim worker and target controls passed. Syntax checks passed for 39 changed/new JS/MJS files and diff check passed. `test_realtime_loop.mjs:34` expects a clock loop already absent at baseline `7fac466`; not changed. Previously documented dismissal/town_world failures were not rerun. No full suite, browser automation or visual acceptance claimed.

**Performance: lag bug FIXED (2026-11-05, OK).** Severe stutter and freezes in the city and near workers came from the sim falling behind, not drawing. Root causes and fixes: (a) a stuck worker's reroute cleared the shared path cache on every retry: `workers.js` now replans at most once a second, never clears the global cache, snaps a stuck worker loose and shows a 'Stuck' status; (b) patrol map builds: `deployment.js` uses a patrol mask table with a bbox pre-check, and `warmNavs` prebuilds the patrol navs at match load (called from `game.js`); (c) catch-up bursts: `fixed_step_clock` `maxBacklog` and `sim_worker_runtime` `maxSteps` 2. Also fixed: `world_ground.js` harvest-art refresh batched (max 2 per second, cached prop keys); `sector_recovery.js` checks threats before `vision.canSee`; `main.js` `status()` null-safe; the P readout has a Sim line (`fps.js`, `main.js`); the Workers pane has an Idle tab plus a Controls row. **Step 1 done (2026-11-05):** while no player hero is in the city, crew/police/geisha target searches, sector cleanup and recovery threat scans run at 2 Hz (`settings.json` `cityDecisions.awayHz`, 0 = off); movement and swings stay at 20 Hz; guard test `test_city_decisions.mjs`. Step 2 (spatial grid) still parked. Profile tool: `node --cpu-prof to_delete/_chk/probe_save.mjs <save> <ticks>`.

**Further playtest and delivery-log follow-up (2026-11-04; uncommitted):** likes the overhead collection/cargo icons and resource/amount labels, confirms the minimap fixes work well and reports timber and stone balance well. Goods accumulate excessively; numbers/balance tuning is explicitly deferred, so production rates stay as they are for this pass. Routine worker-delivery town/news popups were replaced by a bounded per-town saved worker log (last 64 by default, configurable via `workers.logEntries`) recording tick, worker ID, resource, amount and drop-off. The Workers pane has Workers and newest-first Log tabs with match time and paging; older saves without history are supported. Cargo icons and minimap code are unchanged; Controls includes Workers → Log. Targeted `test_frontier_workers`, `test_frontier_build_ui`, `test_frontier_snapshot` and `test_frontier_panel` passed, including history bounds/save-load/conservation, absence of delivery alerts and log tab/paging checks. Full Loop 3 acceptance remains open.

**Usage playtest:** confirms the Stock → Usage pane and clicking through to focus a plot work well. This does not accept the full phase, goods balance, performance, or the remaining founding, worker and corner checks. No new implementation or tests were reported with this feedback.

**Worker performance follow-up (2026-11-04; uncommitted):** reports worker selection and movement work well, but substantial lag occurs near workers both harvesting and walking to sites. A targeted draw-order change uses existing screen-space buckets for overlapping static scenery pairs after streaming/harvest/regrowth changes, preserving reference ordering and cycle behavior. Gameplay, production, saves, selection, minimap and cargo presentation were not changed by this fix. `test_draw_sort` passed reference-order and operation-count regressions; `test_town_drawing`, `test_frontier_fix_phase`, `test_frontier_workers`, module syntax and diff checks passed.

**Resource map clarification:** Mapped quarries and ore veins link to their corresponding rich harvest clusters, distinct from scattered small spots. Ore-linked clusters currently yield stone as a placeholder (all eight ore nodes link to stone spots); no ore system or balance tuning was added.

**Further worker playtest (2026-11-04):** confirms worker movement, Drop/Return controls, harvest-duration bars and resource-node placement rejection work. A manually selected/moved loaded returning worker appeared to lose its harvest and stand until reassigned; keep interruption behavior open. New `test_frontier_workers` regressions pass for successive Move orders during normal return, explicit Return and stopped-carrier states: cargo survives until one ledger/log deposit, the latest destination executes and the worker holds. No gameplay fix was made because the reported loss was not reproduced. Manual Move holds at its destination rather than resuming the prior harvest; check Workers → Log to distinguish a deposit from apparent loss.

**Manual playtest next:** reload the existing save without reset; found/exit beside terrain and units and finish a building over an occupied location; observe complete nearby worker trips, mid-route wake/remote inspection, harvesting, cargo and delivery, and formation moves near obstacles. Test Return/Drop confirm/cancel and reassignment, stock supply on new trips, Usage focus and growth reasons, all fence corners/gates/road textures, walk-away/return and save/load, and capital-to-frontier FPS with many workers. Keep Loop 3 and the fix phase open until accepts them.

**Remaining checks:** fresh founding/egress after the fix; worker groups, movement, stone/timber, cargo and stumps; batch training/hiring totals, cancel and progress; Eraser refunds and hall protection; finished versus unfinished collision and gates; food warning recovery; rounded/translucent visuals; walk away/return, save/load and zone growth/starvation/recovery. `test_frontier_followup`, `test_eraser_refunds`, `test_frontier_build_ui`, `test_frontier_workers`, `test_crew`, `test_founding` and `test_shinobi_hq_raid` passed at this checkpoint. Earlier related checks preceded some latest edits. `test_dismissal.mjs:61` fails on an Instant Taunt text expectation; its baseline has not been investigated. No full-suite or visual-acceptance claim.

**Loop end:** tests pass; Docs keeper commits "Loop 3: gather and build" and ticks the F5 steps it
closed (F5.1 grid, F5.2 placement, F5.3 zones, F5.4 controls, the F5.x zones card).

## Economy balance pass (B0-B7)

Agreed on 2026-11-05 (thread "Plan harvest system balancing"); approved it for the plan. Nothing is built yet. All numbers are placeholders in `game/data/frontier.json` with `"_note": "placeholder, to tune"`.

**Problem.** Towns pile up huge stocks (the playtest town had 10,658 food, 14,588 stone and 7,290 goods at 27 pop) and can expand forever. The only steady sink is food eaten by townspeople, and trained workers eat nothing (food is eaten only by `s.pop`).

**Design (2026-11-05)**
1. **Storage caps, set fairly high.** Each resource has a cap set by the hall tier; storehouses raise it. A full resource idles its workers and alerts the governor; with initiative On the governor moves them, with Ask first it only alerts. Ryo has no cap (to confirm).
2. **Upkeep.** Grown zones and placed buildings use a little timber and stone; workers and troops eat food and draw ryo wages. Upkeep grows with town size; a small town pays nothing.
3. **Goods needs by housing level.** Level 1 housing needs only food; level 2+ needs a trickle of goods. Without goods housing stops leveling (no decline, a small mood dip). A small work zone is allowed at tier 1 and the founding stock brings a few goods. No firewood.
4. **Town hall tiers** limit the build ring, the number of placed buildings and the cells per zone type (the build bar shows e.g. "Farm 16 / 24 cells"; painting past it gives a red ghost "Town hall tier limit"). Upgrading costs a big chunk of stock and a minimum population. The governor suggests upgrades; the player decides.
5. **One build ring per tier: 150, 300, 600 units** (a City tier later). Every zone, town building, wall and gate sits inside it; only roads and work camps go outside. Replaces the separate core (`coreRadius` + `corePerTier` in `town_grid.js`).
6. **Fewer, bigger towns.** Founding `minSpacing` goes from 1,000 to 1,600 so 600-unit rings never overlap. All 60 sites stay; bots skip sites too close to a town, so whoever founds first claims the area.
7. **Workers eat, need a bed and are capped per tier** (2026-11-05). Workers eat like townspeople, count against housing (pop + workers ≤ housing), and the hall caps how many can be trained per tier (shown on the Train button as "Workers 12 / 12").

Not chosen yet: food spoilage, big stockpiles drawing raids, export carts (left for the raid and cart work).

**Starting numbers (placeholders)**

| | Tier 1 Camp | Tier 2 Village | Tier 3 Town |
|---|---|---|---|
| Build ring (units) | 150 | 300 | 600 |
| Housing / farm / work cells | 24 / 16 / 6 | 60 / 40 / 12 | 120 / 80 / 30 |
| Storage cap per resource | 1,000 | 3,000 | 8,000 |
| Storehouses (+500 cap each) | 1 | 2 | 4 |
| Work camps (lumber, quarry, fishing, farmstead) | 3 | 4 | 8 |
| Worker cap | 12 | 35 | 60 |
| Unlocks | hall, houses, farms, small work zone, storehouse, camps | market, stockade | barracks, walls (F6) |
| Upgrade to this tier | at founding | pop 20; timber 300, stone 150, goods 40 | pop 60; timber 1,200, stone 800, goods 250 |

Camp tier allows 3 work camps (2026-11-21; was 2), one each for timber, stone and food; Village 4 and Town 8 unchanged.

Work camp caps by tier are now Camp 3 / Village 6 / Town 8 (2026-11-25). The build menu shows "Camps used/max" on the Camps row, with a bare count on each camp button (replaces the 2026-11-22 display).
Camp tier has 6 work cells (2026-11-22; was 4).
Town tier worker cap 60 (2026-11-22; was 90).

Farmsteads count against the farm cell limit. Upkeep per economy tick (1 s), only for cells above a free 12 per town: housing 0.003 timber per level; farm 0.002 timber; work 0.003 timber + 0.002 stone; storehouse 0.01 timber; stockade 0.02 stone; wall or gate cell 0.002 stone; workers 0.01 food each plus 0.002 ryo. Unpaid upkeep lowers zone health (existing health and abandon rules); placed buildings stop until paid. Goods: 0.002 per housing cell at level 2, 0.004 at level 3; short on goods = no level-ups and mood factor 90; founding `startStock` gains 10 goods. Ballpark: a capped tier 2 town (~140 cells) needs about 20 timber and 12 goods per minute.

**Phases** (each is a checkpoint: the game runs and Node tests pass)
- **B0. Baseline soak test.** New `game/tools/test_economy_soak.mjs`: a founded town with the governor On for about 3 in-game hours of economy ticks, logging stock, pop, workers and cells. Today it shows unbounded growth; later phases flip that.
- **B1. Workers eat and need a bed.** Food eaten = `rates.food * (pop + workers)` in `economy.js`; growth and training check that `pop + workers` fits in housing; the food and housing reports count workers. Old saves with too many workers keep them, but growth waits until there's room. Test: workers and no farms runs short on food; training is refused when housing is full.
- **B2. Storage caps.** `world.change` clamps every resource except ryo (excess logged as `'overflow'`); in `workers.js` a worker whose resource is full holds at the drop-off as "Store full" (counts as idle); the governor reassigns with initiative On; `alerts.js` adds a `full` alert; the town panel shows value / cap. The lag work's `workers.js` changes are already committed (2026-11-05), so `workers.js` is clean for B2. Test: `test_frontier_storage.mjs`.
- **B3. Town hall tiers and the ring.** `tiers` data in `frontier.json`; `inCore` becomes `inRing` for zones, placed town buildings, walls and gates (roads and work camps exempt); per-kind cell caps and placed counts; a per-tier worker cap (training refused at the cap); an `upgradeHall` command (cost, pop, build time) for players and bots alike; the governor suggests upgrades; the build bar shows cell counts and the ring. Old saves start at tier 1 and keep cells beyond the limits, but can't add more. Test: `test_frontier_tiers.mjs`.
- **B4. Founding spacing.** `founding.minSpacing` 1600; bot founding skips sites within 1,600 of a town. Test: extend the founding tests.
- **B5. Upkeep and goods needs.** An `upkeep` step in `economy.js` charges cells, buildings and wages after the free allowance; unpaid lowers health; housing level-up checks goods. Tests: `test_frontier_upkeep.mjs`, `test_frontier_needs.mjs`.
- **B6. Tune with the soak test** for a governor-on town and a bot town. Pass: no resource sits at its cap for more than about 20% of the run (unless the player chose it); a new town gets its first house and farm with no shortage in the first 10 minutes; tier 2 in about 30 to 45 minutes. Then playtests.
- **B7. Make housing and growth readable** (2026-11-05: all five). Mostly UI; mock image first for the in-world parts.
  1. Town panel growth line: "Next person in 42 s", or the blocker ("Housing full", "Food not rising", "Needs goods to level up") from the sim's `growthBlock`.
  2. People split: "27 townsfolk + 52 workers / 222 beds".
  3. House hover tooltip ("House, 4 / 4 people, next level needs goods") plus a housing overlay with the build bar open, tinted by state: space free, full, or ready to level.
  4. Visible arrivals: a new townsperson walks from the nearest road edge to their house with a small "+1", and a house that levels up shows a brief scaffold or dust puff (render only; the sim emits the event).
  5. Growth alerts on milestones ("Town grew to 50", "Housing full") through `alerts.js`, rate-limited: at most one growth alert per town every 300 economy ticks (placeholder), milestones only every 25 people.
  Test: a report test for the growth line and blocker text, and an alert test checking the cooldown holds.

**Built (2026-11-05):** B0-B7 are built (commit 447e39d) and playtested them. **Pass 2** (commit f248028, OK) changed the numbers above: workers carry 2.5 per trip and workshops make a quarter as many goods; goods costs for training a worker (5) and for storehouses and camps (20); hall upgrades cost 90% of the tier's base storage cap (Village 900, Town 2,700 each of timber, stone and goods; people needed unchanged); placed building costs doubled, and placed buildings go through build phases; new towns start with 2 workers; idle townsfolk pay half tax; a **Market** (Village tier) sells goods above a keep level (default 400) for about 1 ryo each; house levels need 3× goods; roads only count if they link back to the town hall; the hall shows a scaffold and build phases while upgrading, with 20 s of fireworks on tier-up; newcomers walk out of the hall with a "+1 Homed" effect. Earlier playtest pass (commit bf4d7f7): Usage page with per-minute flows and a Housing tab, Village upgrade without goods (since replaced by the 90% rule), resource glow, fish spots on the shore, stuck-worker rescue. Watch: Village needs 900 goods and a Camp makes about 15 a minute, so roughly an hour with house upkeep.

**Avoid:** the lag work owns `game.js` city decisions and the crew and police files; this pass doesn't touch them (the lag work is committed, so B2 can edit `workers.js`). New controls (upgrade button, ring display) go in the Controls panel in the same change.

## Progress checklist

Tick a box (`[x]`) only when the step's check passes. A phase box is ticked after its commit and
the "g2g". This list is the single source of where the build is; after any compaction or new
session, read it before doing anything else.

**Campaign loop checkpoints (2026-11-05):** finish the campaign loop in 4 checkpoints, one fresh Sonnet thread each (Opus only for C2): (1) founding: Land Office permit, Choose-site menu, E6 bot expeditions, E6b remove the test starter towns; (2) C4 Influence (Campaign only; Classic unchanged); (3) C2 lieutenant + C3 standing orders; (4) C6 + E7 playtest. C5 still waits for F3. Economy balancing continues alongside playtests.

**Hero horse (after the campaign loop checkpoints):** buy a horse for the hero at a stable in the city; the hero rides it on the island and on roads (about 3x walking speed, faster on roads). Price: to be set. Fast travel between your own towns follows F3 roads and shipments. Crew horses come with the war camp stables (F6 war). Sprites: `mare`, `mare_saddled`, `calico` (see `cast_tracker.md`).

**Stockade garrison (built 2026-11-06):** Stockade: 4 cells (size 2), 200 timber, 150 economy ticks to build; Village 1, Town 2. Drawn with the fort cutout. Garrison (`frontier.json` `buildings.stockade.garrison`): capacity 40, range 14, heal 3x. The clan's hero, crew and workers can enter; inside they are not drawn, stand at the building and heal 3x faster, even right after a hit. Workers inside count as idle with status "Garrisoned in stockade"; crew show the same. A destroyed or removed stockade releases everyone. Code: `sim/frontier/garrison.js` (command `{ type: 'frontier', action: 'garrison', mode: 'enter'|'leave', town, units }`, flag `e.garrison`), regeneration in `sim/stats.js`, hostility in `sim/game.js`, hiding in `render/view.js`. Test: `game/tools/test_frontier_garrison.mjs`. Not yet checked in a browser.

**Stockade health (2026-11-06):** `frontier.json` `buildings.stockade.garrison.hpByTier` 32,000 at Village, 48,000 at Town (8d-9; was 40,000 and 60,000 until 2026-11-18). Any hit on a unit inside (area attacks such as dynamite or a cleave included) goes to the stockade instead. At 0 it is ruined, everyone inside piles out round it, and the governor rebuilds it on the same spot. The town panel's Stockade row shows its health. Code: `garrison.shelter()` in `sim/frontier/garrison.js`, called from `sim/combat.js`. Enemies attacking the building itself waits for F6 (war).

**Frontier building art (2026-11-06):** `tools/add_frontier_building_art.py` cuts `assets/environment/frontier_buildings1.png` into `game/art/buildings/`: fort 520 px, granary 400, sawmill 440, smithy 400, infirmary 440, pier_fish_house 440 (listed in `game/art/cutouts.json` and `game/data/art.json`). `frontier.json` `townArt`: stockade → fort, storehouse → granary, lumber_camp → sawmill, workshop, `zone:k` and the work stage → smithy. Infirmary and pier have no building type yet. Not yet checked in the game.

**Capital spacing and worker Jobs (2026-11-06):** `frontier.json` `founding.capitalSpacing` = 600 is the least distance from a new town to `world.capital`; `minSpacing` 1600 still applies between towns and the capital no longer counts toward it (`founding.js` whyNot, `land_office.js` siteBlocked, the site menu Walk out text; test `test_founding.mjs`). The Workers pane has a Jobs row: one button per harvest kind in use with its count; click selects every worker on it, Ctrl or Shift + click adds; moving, holding, clearing or garrisoned workers are not counted (`worker_panel.js` `workerJob`/`JOB_ORDER`, `build-worker-job` in `frontier_build_ui.js`; test `test_frontier_build_ui.mjs`).

Build order (2026-11-01: map first, campaign starts with founding):
F0 → F1 → W1 → W2 → F2 → F4 → W3 → W4 → C → E → F3 → F5 → F6 (war) → W5 → S. (C5 waits for F3.) Phases appear in this order below.

- [ ] **F0** Ready: [x] F0.1 snapshot · [x] F0.2 numbers · [ ] F0.3 current playtests · [x] F0.4 season decision · [ ] F0.5 test state (partial: `pre_frontier_yakuza`, `dev_frontier` and `campaign_test_yakuza` saves done via `game/tools/make_dev_save.mjs`; `test_params.js` stays until sees the presets)
- [ ] **F1** Save/load: [x] 1.1 · [x] 1.2 · [x] 1.3 batches (list: done) · [x] 1.4 · [x] 1.5 · [x] 1.6 · [x] 1.6b · [ ] 1.7 playtest (, deferred to the end)
- [x] **W1** World data: [x] W1.1 choices · [x] W1.2 · [x] W1.3 generate · [x] W1.4 steer · [-] W1.5 tool (skipped, not needed). Open: `world_names.json` review (names are drafts)
- [x] **W2** World map: [x] W2.1 mock · [x] W2.2 · [x] W2.3 · [x] W2.4 · [x] W2.5 playtest (passed, 2026-11-02; waypoint skipped, agreed; replaced 2026-11-20 by minimap guide arrows, see W2)
- [x] **F2** Economy: [x] 2.1 · [x] 2.2 · [x] 2.2b · [x] 2.3 · [x] 2.4 · [x] 2.4b · [x] 2.5 · [x] 2.5b · [x] 2.6 · [x] 2.7 · [x] 2.8 · [x] 2.9 · [x] 2.10
- [x] **F4** Town panel: [x] 4.1 mock · [x] 4.2 · [x] 4.3 · [x] 4.4 · [x] 4.4b · [x] 4.4c · [x] 4.4d · [x] 4.5 playtest (passed, 2026-11-02)
- [ ] **W3** Walkable world: [x] W3.1 · [x] W3.2 · [x] W3.3 · [x] W3.4 · [ ] W3.4b art (prompts drafted; broader art pass pending) · [x] W3.5 · [x] W3.6 · [x] W3.7 playtest (passed, 2026-11-02) · [x] W3.8 original source generation (25/25 verified) · [x] W3.9 baseline implementation/import (checks passed) · [ ] W3.9 visual and biome-art integration follow-ups (see frontier campaign plan) · [x] W3.10 paint the island and fit the walkthrough art (playtested 2026-11-03) · Follow-ups (W3.11): [x] P1 quick fixes (playtested 2026-11-03) · [x] P2 maps (playtest passed 2026-11-02) · [x] P3 edges and water (accepted 2026-11-03) · [x] P4 coast cliffs and dry range (built 2026-11-03; playtest passed 2026-11-03) · [x] P5 current biome art/import and clustering (accepted; later art backlog retained) · [ ] later: chunk and ground-paint speed-up
- [ ] **W4** Wilderness: [ ] W4.1 rules · [x] W4.2 · [x] W4.3 · [x] W4.4 · [ ] W4.5 playtest
- [ ] **C** City in campaign: [x] C1 rules (decided 2026-11-05) · [x] C2 · [x] C3 · [x] C4 · [ ] C5 (after F3) · [ ] C6 playtest
- [ ] **E** Founding: [x] E1 rules (updated 2026-11-05) · [x] E2 · [x] E3 · [x] E4 · [x] E5 (sim and drawing done; stand-in art stays) · [x] E6 · [x] E6b · [ ] E7 playtest
- [x] **B** Economy balance: [x] B0 soak test · [x] B1 workers eat and need a bed · [x] B2 storage caps · [x] B3 hall tiers and ring · [x] B4 founding spacing · [x] B5 upkeep and goods needs · [x] B6 tune · [x] B7 growth readable
- [ ] **F3** Roads: [ ] 3.1 · [ ] 3.2 · [ ] 3.3 · [ ] 3.4 · [ ] 3.5 carts · [ ] 3.6 raids · [ ] 3.7 plan road
- [ ] **F5** Town building: [ ] 5.1 · [ ] 5.2 · [ ] 5.3 · [ ] 5.4 · [ ] 5.5 art · [ ] 5.7 work camps · [ ] 5.6 playtest
- [ ] **F6** War (planned, not built): [x] 1 declare · [x] 2 banner and camp · [ ] 3 camp economy · [ ] 4 camp buildings · [ ] 5 roster · [ ] 6 structures · [ ] 7 specials and stealth · [ ] 5b collisions · [ ] 8a win/loss · [ ] 8b defender · [ ] 8c surrender · [ ] 8d bot general
- [ ] **W5** Exploration: [ ] W5.1 list · [ ] W5.2 · [ ] W5.3 · [ ] W5.4 · [ ] W5.5 playtest

Last completed: Map first atlas, crossing/pass markers, close/travel layout fixes and named-region labels (2026-11-03). loves the map. Next: approved Loop 1 in phased checkpoints; latest close/travel/labels refresh check, basic crossing fitting, then W4. Recheck clustering performance under mobs/camps load; unfinished MR4 traversal checks and F1.7 remain deferred.

## Next coordinator handoff (2026-11-03)

- **Loop 1 built (2026-11-04):** crossings checked (17, none moved; fords = painted gravel plus thinner water, bridges = plain plank decal, nothing new for walking; data in `world_crossings.json`, kept apart from `world_paint.json` because the atlas test hashes that file); W4 camps (`sim/camps.js`), node/site markers and ruin/cache landmarks (`world_features.js`), scouting report, minimap illustration/markers/tooltips, travel to marked places. **Not built yet:** ruin and cache rewards; node markers have no gathering until Loop 3. No new Controls entries (the "Show everything (test)" layer button is dev-only). Tests: `game/tools/test_camps_world.mjs`, `test_crossings.mjs`.
- **Deck-only bridges / impassable rivers: done (2026-11-20).** River water is walkable only on a ford's gravel bar (`rules.fordAlong`, default 80 u along the flow) and on a bridge deck (`rules.bridgeHalfWidth`, default 15.5, half of `world_crossings.json` bridge.width 31; was 10.5 / 21 before 2026-12-03; the walk band reaches the furthest river edge across the whole deck width). `rules.fordRadius` now only drives validator chokes and shoreline corner drawing.
  - Ford walk area (2026-12-01): the painted gravel bar's oval plus a narrow neck from bank to bank (sim/world_data.js), not a rectangle across the river. Rule defaults fordBarAlong 105 (keep in sync with world_crossings.json fordBed.along), fordBarEdge 0.78 (where the bar is about half shown), fordNeck 20. `rules.fordAlong` is no longer used for walking.
  - River blockers are never prop-scaled (2026-12-03; chunk_gen scalePaintedProps skips kind 'river', which had opened gaps to walk through). tools/test_river_blocked.mjs checks it with the real chunk settings.
  - Shallow-water light (2026-12-01, render/shading.js ISLAND_FRAG): the old sine lattice repeated as kelp-like streaks; it is now soft drifting light from three noise layers, with no repeats.
- **Claude continuation:** approved the basic campaign loop above, in phased checkpoints, then requested a usage-saving handoff. No campaign-loop implementation has started; the last action was plan/source reading. Begin Loop 1, not another planning/permission round. First small checkpoint: basic bridge/ford world fitting at the existing anchors, using existing assets; then W4 camp persistence/spawning, node/site props and scouting. Keep city-away safeguards from C as a prerequisite before sustained expedition playtests. Commit tested increments and stop at a playable checkpoint for the review.
- **Current code:** `c82e166` installed the illustrated atlas; `d2ec151` made all 9 bridges, 8 fords and 20 passes visible in the atlas; `b1450ba` fixed hidden-state CSS priority and moved travel/details above the map with no scrollbars, plus a Zone names toggle using the blueprint regions (Saltwind Moor, Rust Mesa, etc., confirmed). `4a5b64f` added the loop proposal; this handoff records its approval. Worktree was clean before this handoff-only edit. No server/process was started.
- **Atlas acceptance/checks:** repeatedly calls the map awesome/phenomenal; preserve the look. Latest close/travel/zone-label changes still need explicit refresh/manual verification; don't claim full interaction/traversal/alignment coverage. Focused `test_world_atlas.mjs`, `test_world_map.mjs`, `test_command_ui.mjs` and game-map syntax checks passed. Atlas code is in `game/src/world_atlas.js`, `world_atlas.css`, `world_map.js` and `game_map.js`; runtime painting/config are `game/art/maps/world_atlas_v2.png` and `game/data/world_atlas.json`. Existing crossing atlas symbols do not mean new in-world bridge/ford art is fitted.
- **Source contract:** MR0–MR3 applied; mountain/lake shapes and v2 illustration look accepted. Detailed MR4 traversal and MR5 overlay alignment remain unconfirmed. Structure stays blueprint-first; preserve all authored anchors. Reference gate: `node tools/prepare_atlas_reference.mjs --check --version v2`; runtime art/source gate: `node game/tools/test_world_atlas.mjs`. Refresh references after structural changes, review the painting before changing its registration hashes. Never move features to fit art or hand-edit generated world.json.
- **Earlier acceptance/open issues:** coastal playtest, P3 water, P4 coast/dry range and current biome art/clustering accepted. Performance seems good without representative mobs/camps load; measure again after population. Retain river-corner snag at 4200,4275, 34 harbor/17 mountain corners unrounded, Settings cross-save check and deferred F1.7. Source-pool redesign remains separate.
- **Operating rules:** read START_HERE.md, docs/usage.md, step_runner_guide.md and this plan. Sim owns rules; UI only reads/sends commands; tuning in data; save plain state. Node tests only, no browser automation/screenshots. Do not weaken old assertions. Reuse the canonical test setup and running server; never reset/delete the one capital save. Preserve source art; unwanted files move to to_delete/. Docs keeper owns docs/local commits, no push. Keep usage bounded to the current checkpoint.

## Working in one long window (auto-compacting)

usually keeps one window that compacts itself instead of starting fresh sessions. That works if
the doc, not the chat, carries the state:

1. **Before every step, re-read** this whole doc (Progress checklist, Shared design and every phase) and the
   one step card. Do not trust a summary of earlier chat for file names or numbers.
2. **One step at a time.** Finish the card's check, then tick its box and update "Last step done /
   Next step" above, before starting the next card.
3. **End of each phase:** run the phase tests and regression set, ask the Docs keeper to commit,
   tick the phase box, and stop for the playtest.
4. If a compaction happens mid-step, re-read the card and run its check first: it shows what is
   already done.

Ticking boxes is a doc change, so it goes through the Docs keeper like any other (a one-line note
is enough). If prefers, he can let the building thread tick boxes in this one file directly.

## How to use this doc

- **One phase at a time.** A fresh session per phase is best; in one long window, follow the
  section above. Never try the whole plan in one go: early detail gets lost and usage runs out.
- A phase session reads: `START_HERE.md`, `docs/usage.md`, `docs/step_runner_guide.md`, this
  WHOLE doc (the rule, 2026-11-02). Extra reads are listed per phase.
- Inside a phase, SMALL steps can go to a cheaper model one card at a time; STRONG steps stay on
  the default model. A TIM step stops the phase until answers.
- Every phase ends the same way: all phase tests pass, the regression set shows no new failures,
  the Docs keeper commits (only the Docs keeper commits; pushes), and plays the short
  playtest listed. The next phase starts only after says "g2g".

| Phase | What it gives you | Steps | SMALL / STRONG / TIM |
|---|---|---|---|
| F0 | Ready to start: snapshot, numbers, season decision | 4 | 0 / 0 / 4 |
| F1 | Save files: dawn autosave (exact), manual save (any time), Steam-ready | 8 | 4 / 3 / 1 |
| W1 | The whole island as data, generated from the atlas, steered in words | 5 | 1 / 2 / 2 |
| W2 | World tab on the M map, with fog and scouting | 5 | 2 / 1 / 2 |
| F2 | Town economy rules, guards, fixture towns, debug readout | 12 | 11 / 1 / 0 |
| F4 | Town panel, all-towns overview, alerts, map hover | 8 | 5 / 1 / 2 |
| W3 | Walk out of the city into the island (chunks) | 7 | 2 / 4 / 1 |
| W4 | Camps, resource nodes, scouting sites | 5 | 3 / 0 / 2 |
| C | City in the campaign: lieutenant, Influence, ops hit rival income | 6 | 3 / 1 / 2 |
| E | Expedition and founding your first town | 7 | 4 / 1 / 2 |
| F3 | Roads and real shipments | 5 | 5 / 0 / 0 |
| F5 | Build your town: grid, clearing, zones, walls | 6 | 3 / 2 / 1 |
| F6 | War: declare, war camp, camp economy, assault, defender and after-war | 9 | - |
| W5 | Exploration and natives: villages, set pieces, unique items | 5 | 2 / 1 / 2 |
| S | Seafaring: harbors, cargo ships, piloting, pirates, navy (outline) | — | expand first |
| Later | Campaign rules, scale | — | design first |

Honest expectation: F2, F3 and most of W1, W4 and E are SMALL because they are rules or data with
clean tests. F1, W3 and F6 lean STRONG because they touch shared plumbing (save state, the worker,
streaming the world, combat). W3 is the biggest technical risk. Feel, balance and art always come back to playtesting.

## End-state architecture (snowflake)

Built top-down, like the snowflake method: one sentence, then a paragraph, then the module map.
Every phase expands detail **inside** this outline and never contradicts it. Before a phase starts,
its cards are re-checked against this section; if a card would block an end capability, fix the card
first. Later phases are kept coarse on purpose and get expanded into full cards one phase ahead.

**Level 1 (one sentence).** One authoritative world simulation runs the capital, every town, every
road and every battle on one clock with the same rules for players and bots, and screens only show
and send commands.

**Level 2 (one paragraph).** The sim runs in a worker now and on a Node server for multiplayer later,
with no rule changes. The world is split into places (the hand-made city, streamed world chunks,
temporary battle spots), each with its own grids, so cost grows with what is active, not with map
size. Towns are economic records stepped once a second; fights are real 20 Hz combat wherever they
are; the camera only decides what is drawn. All state is plain, versioned data, so saves, snapshots
and network sync are the same thing. Platform features (files, Steam, window) sit behind small
interfaces. Content (island, sites, buildings, troops, numbers) is data that tools edit, not code.

**Level 3 (module map: end capability, first built in).**

| Module | End capability | First built |
|---|---|---|
| Sim core (`game.js`, commands, receipts) | Same commands from player, bot, governor and network client | today, F2.3 |
| Save and versions (`save.js`, `save_store.js`) | Exact dawn saves, any-time saves, migrations, desktop and Steam Cloud backends, later server persistence | F1 |
| World data (`world.json`, `world_data.js`, editor) | Several curated islands or regions, later optional procedural variation | W1 |
| Places (`areas.js`, `chunk_gen.js`) | Any number of loaded chunks, towns and battle spots, bounded memory | W3 |
| Discovery (`discovery.js`) | Per-clan fog, scouting and last-seen markers; safe to send per player in multiplayer | W2 |
| Economy, governor, construction (`sim/frontier/`) | Many towns at equal rates, tiers up to castles, readable reports | F2, F5 |
| Logistics (`logistics.js`) | One transport graph with road, rail and sea links (`mode` per link); real cargo, interception, piracy | F3 |
| Armies and battles (`armies.js`) | Several simultaneous battles at full rules, sieges, garrisons | F6, Later |
| Snapshot (`sim_snapshot.js`) | Interest-filtered, per-player deltas for multiplayer | today, F4.2 |
| Render (`render/`) | Streams only what the camera sees; never decides outcomes | today, W3.4 |
| Platform (`save_store.js`, later settings, window, Steam) | Desktop and Steam builds with no game-code changes | F1.6 |

Scaling rule: if a step would make cost grow with total map size, total towns or total units instead
of with what is active or visible, it is wrong for the end state. Stop and rework it.

## Shared design (every phase reads this)

### Where the code goes

- New sim modules in `game/src/sim/frontier/`: `world.js`, `economy.js`, `governor.js`,
  `construction.js`, `logistics.js`, `armies.js`. Each exports one `createX({ state, data, rng, ... })`
  that returns an object of functions, like the existing `createInventory` or `createContracts`.
- One data file `game/data/frontier.json` for regions, settlements, roads, resources, buildings and
  rates. Loaded in `main.js` next to `settings.json` and passed in `simOptions.frontier`.
- All frontier records live under `game.state.frontier` as plain data, so save/load and the
  worker snapshot carry them with no extra work.
- Players, governors and bots use one command shape: `{ id: <hero id>, type: 'frontier', action, ... }`.
  Results go to `state.frontier.receipts` as `{ seq, clan, action, ok, reason }` (same idea as
  `sim/deployment_feedback.js`).
- The island lives in `game/data/world.json` (W1) and its live state in `state.world`
  (`discovered`, `camps`, loaded chunk ids). Each place (the city, world chunks) has its own nav and
  vision grids (W3.2); entities carry `e.area`.
- Two match modes: `classic` (today's city game, season on) and `campaign` (city plus island,
  persistent, season end off). Frontier code only runs in `campaign`.
- Tests in `game/tools/test_frontier_<topic>.mjs`.

### Records (shape agreed for all phases)

```js
state.frontier = {
  version: 1,
  nextId: 1,                 // ids are `${prefix}${nextId++}`: 's1' settlement, 'p4' project, 'h9' shipment, 'a2' army
  econTick: 0,               // counts economy ticks, one every data.cadenceTicks sim ticks
  settlements: { s1: {
    id, name, region, owner,             // owner = clan id or null
    pop, housing, workforce,             // numbers
    stock: { food, timber, stone, goods, ryo },
    buildings: [ { id, type, cell, stage: 'built' | 'damaged' | 'ruined', workers } ],
    projects: [ { id, type, cell, cost, paid, progress, need, authorized } ],
    priority: 'grow' | 'produce' | 'trade' | 'fortify',
    budget: { ryo },                     // governor spending limit per day
    report: { doing, next, waiting: [ 'food' ] },
    grid: null                           // filled in F5
  } },
  roads: { r1: { id, from, to, length, state: 'working' | 'threatened' | 'blocked', blockedAt: null } },
  shipments: { h1: { id, owner, from, to, road, cargo: { timber: 20 }, progress, state: 'moving' | 'waiting' | 'delivered' } },
  armies: {},                // F6
  totals: { s1: { food: { in: 0, out: 0 } } },   // running totals per settlement and resource: conservation tests use these
  ledger: [],                // display log only: last 500 entries { tick, settlement, resource, delta, reason }
  receipts: []               // this tick's command results
};
```

### Never break these (from the campaign plan)

- Looking at a place never changes its result. No function in `sim/frontier/` takes a "viewed"
  or camera argument.
- Stock is conserved: every change is one ledger entry; cargo leaves at departure and arrives only
  on delivery; a blocked shipment is never also delivered.
- No starvation deaths, no automatic surrender from isolation, no free goods from blockage.
- One unit or shipment has one id and one location; orders cannot duplicate it.
- Bots and players use the same commands and costs.
- **Resources add to the game, never become a grind** (2026-11-02). The governor handles
  routine balancing by itself; the player makes a few big choices (where to settle, what to zone,
  where to push), never micromanages stock. No step may add a chore the player must repeat to keep
  things running.

### Guards against stray changes (mutation)

- **One door per record.** Stock changes only through `world.change(settlement, resource, delta,
  reason)` (which also writes totals and the ledger). Ownership, armies and shipments likewise each
  have one function that changes them. Nothing else writes those fields.
- **Lint test.** `game/tools/test_frontier_guards.mjs` scans `game/src/` and fails if any file other
  than the owning module assigns to `.stock.`, `.owner =`, `.units =` or `.cargo` on frontier
  records, or if any file under `game/src/render/` or the UI writes to snapshot data.
- **Reads never write.** Every report or query function gets the existing check: `JSON.stringify`
  the state before and after the call and assert equal (as `test_inventory.mjs` does).
- **Rejected commands change nothing.** Same before/after check on every rejected frontier command.
- **Invariant check every economy tick** in tests and the dev build: `world.checkInvariants()`
  confirms stock ≥ 0, totals match stock, each unit in one army, each shipment on one road, cargo
  conserved. It throws in tests and logs `[frontier invariant]` in the console in game.
- **Frozen snapshots in dev.** In the dev build, the main thread `Object.freeze`s each frontier
  snapshot, so a UI bug that tries to change game data throws at once. (The real state already lives
  only in the worker; `game.step` on the main thread already throws.)
- **The plan itself.** A building thread never changes Shared design or an existing test assertion.
  If a card seems wrong, it stops and asks.

---

## Phase F0: Ready to start

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02).

### F0.1. Classic snapshot  [TIM]
copies the current city game outside the project folder as the preserved Classic version, as
the campaign plan says. Nobody else touches this.

### F0.2. Agree the first-slice numbers  [TIM]
OKs or edits these placeholder starting values (they go in `data/frontier.json` in F2.1):

| Value | Placeholder |
|---|---|
| Economy tick | every 20 sim ticks (1 second) |
| Starter resources | food, timber, stone, goods, ryo |
| Food per person per economy tick | 0.01 |
| Farm / lumber camp / quarry output per worker per tick | food 0.03 / timber 0.02 / stone 0.015 |
| Workshop | 1 timber + 0.5 stone into 1 goods every 40 ticks per 2 workers |
| House | housing 6, cost 15 timber |
| Growth | +1 person every 60 ticks while housing is free and food is in surplus |
| Fixture road length (tests and the `dev_frontier` save only) | 540 units; in the campaign, roads follow world corridors and take their real length |
| Shipment speed | 3 units per second |
| Frontier goods sold in the capital | goods 4 ryo, timber 1, stone 1 (market rules are open) |

Approved by 2026-11-02 with these tweaks.

### F0.3. Close current playtests (recommended)  [TIM]
Shakedown, Sweep and the latest shop and item work are built and waiting on the playtest. Closing
those first keeps frontier bugs separate from city bugs.

### F0.4. Season and Renown in the campaign  [TIM]
**Decided (2026-11-01): Classic keeps the season, the campaign drops it.** The city-only
Classic mode keeps the 10-dawn season and Renown as they are. A frontier (campaign) match turns the
season end off; its growth-based goals and any new use of Renown are designed in the campaign-rules
phase. Code: a match option `mode: 'classic' | 'campaign'` (in `sim/match_options.js`); `campaign`
skips the season end in `sim/territory.js`. The campaign dev saves use `campaign`. Bots raiding an absent
hero stays an open question for the campaign-rules phase.

### F0.5. Dev test saves  [SMALL]
**Decided (2026-11-02): no test switches.** Every `?test=...` preset is replaced by a few
**dev test saves**. A save is plain game state loaded by the normal loader, so the game code never
runs in a modified mode; there is only ever one version of the game.
Files: new `game/tools/make_dev_save.mjs`, `game/src/test_params.js` (emptied, then moved to
`to_delete/`), `docs/test_params.md` (proposal to coordinator: replaced by a short "Dev test save"
section).
Do: one Node tool rebuilds a small fixed set of saves from the current code, so they never go stale:
`campaign_test_yakuza.json` (built 2026-11-06 in place of the planned `dev_campaign_start`: a real campaign game with no fixture towns, playing Yakuza; the city's businesses shared out evenly between the clans, every clan with 300 Renown, 8 crew and 3,000 ryo, ready to buy a permit, hire settlers and found; nobody holds a permit yet) and `dev_frontier.json` (fixture towns and road, map revealed, spare ryo). They load from
the normal Load menu (F1.6b). A phase that needs something new to test updates one of these; a new
save is added only's OK, and the set stays small (no more than 4). Dev-only checks (invariant logging, frozen snapshots, the F2.4b readout) run in the
dev build (`start_game.bat`), never in a release build. Existing Classic presets in `test_params.js`
are listed for before removal; any he still needs become states in the generator.
Needs: F1.6b (the save comes after save and load exist).
Check (pass/fail): no `?test=` read remains in `game/src`; the generator runs in Node and every save
loads with the F1 loader; regression set passes.
Done note: "F0.5 dev test saves in; test_params.md replacement proposed."

**Phase end:** says "g2g" with the numbers. No commit needed.

---

## Phase F1: Save and load the city game

Goal: two kinds of save (2026-11-01). The frontier depends on this (the plan's step 1), and it
is also roadmap item 9 (load/save).

- **Autosave at dawn = exact.** Dawn is a safe point: no raid, operation or contract hold is
  running, so little hidden state exists. Loading a dawn save replays exactly.
- **Manual Save in Settings = any time, close enough.** Positions, HP, ryo, ownership, crew, orders
  and frontier records are kept. Anything mid-action (a swing, a path, a cast, a channel) restarts
  on load. This is what most games do and keeps F1 from eating the budget.

Order note: F2 and F3 keep all their state in `state.frontier` and do not need F1, so F2 may be
built before F1 if wanted to see the frontier sooner.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `docs/architecture.md` (first 80 lines only).

### F1.1. Find hidden state  [STRONG]
Needs: F0
Files: read `game/src/sim/*.js`; write `to_delete/_chk/save_audit.md`.
Do:
  1. List every variable that lives inside a `createX` closure and changes during play, module by
     module (for example the `seed` behind `rng()` in `sim/combat.js`, the `paths` map in
     `game.js`, `fight`, nav seeds at `game.js` lines ~510/529/549, contracts seed ~608).
  2. Mark each one: "must save at dawn", "must save any time", "can rebuild from state", or
     "cache only / restarts on load". Expect most mid-action state (paths, swings, channels,
     generator-based path searches in `sim/nav.js`) to be "restarts on load".
  3. Group the "must save" ones into small batches of one to three modules each, one batch per
     F1.3 card.
Check (pass/fail): the audit lists every `createX` in `game/src/sim`; a `grep -c "let "` count per
module is noted beside it so nothing is skipped.
In game: nothing visible.
Done note: "F1.1 save audit done: N modules hold state, M batches for F1.3."

### F1.2. Save and load frame  [STRONG]
Needs: F1.1
Files: `game/src/sim/game.js`, new `game/src/sim/save.js`, new `game/tools/test_save.mjs`.
Do:
  1. In `save.js` export `SAVE_VERSION = 1`, `makeSave(game)` returning
     `{ version, tick, state: structuredClone(game.state), private: { <module>: module.saveState?.() } }`
     and `loadSave(game, save)` that checks the version, replaces `game.state` contents in place
     (keep the same object, so modules holding a reference still see it) and calls
     `module.loadState?.(save.private[<module>])`.
  2. In `game.js` add `save()` and `load(save)` to the returned object, using a list of modules that
     own private state.
  3. In `test_save.mjs`, **dawn case:** build two games with the same seed and setup; run game A
     to the second dawn plus 300 ticks; run game B to the second dawn, `save()`, build fresh game C,
     `load()`, run C 300 ticks. Assert `JSON.stringify(A.state) === JSON.stringify(C.state)`.
  4. **Any-time case:** save game B mid-fight, load into C. Assert the same entity ids exist with the
     same owner, HP, place, ryo, business owners and crew assignments; positions within 0.01. Do not
     assert exact replay.
Check (pass/fail): the frame runs; the dawn parity assert may still fail until F1.3 batches land. The
test prints which top-level state keys differ, to guide F1.3.
Done note: "F1.2 save frame in; parity diff keys: ..."

### F1.3. Save one module batch  [SMALL, repeat per batch]
Needs: F1.2
Files: the one to three modules in the batch from `save_audit.md`.
Do (for each module):
  1. Add `saveState()` returning the module's "must save" closure variables as plain data.
  2. Add `loadState(data)` that puts them back. Rebuild "can rebuild" values from state.
  3. Register the module in the list in `game.js` `save()`/`load()`.
Check (pass/fail): `node game/tools/test_save.mjs` shows fewer differing keys than before this batch
and none that belong to this batch's modules. The regression set has no new failures.
Done note: "F1.3 batch <n> saved: <modules>. Remaining diff keys: ..."

### F1.4. Parity proven  [STRONG]
Needs: all F1.3 batches
Files: `game/tools/test_save.mjs` and whatever small fix the last diff needs.
Do: make the dawn parity case pass with bots active in each clan (Yakuza, Kuroda, Shinobi). Make the
any-time case pass when saving mid-raid, mid-contract and during a Shakedown: after load, the game
runs 600 more ticks with no thrown error and no unit stuck in a half-finished action.
Check (pass/fail): `test_save.mjs` passes all cases.
Done note: "F1.4 dawn parity (3 clans) and any-time load (3 cases) pass."

### F1.5. Worker save and load messages  [STRONG]
Needs: F1.4
Files: `game/src/sim_worker_runtime.js`, `game/src/sim_worker_client.js`, `game/tools/test_sim_worker.mjs`.
Do: add `{ type: 'save' }` (worker replies with the save object) and `{ type: 'load', save }`
(worker pauses, loads, publishes a forced full snapshot, resumes if it was running).
Check (pass/fail): extend `test_sim_worker.mjs`: save through the runtime, load into a new runtime,
the next snapshot's tick and entity count match.
Done note: "F1.5 worker save/load messages in."

### F1.6. Save files  [SMALL]
Needs: F1.5
Files: new `game/src/save_store.js`, `game/server.mjs`, `game/src/sim/save.js`,
new `game/tools/test_save_store.mjs`.
Why (2026-11-01): saves are real files from the start, designed so the Steam build only swaps
where the files go.
Do:
  1. **One interface, swappable backends.** `save_store.js` exports `createSaveStore(backend)` with
     `list()`, `write(name, save)`, `read(name)`, `remove(name)`. Backends:
     - `serverBackend`: the dev server (`game/server.mjs`) gets `GET /saves`, `GET /saves/<name>`,
       `PUT /saves/<name>` and `DELETE /saves/<name>` (delete moves the file to `saves/_trash/`,
       never a real delete), writing JSON files to `saves/` at the repo root. Names are checked
       against `^[a-z0-9_-]{1,40}$` so no path can escape the folder.
     - `browserBackend`: download and upload of a `.json` file, used when no server is running.
     - Later, `desktopBackend` (Steam build): same four calls, writing to the OS user-data folder,
       which Steam Cloud syncs with no code (Steam "Auto-Cloud" points at that folder). Not built
       now; the interface is what matters.
  2. **Safe writes.** The server writes `<name>.json.tmp`, then renames it over the old file, so a
     crash mid-save never leaves a broken save.
  3. **File format.** `{ format: 'infamy-save', version: SAVE_VERSION, gameVersion, savedAt, mode,
     clan, day, label, state, private }`. The header fields (everything except `state` and `private`)
     are what `list()` returns, so the load menu doesn't read whole files.
  4. **Versions and old saves.** `save.js` keeps a `MIGRATIONS` list (`{ from: 1, to: 2, run(save) }`).
     Loading an older save runs the migrations in order; a newer or unknown save shows "This save is
     from a different version" instead of crashing.
  5. **Autosave rotation.** At each dawn, write `autosave_1` and shift older ones down, keeping the
     last 3 dawns. Manual saves are named by the player (default "Day N, <clan>").
  6. Ask the Docs keeper to add `saves/` to `.gitignore`.
Check (pass/fail): `test_save_store.mjs` runs the server backend against a temp folder: write, list
(headers only), read back equal, rotation keeps exactly 3 autosaves, a bad name like `../x` is
rejected, delete moves to `_trash`; a v1 save loads through a sample v1→v2 migration; an unknown
version is refused with the message, not a crash.
Done note: "F1.6 save files in (saves/, gitignore line needed)."

### F1.6b. Save and Load menus  [STRONG]
Needs: F1.6
Files: `game/src/game_settings.js` (the Settings panel), the Controls panel rows in `game/src/main.js`
(find them with `grep -n "Controls" game/src/main.js`), new pure helper `game/src/save_menu.js`,
new `game/tools/test_save_menu.mjs`.
Do: in Settings add **Save game** (name box, Save; asks before overwriting) and **Load game** (a list
from `list()`: label, clan, day, mode and date, newest first, autosaves marked "Dawn"; two clicks to
load, like Quit to game menu; delete with a confirm). The start screen also gets **Continue** (newest
save) and **Load**. All new buttons go in the Controls panel under the Settings heading.
`save_menu.js` holds the pure parts: sorting, labels, the overwrite check.
Check (pass/fail): `test_save_menu.mjs` covers sorting, labels and the overwrite check; syntax copies
pass.
In game: see the playtest below.
Done note: "F1.6b Save/Load menus in Settings and start screen (controls.md line needed)."
Progress (2026-11-02): built: Settings Save game, saved-games list (Load, Delete to `saves/_trash`), dawn autosave (keep 3), and the start-screen Continue and Load game (`start_screen.js`/`.css`, boot-from-save in `main.js`, `game/tools/test_start_load.mjs`). Note: card F1.6 missed the `main.js` dawn hookup and replica-versus-worker load; both are now handled, so retagged STRONG.

Fix (2026-11-02): Settings could not load a different campaign save because of an old clan/hero-ID restriction. Settings loads now accept any confirmed save after validating its version and player hero, then pass its validated filename through the normal startup route; it does not use a test preset. The route is cleared after load, and existing pagehide cleanup handles the previous worker/timer. `test_save_menu.mjs` and `test_start_load.mjs` passed. the in-game verification of this Settings route is still pending.

### F1.7. Playtest  [TIM]
Play past a dawn, keep playing, load the autosave: everything is back at dawn. Save by hand during a
fight at night, keep playing, load: crew, HP, ryo, clock and bots are where they were, and the fight
picks up again. Close the game, start it again, use Continue. Check the files appear in `saves/`.
Report anything that drifted.

**Phase end:** `test_save`, `test_save_store`, `test_save_menu`, `test_sim_worker` and the regression set pass;
Docs keeper commits "Save and load"; playtest F1.7.

---

## Phase W1: World in form (data)

Goal (2026-11-01): the whole island exists as data before anything else is built on it: shape,
land, water, rivers, passes, settlement sites, resource nodes, road and rail corridors, and camps.
Nothing is walkable yet.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `docs/frontier_campaign_plan.md` section "World map scale
and visual reference" only, and the approved blueprint in `docs/images/frontier/blueprint/` (`world_blueprint_v2.json`,
`v2_overview.png` and the six layer PNGs, `blueprint.py`). `island-atlas.html` and `measured-island.html`
are superseded references.

### W1.1. World layout choices  [TIM]
**Approved (2026-11-02): the layout is blueprint v2** (`docs/images/frontier/blueprint/`): a south bay (Sallow Bay,
about 30% up the island) with a floodplain, 6 mountain ranges, 20 passes, 4 rivers with waterfall or
tarn sources and walkable feeder streams, 17 fords or bridges, 60 sites, 30 harbors, 17% unbuildable,
and every site has 3 or more routes to the capital. Full regions may contain water. Blueprint names
are drafts pending the `world_names.json` review. The earlier choices below stay as background.
- Island 14,000 × 8,000 units from the revised atlas (`island-atlas.html`, not the older
  `measured-island.html`): 24 full regions in a 6 × 4 block with 12 coastal partial regions around
  them, capital on the east coast.
- About 60 settlement sites to start (2 to 3 per full region, at least 1,000 units apart), so there
  is real choice.
- Resources (updated 2026-11-04): small resource spots everywhere (timber, stone, fish,
  forage) plus the 107 W1 nodes as rich deposits; ore only from deposits. See
  [Loop 3 design](#loop-3-design-tim-2026-11-04). Starter economy stays at the 5 resources.
- Camp kinds: bandit camps (hostile), ruins and caches (one-time rewards), native villages
  (neutral, trading or hostile by relation: decided, see W4.1).
- **Roads can go almost anywhere (decided, 2026-11-02: never only 1 or 2 road options).** The
  land is mostly open and buildable; corridors are only suggested easy routes, not the only roads.
  Every mountain range has several passes (placeholder: at least 3), rivers have a ford or bridge
  spot about every 1,000 units, and every site has at least 3 different routes to the capital.
  Terrain sets road cost (plain 1×, forest 1.5×, hills 2×, ford or bridge extra), so choice is about
  cost, distance and safety, not what's allowed.
- **Names (decided, 2026-11-01):** Japanese-style names written in English (images, not
  romaji), nothing clichéd and nothing close to real places. Avoid the overused ones (Sakura,
  Dragon, Shadow, Cherry Blossom, Fuji, Edo and the like). Tone: nuanced. The best names hold both at once: a quiet,
beautiful image with an undertone, or a hint of a story (who drowned at the ford, whose debt the
valley paid). Some lean darker (gallows, salt, bone, rust, tolls), some lean gentler (moss, lanterns,
herons, bells), but few are purely one or the other. Never postcard-pretty clichés, never edgy for
its own sake. The generator (W1.3) draws from a reviewed
  name list in `game/data/world_names.json`; approves the list once.

### W1.2. World data format and validator  [SMALL]
Needs: W1.1
Files: new `game/data/world.json` (empty shell), new `game/src/sim/world_data.js`,
new `game/tools/test_world_data.mjs`.
Do:
  1. Format: `{ version, size: { w, h }, capital: { x, z, cityOffset: { x, z } }, coast: [[x, z], ...],
     regions: [{ id, name, poly, biome }], terrain: { cell: 50, codes: { p: 'plain', f: 'forest',
     m: 'mountain', w: 'water', d: 'desert', n: 'snow', b: 'bamboo', k: 'marsh', r: 'river',
     h: 'hills' },
     rows: ["pppff...", ...] }, rivers: [{ id, points, width }], passes: [{ id, x, z }],
     sites: [{ id, x, z, region, size, traits: { soil, water, defense }, harbor: null | { x, z } }],
     nodes: [{ id, kind, x, z, amount }], corridors: [{ id, points, kind: 'road' | 'rail' | 'both' }],
     seaLanes: [{ id, points, from, to }],
     camps: [{ id, kind, x, z, strength }], fords, riverSources, streams, floodplain, islets,
     ranges, setPieces (1 per full region), nativeVillageSlots (4; picks 2 to 4) }`.
     Hills (`h`) are buildable, road cost 2×. Unbuildable = mountain, water, river and marsh (blueprint v2, 2026-11-02). At 50-unit cells the terrain grid is 280 × 160 short
     strings, which is fine as data.
  2. `world_data.js` exports `terrainAt(world, x, z)`, `passable(world, x, z)` and
     `validateWorld(world)`, which returns a list of problems.
  3. Validator rules: every point inside the coast; no site, node or camp on water or mountain;
     sites at least 1,000 apart; every site reachable from the capital over passable cells (grid
     search); **no single pass can seal the island:** block each pass in turn and every site must
     still be reachable; every site has at least 3 routes to the capital that don't share a pass or
     ford; no more than a set share of land (placeholder 20%) is unbuildable; every harbor sits on
     a land cell next to water; every sea lane runs over
     water cells only and connects two harbors (the capital counts as one).
Check (pass/fail): a hand-made tiny test world passes; versions of it with a site in water, two sites
too close, a one-pass island and a site with only one route each give the matching problem.
Done note: "W1.2 world format and validator in."
As built (2026-11-02): terrain code `d` = dry; regions have `box` + `full` + `biome` (no `poly`); added `lakes`, `islets` and a `rules` block (validator, road-cost and seed numbers); nodes carry `richness` 1 to 3 instead of `amount` (a node never depletes); camps keep `tier` + `strength`; corridors carry `traffic`; fishing nodes may sit on water; a pass within 450 units of a site does not count as sealing it.

### W1.3. Generate the island  [STRONG]
Needs: W1.2
Mountain passes (2026-12-03): seed_world opens mountain corner pinches on road lines so every pass road is walkable; check: `node game/tools/test_passes_open.mjs`.
Files: new `tools/seed_world.mjs`, writes `game/data/world.json` and a preview PNG to
`/mnt/project-files/world_previews/`.
Why (2026-11-01): doesn't paint the island by hand. Claude generates it from the existing
references, and steers with words.
Do: a script, using a fixed seed so the same input gives the same file:
  1. **Base layout from the approved blueprint (2026-11-02):** read `docs/images/frontier/blueprint/world_blueprint_v2.json`
     (or port the `blueprint.py` rules into `seed_world.mjs`) instead of the atlas. Nodes and camps are
     placed by rule once and then fixed, the same every campaign; camp tier 1 to 5 rises with distance
     from the capital, while camp contents can vary. Superseded earlier text: base layout from the atlas (`docs/images/frontier/island-atlas.html`): its coast
     polygon, the 24 full regions (6 × 4 grid of 1,750 × 1,400 starting at x 1,750, y 1,200) with their
     names, the 12 coastal regions, the 18,000-unit route, the capital at the route's east end, the
     mountain chain and the biome rules (snow north, dry basin west, rainforest south-east, rice valley
     east, mountain forest centre, coastal plain east coast).
  2. **Optional: detail from the concept image** (`frontier-island-concept.png`): sample its colours to refine
     the coastline, lakes and biome edges where they differ from the atlas rules.
  3. Rivers from the mountains to the coast; a pass gap through each mountain band plus an alternate.
  4. Sites by rule (passable, near water, 2 to 3 per full region, at least 1,000 apart), traits
     computed from nearby cells; resource nodes from terrain; camps away from the capital.
     Coastal sites get a `harbor` spot on the shoreline where the water is deep enough, and sea
     lanes link the capital's port to harbors around the coast (2026-11-01: plan for sea travel
     now, build it later).
  5. Render a preview PNG: terrain colours, sites, nodes, camps, corridors, region names.
Check (pass/fail): the output passes `validateWorld`; running the script twice gives identical files;
the preview PNG exists.
Done note: "W1.3 island generated: N sites, N nodes, N camps; preview at <path>."
As built (2026-11-02): `node tools/seed_world.mjs` (about 9 s) reads blueprint v2 plus `world_overrides.json`. Corridors are each site's 3 independent routes merged into one network; kind `both` = rail-capable where 10 or more primary routes share it. Corridors are suggestions only: roads can be built on any walkable cell (confirmed). Previews stay out of git.

### W1.4. Steer the island in words  [TIM]
looks at the preview and says what to change ("bigger lake in the north", "more bandits by the
pass", "a strong site on that river bend"). The thread turns each note into a seed-script change
(rules, or a short list of hand overrides in `game/data/world_overrides.json` that the script applies
last) and sends a new preview. Repeat until says "g2g". Overrides keep regenerating safe: hand
choices are never lost.

### W1.5. Fine-tuning tool  [STRONG, optional, later]
Only if word steering gets slow: a dev page (`game/tools/world_editor.html`, served by
`game/server.mjs`) to drag sites, camps and nodes and paint small terrain fixes, saving into
`world_overrides.json`. The validator's problems show live. Skip unless needed.

**Phase end:** `test_world_data` passes; Docs keeper commits "World layout data"; the layout approved (g2g 2026-11-02). Done.

---

## Phase W2: World map view

Goal: the M map gets a World tab showing the island, with fog over what you haven't explored.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/game_map.js` (function list only).

### W2.1. Mock the world map  [TIM]
A thread draws one mock image: atlas style (sumi-e land, gold detail, indigo sea) with the capital,
sites (scouted and unscouted), nodes, camps, corridors, your towns, fog, and a site detail box. 
approves or edits.

### W2.2. World map drawing  [SMALL]
Needs: W1 done, W2.1
Files: new `game/src/world_map.js`, new `game/tools/test_world_map.mjs`.
Do: draw the terrain grid once into a cached offscreen canvas, then each frame only the overlays:
coast, rivers, corridors, the capital, sites, nodes, camps, towns, roads and shipments (when they
exist). Pan with drag, zoom with the wheel. Redraw overlays only when the snapshot revision changes.
Pure helpers: `worldToCanvas(x, z, view)`, `canvasToWorld(px, py, view)`, `hitTest(items, px, py, view)`.
Check (pass/fail): helper round trips are within 0.5 units; hit test picks the nearest item within
8 px; syntax copy passes.
Done note: "W2.2 world map drawing in."

### W2.3. Discovery and fog  [STRONG]
Needs: W2.2
Files: new `game/src/sim/discovery.js`, `game/src/sim/game.js`, `game/src/sim_snapshot.js`,
new `game/tools/test_discovery.mjs`.
Do: `state.world.discovered[clan]` is a coarse grid (250-unit cells) stored as a plain string of
0/1. Cells near the clan's hero and units become discovered. A site is "scouted" when the hero
comes within 150 units, which reveals its traits. Enemy units are shown only while seen, then as a
last-seen marker with direction. The snapshot carries only the player's own discovery.
Check (pass/fail): walking reveals cells along the path only; the snapshot never contains another
clan's discovery or unseen enemy positions; discovery survives save/load.
Done note: "W2.3 discovery and fog in."
War fog (2026-11-18): rival towns are spotted from `rules.discovery.townSight` (900) by any unit (M map and world). Remembered sight (`sim/sightings.js`, tools/test_sightings.mjs): a rival town's grid layers are sent only for the 3x3-cell blocks your units or watchtowers have seen (live state there); its buildings, and an enemy camp's buildings, show as last seen. Player clans only; bots unchanged. A rival castle's walls and gates show once its ground is discovered, like its moat and cliffs; the buildings inside show only once seen (2026-11-23).

### W2.4. World tab  [SMALL]
Needs: W2.3
Files: `game/src/game_map.js` (add a "World" tab), `game/src/world_map.js`, the Controls panel rows
in `game/src/main.js`.
Do: the World tab draws `world_map.js` with fog from the snapshot; click a site to see its traits
(or "Not scouted"); click a town to open its panel (after F4). Defaults (proposed 2026-11-02, can change):
M opens straight to World when the hero is outside the city; right-click on the map drops a
personal pin with a short note (saved in `state.world.pins[clan]`, max 50); shift-right-click sets a
waypoint that shows as an arrow on the minimap edge until reached (skipped; replaced by guide arrows below). Add any new clicks or keys to the
Controls panel. No test switch: the `dev_frontier` save (F0.5) has the whole map revealed.
Check (pass/fail): syntax copies pass; `test_world_map.mjs` still passes.
Guide arrows (2026-11-20, `minimap.js`, `minimap_icons.js`, test `tools/test_minimap_arrows.mjs`): world map pins, the surveyor's site picks on the Found card and the current goal ping each show as a gold arrow on the minimap edge when outside the box, and as the pulsing ring once inside. The arrows follow the turned minimap. The island minimap shows all three, the city minimap only the goal ping. World map: town sites show only once discovered (cell revealed or reported by the surveyor); the surveyor's gold suggestion rings show regardless.
In game: M → World shows the island; in the `dev_frontier` save, everything is visible.
Done note: "W2.4 World tab in (controls.md line needed)."
As built (2026-11-02): the Controls rows live in `game/index.html`, not `main.js` as the card says. "M opens World outside city" is coded but cannot trigger until W3. City units count as standing at the capital point. The `dev_frontier` full-reveal save waits for F0.5. Discovery numbers are placeholders in `world.json` `rules.discovery`. Known failing test: `test_crew` line 97 (already failing before).

### W2.5. Playtest  [TIM]
Open M → World, pan and zoom, click sites and camps, and check the look against the mock.

**Phase end:** tests pass; Docs keeper commits "World map view"; playtest W2.5.

---

## Phase F2: Frontier settlement economy (rules only)

Goal: one frontier settlement that feeds itself, grows, builds and reports, with no graphics yet.
Almost all SMALL: each card is one module with a pure test.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/sim/inventory.js` first 40 lines (module style).

### F2.1. Frontier data file  [SMALL]
Needs: F0.2
Files: new `game/data/frontier.json`.
Do: write the file with keys `version`, `cadenceTicks`, `resources`, `rates` (food per person,
growth interval), `buildings` (house, farm, lumber_camp, quarry, workshop, storehouse, stockade:
each with `cost`, `jobs`, `housing`, `output` or `recipe`, `buildTicks`), `regions` (`capital`,
`frontier_1`), `settlements` (`capital` linked to the city, `s_frontier_1` with starting pop 8,
stock food 60, timber 40, stone 10, and one farm and two houses), `roads` (`r1` capital to
`s_frontier_1`, length from F0.2). Use the F0.2 numbers; mark each with `_note`.
Check (pass/fail): new `game/tools/test_frontier_data.mjs` parses the file and asserts every
building has `cost`, `jobs`, `buildTicks`; every road's ends are settlements; no negative numbers.
Done note: "F2.1 frontier.json in."

### F2.2. World records and ids  [SMALL]
Needs: F2.1
Files: new `game/src/sim/frontier/world.js`, new `game/tools/test_frontier_world.mjs`.
Do: `createFrontierWorld({ state, data })` builds `state.frontier` exactly as in Shared design from
the data file (settlements, roads), and returns `{ newId(prefix), settlement(id), ledgerAdd(entry) }`.
`ledgerAdd` updates `totals[settlement][resource].in` or `.out`, then appends to the display ledger,
which keeps at most 500 entries (drop oldest).
Check (pass/fail): records match the data; `newId('p')` twice gives `p1`, `p2` and survives a
`structuredClone` of state; the ledger never exceeds 500; after 2,000 `ledgerAdd` calls the totals
still equal the sum of every delta added.
Done note: "F2.2 frontier world records in."
As built (2026-11-02): each `totals` entry has an extra `start` field, so the invariant start + in - out = stock can be checked; the Shared design shape lists only `in` and `out`. Tests write their scratch files to the OS temp dir.

### F2.2b. Guards  [SMALL]
Needs: F2.2
Files: `game/src/sim/frontier/world.js`, new `game/tools/test_frontier_guards.mjs`.
Do: add `world.change(...)` as the only stock writer and `world.checkInvariants()` as described in
Shared design "Guards". Write the lint test (regex scan of `game/src/**/*.js` for the forbidden
writes outside their owning module). Every later frontier test calls `checkInvariants()` after its
run.
Check (pass/fail): the lint test passes on the clean tree and fails on a planted bad line in a temp
copy; `checkInvariants()` throws when a test sets a stock negative by hand.
Done note: "F2.2b frontier guards in."

### F2.3. Hook the frontier into the sim  [STRONG]
Needs: F2.2
Files: new hub `game/src/sim/frontier/frontier.js` (where `frontier.tick` and `frontier.command` come from), `game/src/sim/game.js`, `game/src/main.js`, `game/tools/test_frontier_world.mjs`.
Do:
  1. In `createGame`, if `options.frontier` is set, create the world and the F2 modules, and call
     `frontier.tick()` from `step()` once per tick (it runs economy only every `cadenceTicks`).
  2. Dispatch `c.type === 'frontier'` to `frontier.command(e, c)` next to the `inventory` line.
     Allow it while the hero is downed (add to the allowed list), since the frontier keeps running.
  3. Add `frontier` to the returned object. Load `data/frontier.json` in `main.js` and add it to
     `simOptions`.
Check (pass/fail): `test_frontier_world.mjs` builds a full `createGame` with `frontier` and runs
200 ticks; `state.frontier.econTick === 10`. Without `frontier` in options, `state.frontier` is
undefined. Regression set: no new failures.
Done note: "F2.3 frontier runs inside the sim."
As built (2026-11-02): later modules plug in by pushing into `frontier.modules` with `econTick(ctx)` and/or `command(e, c, ctx)`. Regression set passes except `test_crew` line 97 (already failing before).

### F2.4. Production and food  [SMALL]
Needs: F2.3
Files: new `game/src/sim/frontier/economy.js`, new `game/tools/test_frontier_economy.mjs`.
Do: `createEconomy({ state, data, world })` with `econTick(settlement)`:
  1. Each built building with workers adds `output × workers`, or runs its `recipe` only if the
     inputs are in stock (take inputs, give output, both ledgered).
  2. People eat `rates.food × pop`. If food would go below 0, set it to 0 and add `'food'` to
     `report.waiting`. Nobody dies.
  3. Every change goes through `world.ledgerAdd` with a reason (`'farm'`, `'eat'`, `'workshop'`).
Check (pass/fail): after 1,000 economy ticks: every stock is ≥ 0; for each resource, start stock +
`totals.in − totals.out` = end stock (use totals, not the capped ledger); with no farms, food reaches 0, pop is unchanged and `waiting`
contains `'food'`; running the same settlement twice from the same start gives identical results.
Done note: "F2.4 production and food in."

### F2.4b. Debug town readout  [SMALL]
Needs: F2.4
Files: `game/src/main.js`.
Do: in the dev build only, `window.infamy.frontierReport()` prints each settlement's stock,
pop, housing, jobs and `report` to the console, and a plain text box (top left, small, dev only)
shows the same, refreshed once a second from the snapshot. No styling, no new key. This lets 
watch the economy from F2 on; F4 replaces it with the real panel.
Check (pass/fail): `.mjs` syntax copy passes; the readout code only reads snapshot data.
In game: load the `dev_frontier` save; the numbers tick once a second.
Done note: "F2.4b debug town readout in (dev build)."
As built: a dev-only text box (`frontier_report.js`) refreshed once a second, plus `infamy.frontierReport()` in the window. No key, so no Controls entry. The snapshot carries `state.frontier` without the 500-entry ledger.

### F2.5. Jobs and growth  [SMALL]
Needs: F2.4
Files: `game/src/sim/frontier/economy.js`, `game/tools/test_frontier_economy.mjs`.
Do:
  1. `assignJobs(settlement)`: workforce = pop; fill jobs in priority order (food first when food
     is short, then `builder` jobs while a paid project exists, up to `rates.maxBuilders`, then
     the order given by `priority`); unfilled jobs are reported.
  2. Growth: every `rates.growthTicks` economy ticks, +1 pop if `pop < housing` and food went up
     over that period. Otherwise add `'housing'` or `'food'` to `waiting`.
Check (pass/fail): pop never exceeds housing; with spare housing and surplus food pop rises by
exactly 1 per growth period; with priority `'produce'` workshops fill before extra farms only when
food is not short.
Done note: "F2.5 jobs and growth in."

### F2.5b. Town mood and taxes  [SMALL]
Needs: F2.5
Files: `game/src/sim/frontier/economy.js`, `game/data/frontier.json` (`mood` block),
`game/tools/test_frontier_economy.mjs`.
Why (2026-11-02): a light SimCity-style layer. Population drives revenue, and poor planning can
make a town decline, but it stays secondary and fun, never micromanagey or punishing.
Do:
  1. `settlement.mood` 0 to 100, recomputed each review from **three** weighted factors in data
     (2026-11-02): **food** (stocked or short), **safety** (recent raids, nearby camps), and
     **taxes** (the town's tax level). Store the factor values so the report can say why.
  2. Tax level `low | normal | high`, managed by the governor unless the player locks a level (new
     command `setTax { level | 'auto' }`, default `auto`). Safety drops after a raid or attack and
     recovers on its own over time (placeholder +3 per review), so a hit town bounces back without the
     player (2026-11-02). Higher taxes give more ryo per person but lower mood. Taxes per person per day
     = `rates.tax[level] × pop × moodFactor`, credited to the town's ryo (ledgered `'tax'`); growth
     speed scales with mood.
  3. Gentle decline: below `mood.declineBelow` (placeholder 30) for `mood.declineReviews`
     (placeholder 10) reviews in a row, 1 person leaves per review (ledgered as a pop change, never
     death), never below `mood.floorPop` (placeholder 5). Recovering mood stops it at once.
  4. `report.moodWhy` lists the worst factors in plain words ("Raided twice this week", "Taxes
     high"), each with a hint ("Station guards", "Lower taxes").
Check (pass/fail): with everything good, mood stays above 70 and taxes match the formula; high taxes
alone lower mood but never below the decline line; with three bad factors for 10 reviews,
pop drops by 1 per review and stops at the floor; fixing one factor ends the decline; `moodWhy`
names the worst factors.
Done note: "F2.5b town mood and taxes in."
As built and confirmed (2026-11-02): tax is ryo per person per review (every 5 economy ticks), because the economy has no "day" yet. Mood is a weighted food, safety and tax score; a raid calls `economy.hit(sid)`. Extra settlement fields: `mood`, `safety`, `taxLevel`, `taxLocked`, `autoBuild`, `suggestions`. Extra `report` fields: `idle`, `unfilled`, `moodWhy`.

### F2.6. Construction projects  [SMALL]
Needs: F2.5
Files: new `game/src/sim/frontier/construction.js`, new `game/tools/test_frontier_construction.mjs`.
Do: `createConstruction({ state, data, world })`:
  1. `queue(settlement, type, cell)` adds a project with `cost` from data, `paid: false`,
     `progress: 0`, `need: buildTicks`, `authorized: false`.
  2. Each economy tick, the first authorized project pays its full cost once if stock allows
     (ledgered, reason `'build'`), else waits with the missing resource in `waiting`. Once paid,
     `progress += builders` (workers on the `builder` job) until `need`, then it becomes a
     building with `stage: 'built'`.
  3. `cancel(project)` refunds only what was paid and not yet used (first slice: refund all if
     progress is 0, else nothing). Ledgered.
Check (pass/fail): a project pays once only; an unfinished project survives
`structuredClone(state)` and finishes after; cancel at progress 0 restores stock exactly; a house
raises housing by its value when built.
Done note: "F2.6 construction in."

### F2.7. Governor  [SMALL]
Needs: F2.6
Files: new `game/src/sim/frontier/governor.js`, new `game/tools/test_frontier_governor.mjs`.
Do: `createGovernor({ state, data, construction })` with `review(settlement)` every 5 economy ticks,
a fixed rule list checked top to bottom (same style as `sim/bot.js` rules). Each rule fires only
when its cause is the real limit, so the governor never loops:
  1. Food falling for 3 reviews **and** at least 2 idle workers → queue farm. If food is falling
     with no idle workers, report "need workers" and fall through to the housing rule instead.
  2. Housing full **and** food not falling → queue house.
  3. Priority `produce` → lumber camp / quarry / workshop by lowest stock.
  4. Priority `fortify` → stockade if none.
  5. Priority `trade` → workshop.
  6. **Mood keeper** (2026-11-02: the governor keeps mood decent on its own): if taxes are on
     `auto` and mood is below 55, step taxes down one level; if mood is above 80 for 5 reviews, step
     them back up. Food shortages are already handled by rule 1, and safety recovers on its own.
**The governor maintains, it doesn't expand (2026-11-02).** By default
(`settlement.autoBuild = false`) rules 1 to 5 only create **suggestions** (`settlement.suggestions`,
at most 3, each with a reason: "Farm: food falling") that wait for the player's OK; nothing new is
built without it. On its own the governor always: assigns jobs, runs auto taxes (rule 6), repairs
damaged buildings, **rebuilds destroyed ones on the same spot** (paying normal costs, waiting for
materials if short; 2026-11-02), and sends routine surplus shipments (F3.3). With `autoBuild = true` (the player
asked the governor to take initiative), suggestions within `budget` are queued and authorized
automatically. Never more than one project at a time either way. Write `report.doing` and
`report.next` as short text. The governor never orders armies or attacks.
Check (pass/fail): with `autoBuild` off, 500 reviews create suggestions but zero new projects,
while repairs and rebuilds of destroyed buildings still happen; with it on, suggestions within budget become projects;
a governed town with no raids settles above mood 55 within 50 reviews and
stays there; after a simulated raid it dips, then recovers on its own; a player-locked tax level is
never changed by the governor; with food falling and idle workers, the next project is a farm; with food falling
and no idle workers, no farm is queued and the report says "need workers"; with housing full, a
house; over-budget projects stay unauthorized; the governor never queues two projects at once; in a
500-review run no more than 3 farms are queued while pop stays flat.
Done note: "F2.7 governor in."
As built and confirmed (2026-11-02): the governor will not suggest a farm right after a building finishes, so it cannot double-build while food catches up; its budget is a ryo-value limit per window of 100 reviews. All new numbers (`tax`, `mood`, `governor`, `values`, `priorities`) are placeholders in `data/frontier.json`.

### F2.8. Frontier commands and receipts  [SMALL]
Needs: F2.7
Files: new `game/src/sim/frontier/commands.js`, new `game/tools/test_frontier_commands.mjs`.
Do: `command(e, c)` handles actions `setPriority { settlement, priority }`, `setBudget`,
`setAutoBuild { settlement, on }`, `approveSuggestion { settlement, index }`, `setTax`,
`authorize { project }`, `cancel { project }`, `queue { settlement, building, cell }`. Each checks
that the settlement's `owner === e.owner`, that values are valid, then acts and pushes a receipt.
Clear `receipts` at the start of each tick.
Check (pass/fail): a wrong-owner command is rejected with a reason and changes nothing
(`JSON.stringify` of the settlement is equal before and after); each valid action produces one
`ok: true` receipt.
Done note: "F2.8 frontier commands in."
As built: command receipts carry an extra `tick` field.

### F2.9. Owner, rival town and capital link  [SMALL]
Needs: F2.8
Files: `game/src/sim/frontier/world.js`, `game/src/sim/treasury.js`, `game/data/frontier.json`,
`game/tools/test_frontier_world.mjs`.
Do:
  0. These are **fixture towns** for tests and the `dev_frontier` save only, placed on two W1 sites. In a
     real campaign, towns exist only once founded (E3).
  1. At fixture setup, give `s_frontier_1` to the player clan (data flag `startOwner: 'player'`) and a
     second town `s_frontier_2` to the first bot clan (`startOwner: 'bot'`), with its own road to the
     capital. Both run the same economy and governor; no armies yet. This tests "same rules" from
     the start and gives F3+ an opponent to tune against.
  2. `sim/treasury.js` exports only `debitRyo`. Add `creditRyo(state, clan, amount, reason)` beside it
     in the same style. Make the `capital` settlement's `ryo` use `debitRyo` / `creditRyo` on the
     clan treasury instead of its own number.
Check (pass/fail): spending capital ryo lowers the clan treasury by the same amount; both towns grow
over 500 economy ticks; the bot town's governor issues only commands that get `ok: true`; a
`structuredClone` of `state.frontier` restored into a fresh game runs on identically for 50 ticks.
Done note: "F2.9 owners, bot town and capital link in."
As built: bot town `s_frontier_2` on site S29 belongs to the first bot clan (`world.assignStartOwners`); it gets commands only through the player's path. Capital ryo is now the clan treasury via `creditRyo` in `treasury.js`.

### F2.10. Frontier save check  [SMALL]
Needs: F2.9 and F1.4
Files: `game/tools/test_save.mjs`.
Do: add a case: save at a dawn with a project half done and a shipment in flight (after F3), load,
run 50 economy ticks: equal to a straight run.
Check (pass/fail): the new case passes.
Done note: "F2.10 frontier survives dawn save."
As built: `test_save.mjs` runs with frontier on and a half-done project at the dawn save; the loaded game matches the straight run after 50 economy ticks (about 70 s). Shipments join this check after F3.

**Phase end:** all `test_frontier_*` tests and the regression set pass; Docs keeper commits
"Frontier economy rules"; playtest: none visible yet. can read the console:
in the `dev_frontier` save the F2.4b debug readout shows the towns ticking.

---

## Phase F4: Town panel

Goal: can read a town's report and steer it. (The world map moved to W2, walking to W3, per-area
grids to W3.2 and the town in the world to E5.) It can be built right after F2, using the
fixture towns in the `dev_frontier` save.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/building_panel.js` (first 60 lines).

### F4.1. Mock the town panel  [TIM]
A thread draws one mock image (no browser runs) of the town panel: stocks, pop and housing, jobs,
doing / next / waiting, priority buttons, and a project list with OK buttons, in the atlas style. 
approves or edits.

### F4.2. Frontier in the snapshot  [STRONG]
Needs: F2 done, F4.1
Files: `game/src/sim_snapshot.js`, `game/src/sim_worker_runtime.js`, `game/tools/test_sim_worker.mjs`.
Do: add a `frontier` part to the snapshot: full records for the player's own settlements; for others,
only `{ id, name, owner, region }` if discovered. Roads with state, and only the player's shipments.
Send it at 4 Hz (like the map), not every tick.
Check (pass/fail): the snapshot contains own stock and no rival stock; the packet grows by less than
2 KB for one town; the existing worker test still passes.
Done note: "F4.2 frontier snapshot in."
As built (2026-11-02): the snapshot is filtered per clan at 4 Hz.

### F4.3. Town report helper  [SMALL]
Needs: F4.2
Files: new `game/src/frontier_report.js`, new `game/tools/test_frontier_report.mjs`.
Do: pure function `reportRows(settlementSnapshot)` returning display rows: stock lines with up or
down arrows (from the last value), "Pop 12 / 18", job lines, doing/next/waiting text, and project rows
with `canAuthorize`. No DOM.
Check (pass/fail): given a sample snapshot, rows contain the right numbers and text; waiting
`['food']` gives the text "Waiting for food"; the function does not change its input.
Done note: "F4.3 town report helper in."

### F4.4. Town panel  [SMALL]
Needs: F4.3
Files: new `game/src/frontier_panel.js`, `game/src/command_ui.css` (or a new css), `game/index.html`,
`game/src/main.js` (open/close wiring and the Controls panel rows).
Do: a DOM panel built from `reportRows`, styled like the building panel. Priority buttons and project
OK/cancel buttons send `{ type: 'frontier', action: ... }` commands and show the receipt reason on a
reject. Open it with a free key (check `docs/controls.md`), from the World tab, or by clicking the
town hall in the world. Suggestions show with **Approve** buttons. **Talk to the governor** (
2026-11-02): each town has a governor character at its town hall (reuse a civilian or merchant sheet);
walking up and pressing Space opens a short conversation in the panel's style: a report in his words
("Food is thin, a farm east of the well would help"), then choices like "Take more initiative"
(turns `autoBuild` on), "Ask me before building" (off), "Ease the taxes" / "Squeeze them harder"
(locks a tax level) and "Handle taxes yourself" (auto). The same toggles exist as plain switches in
the panel for use from afar. Add the Space interaction to the Controls panel. Register it with `hud_layout.js` like other panels. Add the key to the
Controls panel. This replaces the F2.4b debug readout.
Check (pass/fail): `test_frontier_report.mjs` still passes; the `.mjs` syntax copy of each changed
file passes `node --check`.
In game: the panel opens, numbers move each second, and priority buttons change the governor's
next project.
Done note: "F4.4 town panel in, key <X> (controls.md line needed)."
As built: key O. The governor chat on Space is deferred to E5, so the panel has a Governor button instead. New commands: `setTownOrder`, and `devRoadState` (dev only). Dev console helpers: `infamy.blockRoad` and `infamy.frontierReport`.

### F4.4b. All-towns overview  [SMALL]
Needs: F4.4
Files: new `game/src/towns_overview.js`, `game/src/frontier_report.js` (add `overviewRows`),
`game/src/sim/frontier/commands.js` (`setTownOrder`), the Controls panel rows in `game/src/main.js`,
`game/tools/test_frontier_report.mjs`.
Do (2026-11-02): one window listing every town you own, one row each, with a status readout of
the important factors: pop / housing, mood with its worst factor, food trend, ryo per day, main
shortage, current project, road state, garrison, and alert icons. Each row has the town's focus
(grow / produce / trade / fortify) and tax setting as inline controls, and the rows form a
**priority list**: drag to reorder; the order (`state.frontier.townOrder[clan]`) decides which town
gets capital supplies, imports and replacement recruits first. Click a row to open that town's panel.
Sort by any column. Free key for the window; add it to the Controls panel.
Check (pass/fail): `overviewRows` gives one row per owned town with the right values from a sample
snapshot; `setTownOrder` with a wrong-owner or incomplete list is rejected; the capital's shipments
go to the top town first in a Node test.
Done note: "F4.4b towns overview in, key <X> (controls.md line needed)."
As built: key Y. "Ryo per day" shows the ryo stock and its trend. Garrison shows "-" until F6. The capital-shipments test waits for F3.

### F4.4c. Town alerts  [SMALL]
Needs: F4.4
Files: `game/src/sim/frontier/world.js` (alert events), `game/src/news_callouts.js`,
`game/tools/test_frontier_world.mjs`.
Do: the sim pushes `state.news` entries for town events: under attack, building destroyed, road
blocked, mood fell below 40, food running out, project finished, suggestion waiting, town grew a tier.
Each event fires once per change (not every tick), with a cooldown per town and kind. Callouts reuse
the existing callout style; clicking one opens the town panel. Urgent ones (attack, destroyed,
blocked) also flash the town's row in the overview.
Check (pass/fail): a sustained shortage fires exactly one alert until it clears and comes back; the
cooldown holds; alerts only go to the owner.
Done note: "F4.4c town alerts in."
As built: new `sim/frontier/alerts.js` with an `alerts` block in `frontier.json`. The "grew a tier" alert waits for F5.

### F4.4d. Town hover on the map  [SMALL]
Needs: F4.4b, W2.4
Files: `game/src/world_map.js`, `game/src/frontier_report.js` (`hoverCard`).
Do: hovering a town on the World map shows a small card: name, owner, pop, mood, food trend, current
project, road state and alerts for your towns; for others only what you've seen (name, owner, rough
size, last seen). Clicking still opens the full panel (own towns only).
Check (pass/fail): `hoverCard` returns the full card for an own town and only seen fields for a
rival town from a sample snapshot.
Done note: "F4.4d town hover cards in."
Open idea, not decided: a "Build" picker in the town panel.

### F4.5. Playtest  [TIM]
In the `dev_frontier` save, open the towns overview, reorder the towns, hover them on the World map, trigger
an alert with the road-block helper, open both fixture towns' panels, switch priorities, authorize a project, and
watch it build in the numbers.

**Phase end:** all tests pass; Docs keeper commits "Town panel"; playtest F4.5.

---

## Phase W3: Walkable world

Goal: the hero walks out of the city gate into the island. Ground loads in chunks around him, and the
sim loads chunks wherever a town or a battle needs them. This is the hardest technical phase: mostly
STRONG.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `docs/frontier_campaign_plan.md` sections "Region streaming
and transitions" and "Navigation, placement and bounded queues" only.

### W3.1. Chunk design and prototype  [STRONG]
Needs: W1 done
Files: write `to_delete/_chk/chunk_design.md`; new `game/tools/proto_chunks.mjs`.
Why: `createNav(blockers, bounds)` in `sim/nav.js` builds one dense grid over the whole map at
0.5-unit cells, and `createVision` in `sim/vision.js` does the same at 1 unit. The island is about
3,500 times the city's area, so one grid cannot cover it. Each place needs its own small grids.
Do: prototype the default design from the research note
([world_streaming.md](world_streaming.md)):
  1. 250 × 250-unit chunks; nav at a coarser cell outside towns (for example 1 unit).
  2. **Hierarchical pathfinding (HPA*):** portals on chunk borders and a small abstract graph over the
     whole island, built from the terrain data alone, so routes don't need far chunks loaded. Long
     paths search the abstract graph, then refine only inside the unit's current chunk. A building
     or wall edit recomputes only that chunk's portals.
  3. **Active chunks:** the sim keeps a chunk loaded only while it has the hero, an army, a raid or a
     battle in it; other chunks sleep. Towns keep running from their records (E5). Cost follows active chunks, never map size.
  4. **Two levels:** far-off armies, shipments and parties move as records on the abstract graph and
     become real entities only near a loaded area or when two hostile records meet.
  5. Saves store only changes (`state.world` records and towns), never chunk geometry.
Measure build time and memory per chunk and for 9, 25 and 50 loaded chunks, and the cost of
building the island-wide portal graph. The design must also
allow **movement layers** (2026-11-01: the hero and crew will pilot a boat around the island):
each chunk can answer path queries for `land` (water blocked) and `water` (land blocked), and sea
chunks around the island load the same way as land chunks. Only `land` is built now.
Check (pass/fail): the prototype builds 9 chunks and finds a path across chunk borders; an
abstract route from the capital to the far west of the island is found without loading the chunks in
between; editing one chunk changes only its portals; the
measurements are in the design note; the city's own grid is untouched.
Done note: "W3.1 chunk design: <scheme>, X ms and Y MB per chunk."

### W3.2. Areas in the sim  [STRONG]
Needs: W3.1
Files: new `game/src/sim/areas.js`, `game/src/sim/game.js`, callers of `sim/nav.js` and
`sim/vision.js`, new `game/tools/test_areas.mjs`.
Do:
  1. `areas.js` keeps the city area (built exactly as today) plus loaded world chunks, each with its
     own bounds, blockers, nav and vision, following the W3.1 design.
  2. Every entity gets `e.area` (default `'city'`). Path, sight, targeting and separation queries use
     the entity's area (and its stitched neighbours in the world). The city and the world never see
     or collide across the gate except through the gate.
  3. The city sits in world coordinates at `world.capital` plus `cityOffset`.
Check (pass/fail): the city nav grid's width and height are identical with and without the world
loaded; a path in the world never visits a city cell; a unit in a chunk is not visible to a city unit;
the full regression set (including `test_port_town.mjs` and `test_vision.mjs`) shows no new failures.
Done note: "W3.2 areas in; city grids unchanged."

### W3.3. Chunk generator  [SMALL]
Needs: W3.2
Files: new `game/src/sim/chunk_gen.js`, new `game/tools/test_chunk_gen.mjs`.
Do: `buildChunk(world, cx, cz, seed)` returns `{ blockers, props, ground }` from the terrain grid:
water and mountain cells become blockers; river cells are blocked except at fords on corridors;
props (trees, rocks, ferns, stumps from `assets/environment/forest_props`) are scattered by biome
with a seed made from the chunk id; no props on corridor, site or node cells.
Check (pass/fail): the same chunk built twice is identical; a water cell always gives a blocker; no
prop lands within 4 units of a corridor; building one chunk takes under the W3.1 target in Node.
Done note: "W3.3 chunk generator in."
Future note, not built (idea, 2026-11-02): forest regrowth. `world.json` keeps the starting forest; cleared cells live in `state.world` as a changes-only list with a stage (stumps, saplings, young, forest) that regrows over days unless built on; `chunk_gen` draws props by stage. See also F5.7.

### W3.4. Drawing the world  [STRONG]
Needs: W3.3
Files: new `game/src/render/world_ground.js`, `game/src/render/view.js`, `game/src/render/texture_cache.js`.
Do: a ground mesh per chunk using the existing `forest_textures` tiles by terrain code, instanced
props, mountains drawn as large painted cutout sprites standing on mountain cells (several overlapping
sprites make a ridge, smaller rock sprites soften the edges; the ground stays flat and the mountain
cells are blockers), chunks loaded in a ring around the camera and disposed beyond it, with bounded caches. Build
chunk geometry in a worker, prefetch chunks in the direction of movement, and reuse pooled meshes;
the sim never waits for graphics. **Night in the wild** (2026-11-02): outside the city, nights
are really dark but readable: a soft night-vision glow around the hero's group keeps the ground and
nearby shapes visible (dim, cool, desaturated), while campfires, camps, towns and lanterns make warm
pools of light that reveal colour and detail and also widen sight (fog) around them. Uses the existing
night shading and lantern lights; the sight bonus near fires is a sim rule in `vision.js` so it is
fair for bots too.
Check (pass/fail): Node test of the pure parts (which chunks to load or drop for a camera position,
cache limits); syntax copies pass.
In game: see W3.7.
Done note: "W3.4 world drawing in."

### W3.4b. Mountain and landmark art  [TIM]
Needs: W3.3
A thread writes image prompts (project rules: own concept, semi-realistic painted look, muted moody
colours, transparent background) for 4 to 6 mountain sprites, 3 rock outcrops, a pass gateway, a
river ford and a lake edge, per biome where it matters (snow, desert, forest). generates them; a
thread cuts them in with the existing cutout tool. Placeholders (scaled boulders) work until then.

### W3.5. City gate and seam  [STRONG]
Needs: W3.4
Files: `game/data/port_town.json` (gate point at the city edge facing the main corridor),
`game/src/sim/game.js`, `game/src/render/view.js`, `game/src/minimap.js`, `game/src/render/fog.js`.
Do: in campaign mode, walking through the gate moves the hero and his group from the city area into
the world chunk at the matching spot, and back. First version uses a one-second fade at the gate (seamless crossing
can come later). While the hero is out, the city runs as today: sector crews defend, bots may raid
(a city lieutenant is a later campaign-rules item). Fog and the minimap switch to world mode outside. In
Classic mode the gate is closed.
Check (pass/fail): Node: the hero crosses out and back with his group; positions line up within 1
unit; Classic mode refuses.
Done note: "W3.5 city gate in."

### W3.6. World walk benchmark  [SMALL]
Needs: W3.5
Files: new `game/tools/profile_world_chunks.mjs`.
Do: a Node script that walks a hero 5,000 units out along the main corridor and reports chunk build
time (average and worst), loaded chunk count and memory.
Check (pass/fail): the script runs and prints the numbers; loaded chunks stay within the W3.1 limit.
Done note: "W3.6 world walk: X ms worst chunk, N loaded, Y MB."
As built (2026-11-02): the island is one more place (`e.place === 'world'`, island coordinates): 250-unit chunks, 1-unit walk grid, island-wide route graph (HPA*) from `world.json`. No geometry worker (a chunk takes about 1 ms). City grids unchanged. Ground by biome uses the city ground textures (forest tiles later), dirt trails on corridors, placeholder props and mountains (scaled boulders) until W3.4b. No fog shading on the island; enemies are hidden outside sight. Minimap clicks are off on the island (view only; W4). Benchmark (5,000-unit walk, 6 crew, bots in the city): chunks average 0.8 ms, worst 9 ms, 12 to 18 active, cache 50, +10 MB heap, sim tick average 2.3 ms.
**Campaign mode** now exists: match option `mode` (`classic` default, `campaign`); campaign skips the season end (F0.4). `dev_frontier` is a campaign save. Top bar and M map read "Campaign · Day N"; in-game saves record the real mode (it was always `classic`).
**City gate (W3.5):** campaign only. Space at the ring by the lantern post where the east trail out of town ends (96,8); the hero plus selected and following crew go out and back with a 1 s fade. Big ring and a G on the minimap; gate art is prompt 13 in the W3.4b art pass. Classic: shut with a notice.
**Playtest fixes:** gate moved to the east trail end; Controls panel page buttons at the top with long sections in columns (`layout_pages.js`); island minimap camera box, zoom and N arrow (the minimap stays turned like the camera). Test-build instant travel: World tab, click empty ground or the Capital, confirm; sim command `travel`, only with the dev frontier flag and campaign; to be replaced by real travel (roads, railway, mounts).
Known follow-ups (with W3.4b art): the hero gets stuck or slides diagonally along blocked areas (mountain edges, 50-unit terrain cells as square blockers); decide how unpassable areas look and feel once the mountain art is in. W4: minimap clicks on the island (look there or send crew). Side finding, not from W3: in Classic too, one tick takes about 1.7 s when `deployment.js` builds a sector walk grid (`shapeDistance`); worth a later performance pass. Regression set passes except `test_crew` line 97 (already failing before).

### W3.7. Playtest  [TIM]
In campaign mode, walk out of the gate, explore for a few minutes, cross a river ford, walk back in.
Watch Firefox memory and frame rate. Check that the ground looks right by biome.


### W3.8. Generate the island art  [SOURCE SET COMPLETE; FOLLOW-UPS OPEN] [TIM]

The original 25-image W3.8 source set has been generated and verified in `assets/environment/island/`.
The approved source prompts and inventory are in `assets/image_prompts.md` under Island art. Follow-up
art from the first walkthrough is tracked separately there; do not treat source generation as completion
of terrain mapping, visual calibration, or runtime integration.

Saved in `assets/environment/island/`:

| Set | Files |
|---|---|
| Cliff pieces, per biome (forest, snow, dry) | `cliff_<biome>_a.png`, `cliff_<biome>_b.png` (straight, south face, runs upper left to lower right), `corner_out_<biome>.png` (V pointing at the viewer), `corner_in_<biome>.png` (notch opening to the viewer), `rim_<biome>.png` (far side, low lip) |
| High-ground textures (top-down, seamless, opaque) | `top_forest.png`, `top_snow.png`, `top_dry.png` |
| Outcrops | `outcrop_moss.png`, `outcrop_snow.png`, `outcrop_dry.png` |
| Landmarks | `pass_gate.png`, `river_ford.png` and `lake_edge.png` (top-down decals), `city_gate.png` |

Checkpoint (2026-11-02): W3.9 baseline cliff/top/outcrop/city-gate assets are imported and mapped from
the blueprint-derived mountain cells; movement/corner handling is implemented and coordinator-reported
checks passed. The tour markers and temporary staged review props have been removed. Twenty-one
follow-up assets (8 numeric lake banks, 4 opposite-bank rims, 9 high-ground variants) are saved and
accepted, but still await mapping/integration. Four snow-lowland textures are now saved:
`ground_snow.png`, `ground_snow_b.png`, `ground_snow_thaw.png`, and `ground_snow_thaw_b.png`.
Coordinator verified all are 1254 × 1254 with opaque alpha 255 (prompts targeted 1024 × 1024).
Large-area seamless continuity still needs review; mild directional grain or patch alignment may show.
Runtime integration remains pending. W3.8/W3.9 visual and biome-ground work remains open.

Check: puts them side by side. They should share the same angle, light and colours, and the trees
should be the same size as the game's pine. Redo any that stand out.

### W3.9. Build the ranges from the pieces and make blocked areas walk smoothly  [BASELINE IMPLEMENTED; VISUAL/INTEGRATION OPEN]

Needs: W3.8 images. Read the whole plan and step_runner_guide.md first, as for every step.

**Status (2026-11-02):** Baseline art import and deterministic placement from blocked terrain cells
are implemented; world-only corner slipping and baseline checks are complete. This does not close the
visual art pass. Follow-up priorities and the walkthrough approvals live in
`docs/frontier_campaign_plan.md`; keep generated art, terrain mapping, and runtime integration as
separate completion checks.

**Why:** in the W3.7 playtest the hero got stuck or slid diagonally along mountains and water.
- `sim/chunk_gen.js` merges blocked 50-unit terrain cells into row-run rectangles, so a range whose
  outline runs diagonally in the world is a staircase of square corners.
- `tryMove` in `sim/game.js` resolves x and z one after the other and stops flush against a box.
- The iso camera turns W/A/S/D into diagonal world moves. Against a staircase edge, one axis is
  blocked and the other slides (diagonal on screen), or the hero catches on a step corner (stuck).

**Camera facts:**
- The camera sits to the south-east at an elevation of atan(0.5); `SCREEN_RIGHT` is (+x, −z).
- A south face (cell edge along x) shows as a line from the upper left to the lower right, facing the
  lower left.
- An east face (edge along z) is the mirror image, so draw it as the flipped cliff piece.
- An outer south-east corner is the bottom point of a V. North and west edges face away and get the
  low rim piece.

**Steps**
1. **Cut the art in.**
   - Single transparent PNGs need no sheet cutting. Copy them to `game/art/props/` (textures to
     `game/art/ground/`) and add their entries to `game/art/cutouts.json` (size and ground anchor).
     Reuse the anchor code in `tools/cut_environment.py`, for example with a small
     `--singles assets/environment/island` mode.
   - ChatGPT's PNGs come out nearly opaque inside (alpha about 250 instead of 255). Snap alpha above
     240 to 255 so the pieces don't show the ground faintly through them.
   - Add `game/data/art.json` entries (scale, foot, solid). Set each scale so the trees in the piece
     match the pine prop (about 5.5 units wide). Measure one tree per image rather than guessing.
2. **Place pieces on the edges of blocked mountain cells** (deterministic, in `sim/chunk_gen.js` as
   chunk data so the sim and drawing agree; drawn in `render/world_ground.js`):
   - For each mountain cell, look at its 4 neighbours. A free south neighbour gets a south cliff piece
     along that edge; a free east neighbour gets a flipped piece. Variant a or b is chosen by a hash of
     the cell.
   - The cell's south-east corner gets `corner_out` when both south and east are free.
   - A concave step (south free here, east blocked, and that east cell's south free) gets `corner_in`.
   - North and west free neighbours get `rim` (flipped for west).
   - The biome comes from the region (forest, snow or dry).
   - Interior mountain cells get the `top_<biome>` ground texture, plus a few full-size pine props on
     forest tops (`world_chunks.json` density).
   - Outcrops go where pieces meet badly (chunk borders, single-cell spurs).
   - Landmarks: draw `pass_gate` only at a walkable pass flanked by mountain cells; stale pass
     metadata without that terrain fit is ignored. Legacy `river_ford` and oversized painted-water
     `lake_edge` emissions are disabled. Integrate resized ford art at actual crossings and the eight
     accepted numeric lake-bank pieces around code-rendered water, aligning the visual shore with
     terrain/collision. `city_gate` replaces the lantern-post marker at `port_town.json` islandGate,
     with the same art on the island side of the gate.
3. **Make the blocked areas walk smoothly** (the stuck/slide fix):
   - a) Blockers stay the cell squares, since the cliff pieces follow cell edges exactly. Make sure
     each run is one clean rectangle per row and that touching runs share edges exactly (no 1e-9
     gaps).
   - b) Add **corner slip** to `tryMove`, for `place === 'world'` only. When a move is stopped by a box
     corner with less than about 0.6 units of overlap, nudge along the other axis so the hero rounds
     the corner. City movement must stay exactly as it is.
   - c) Pressing straight into a wall that runs diagonally on screen should slide the hero along it
     smoothly. That is the one-axis slide working as intended, now that the art shows a wall there.
   - d) The fine walk grid in `sim/areas.js` is built from the same blockers, so crew paths follow
     automatically. Check that crew don't zigzag along the staircase; if they do, smooth with a
     string-pull step like the city's.
   - e) Water and river edges: same corner slip; the lake_edge decal and outcrops soften the look.
4. **New test `tools/test_island_edges.mjs`:**
   - Pick 200 blocked edge points (mountain and water) from several regions.
   - At each point, walk the hero into the edge in all 8 screen directions for 3 s each, then away.
   - Assert that he never ends inside a blocker, that he always gets clear within 1 s when walking
     away, and that pressing diagonally into an edge moves him along it at least half his speed (no
     catching on corners).
   - Check that piece placement is deterministic (the same chunk twice gives the same pieces).
   - Also run test_world_gate, test_areas, test_chunk_gen, test_port_town and the combat regression;
     all must pass unchanged.
   - `profile_world_chunks.mjs` should stay within +20% of the W3.6 numbers (chunks avg 0.8 ms,
     worst 9 ms).
5. **Checkpoint:** playtests with the test-build instant travel (World tab, click and confirm).
   He walks along a forest range, a snow range and a dry range, a river with a ford and a lake shore,
   and goes through the city gate both ways.

**Process:** if a piece's art doesn't line up with its cell edge, fix the anchor in art.json rather
than moving blockers. If the pieces look too repetitive along long ranges, ask before generating
more variants.

### W3.10. Paint the island and fit the walkthrough art  [SMALL]

Needs: W3.9 baseline. Read the whole plan, step_runner_guide.md and **docs/world_painting.md** (the
procedure) first.

**Part A: ground painting by the procedure** (docs/world_painting.md, layers 1 to 8)
1. `src/world_paint.js`: a pure, seeded module shared by the sim and the renderer. It gives the biome
   field (blurred cells, domain warp, edge noise), material weights, grove noise and the stamps
   lookup. `game/data/world_paint.json` holds all numbers, material tables, prop sizes and stamps.
2. Ground (`render/world_ground.js` + the ground shader in `render/shading.js`, island only):
   - the material mosaic per biome with height blend;
   - stochastic tiling (offset and 90° rotation per cell, smooth blend);
   - macro colour drift;
   - at most 8 materials per chunk.

   Import the textures: the forest tiles; the snow lowland set (ground_snow, ground_snow_b, plus the
   thaw pair at snow edges, with seams blended at import); the top B/C/D variants. Snow-code cells
   must use the snow set, not sand/gravel.
3. Trails and banks: corridors with noisy width, a ragged edge and a worn verge; muddy banks on
   rivers.
4. Props (`sim/chunk_gen.js`): the jittered grid, grove and clearing density, trail clearance, edge
   trees, undergrowth near trees, sizes in units, stamps clearing or adding props. Keep blocking props
   as blockers.

**Part B: walkthrough art still open** (the notes in docs/frontier_campaign_plan.md)
5. Replace the old painted lake decals with the 8 numeric bank pieces (lake_edge_1 to 8: N, NE, E,
   SE, S, SW, W, NW) around code-drawn water. Line the bank art and the blockers up with the shore.
6. Place the 4 opposite-bank rims on forest and snow ranges (high ground facing inward).
7. Shrink the ford art by 1 to 2 tiles and fit it at real thin river crossings. Pass gates go only at
   real passes.
8. Not in this step: the dry range waits for the blueprint decision.

**Checks**
- New `tools/test_world_paint.mjs`:
  - each chunk built twice is identical;
  - splat values and props match along every shared chunk border;
  - no prop on corridors, blocked cells, within 3 units of a trail, or in a clearing stamp;
  - density per biome stays within the data ranges.
- test_island_edges, test_world_gate, test_areas, test_chunk_gen, test_port_town and the combat
  regression all pass.
- `profile_world_chunks.mjs` stays within +20% of W3.6.
- Before building the shader, render the mock (`tools/ground_mock.py`) for a snow edge and a meadow
  with a trail, and show it for review.

**Checkpoint:** playtests with test travel (World tab): a forest edge, a snow lowland, a lake
shore, a ford, a pass and a trail across a meadow.

As built (W3.10, 2026-11-03): `src/world_paint.js` (pure, seeded biome field, material weights, thaw band, banks, trails, groves, stamps), `data/world_paint.json` (all numbers, 35 materials), `render/island_ground.js` + `islandGroundMaterial` in `render/shading.js` (texture array, random tiling, height blend, colour drift, code-drawn water), painted props in `sim/chunk_gen.js` when `cfg.paint` is on, lake bank strips, opposite rims, fords only at the 8 ford crossings (`sim/island_art.js`), `tools/import_island_ground.mjs`. Playtest additions already in: city wall line seen from the island, gate stamp and trail, livelier meadows. Over budget: chunk build average 1.9 ms, worst 15 ms (see `world_painting.md` Budgets). `test_crew` still fails as before.

### W3.11. Island follow-up phases (from the W3.10 playtest)

Order = lowest usage first (2026-11-03). Anything that needs new art waits in the art phase (P5). Item numbers in brackets point to [island_playtest_notes_2026-11-02.md](island_playtest_notes_2026-11-02.md).

#### P1 Quick fixes (small, data and tool changes; Sonnet) — DONE 2026-11-03
As built: seamless sand/grass/dry_grass/mud tiles, more trees, shrubs and outcrops, toned-down cliff-foot patch, edge-blended island water texture (`water.jpg`, fixes the crisscross), map grid toggle (# button).
- Sand/grass grid lines: mark the city JPEGs `seamless` and re-run tools/import_island_ground.mjs; check the forest *_tile textures and the water stripes the same way [6d, 9].
- More trees and shrubs in every biome, and random rock outcrops from the existing outcrop_moss/snow/dry art. Forest grove = target; pass, cliffs and dry land first; open biomes stay open. Data in world_paint.json `props`; watch chunk build time [5, 6, 6a, 6d].
- Tone down the dark cracked patch at the cliff foot in the dry mosaic [6].
- World map grid: hidden by default, a toggle (Controls panel entry), fainter lines [2].
- Playtest: also check a real ford (V2-F1 at 9552,1851, by site S08).

#### P2 Maps (UI only) — complete; playtest passed 2026-11-02

approved `docs/images/frontier/p2_maps_mock.png` before implementation and has now playtested P2 successfully.

- [x] World map north-up, aspect-fitted to the real 14,000 × 8,000 island without stretching; 24 px ruler gutter.
- [x] Always-visible 500-unit A–AB / 1–16 labels, exact hovered x/z and square, and own-location marker; grid lines remain an optional, default-hidden overlay.
- [x] HiDPI canvases capped at DPR 2; shared per-world terrain cache with 4× smoothed rendering; overlays/location refresh at 4 Hz.
- [x] North-up island minimap with correctly oriented diamond camera footprint. World map shows the camera footprint only while the hero is on the island.
- [x] Same-place and >60-unit test teleports release stale pan/far-camera/watch state; camera matrices update before footprint raycasts.
- [x] Keep map presentation lightweight while open: update camera projection math, but suspend scene, GPU, prop, and VFX painting. City-map orientation stays camera-oriented.
- [x] Controls panel and `controls.md` updated. Node checks passed: `test_world_map.mjs` (north-up/grid/DPR/cache/pan/zoom/camera quad), `test_camera_tracking.mjs`, `test_map_performance.mjs`, and the reported combat/inventory/business/bot/sim-worker/settings regressions. `test_crew.mjs:97` retains its pre-existing teahouse-vs-street failure.
- [x] the in-game playtest passed 2026-11-02; P2 is complete.

High-resolution note: canvases are DPR-aware and terrain is rendered from a shared 4× smoothed cache, but the underlying geographic grid remains 50-unit cells. Finer minimap terrain detail is a separate future idea; no additional map art or build is approved here.

Process note: suspending map presentation must leave camera projection updates live; keep graphics paused while camera math continues.


#### P3 Edges and water — DONE, accepted (2026-11-03)

- [x] Coast rounding/blending and diagonal-seam removal.
- [x] Water surface/reflection, depth gradient, foam/caustics, inland banks and visual-only rounded ford corners accepted.
- [x] Focused inland-bank, capture and clustering tests pass; old winding assertion failure resolved.
- [ ] Retain documented corner/crossing checks and representative-load performance measurement.
- Current implementation: [water plan](../assets/environment/island/water_surface_plan.json). Obsolete paused checkpoint moved to to_delete/.

#### P4 Coast cliffs and dry range — built 2026-11-03; playtest passed 2026-11-03
- Built: the dry skirt is painted through `world_overrides.json`; `coastCliff` settings line the coast with the cliff art, leaving open areas at Sallow Bay, the east Heron inlet and the Ashen Wash mouth; island ground is capped at 24 materials (`island_ground.js`). Seeded by `tools/seed_world.mjs`.
- Tests: `test_p3_edges` passes (its two coast spots moved to open shore). **Open follow-up:** `test_island_edges` still fails on a river-corner snag at 4200,4275, which predates P4.
- Mark coast cells and line most of the coast with the existing cliff/rim/corner art; keep harbours and landings open [4b].
- Dry-range blueprint: blueprint.py -> seed_world.mjs, sites/routes/passes still validate [dry range].

#### Ground cover clustering — built 2026-11-03 ("clustering is perfect")
- 28 families, half-scale ground props, oddity size/rate tuning, marsh trees, jungle trees unmirrored. Details in the [clustering plan](../assets/environment/island/groundcover_clustering_plan.json); D visual acceptance passed; E current-world performance acceptable provisionally, representative-load measurement open. Prop census tool: `game/tools/prop_census.mjs`.

#### P5 Biome art — integrated; crop repair complete (2026-11-02)

- [x] Prepare reuse audit, proposed densities/sizes, four full basic sheet prompts and 25 individual specifications (23 transparent sprites plus two optional opaque tiles). These individual strings are specifications/fallbacks, not additional generations. See [owner prompt plan](../assets/image_prompts.md#p5-biome-art-plan-only-2026-11-02) and [planning JSON](../assets/environment/island/p5_biome_art_plan.json).
- [x] approved all six basic categories, grouped transparent 3×2 sheets, and all 36 rare oddity concepts grouped into six biome sheet candidates. Reuse overlapping assets before final packing; no duplicate well/shed/shrine generations.
- [x] Generate ten accepted transparent sheets; cut/import all 57 sprites and integrate common replacements and sparse seeded decorative oddities. Repair all cuts with reviewed object regions; accepted repaired previews.
- [x] Record source/crop audit, anchor fix, runtime integration and validation limits in the [owner prompt record](../assets/image_prompts.md#p5-biome-art-plan-only-2026-11-02).
- [x] Import wet v2/dry v1/snow v1 at native 2172 × 724; implement continuous terrain-border ribbons, material/repeat blending, feathering/exclusions and chunk disposal without gameplay/collision changes. [Owner status](../assets/image_prompts.md#coastline-plan-and-wet-trial-2026-11-02), [plan](../assets/environment/island/coastline_art_plan.json), [prompts](../assets/environment/island/coastline_prompts.txt).
- [x] accepted the final water-motion/reflection/inland banks and coastal playtest (2026-11-03).
- [x] Approve eight shoreline orientations and distinct biome material/silhouette families for planning; beach banks and coastal cliffs are separate geometry families. Exact endpoints, land/water sides, corners, connectors and spans await later water design; existing eight lake images do not complete a coast kit.
- [ ] Bridges, lakes, river sources and capital silhouette remain deferred; no copy-ready prompts are approved for them. See the [island playtest notes](island_playtest_notes_2026-11-02.md) for the W3.10 walkthrough handoff.

Completed biome integration (2026-11-03): jungle, regular forest mushrooms/ferns, marsh props/textures, dry-mountain art selection, coverage map and sizing/density/ground processing are saved. [Owner record](../assets/image_prompts.md#jungle-regular-forest-and-marsh-integration-2026-11-03). Final reflection-water pass visually accepted.

#### Later (approved)
- Chunk build and ground-paint speed-up after the main build [8].

**Phase end:** tests pass; Docs keeper commits "Walkable world"; playtest W3.7.

---

## Phase W4: Wilderness content

Goal: the island has things to find: camps, resource nodes and scoutable sites.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/sim/bandits.js` (function list only).

### W4.1. Camp rules  [TIM]
decides: bandit camp strength and respawn (proposed: cleared camps stay cleared for N days,
first clear gives the better reward with a claim record so reloads can't reroll it); ruin and cache
rewards. **Decided (2026-11-01): native villages start neutral and can trade or turn hostile**
(a per-clan relation value that trades raise and attacks lower; hostile below a threshold). Richer
dynamics come later. W4.2 adds the relation record; trading itself waits for F3.
**Resources (updated 2026-11-04; no grind):** small resource spots everywhere plus the 107 nodes
as rich deposits ([Loop 3 design](#loop-3-design-tim-2026-11-04)). A town's workers work spots and
deposits within 600 units; a farther deposit needs a placed **work camp** (drop-off) linked by road
(F5.7), which makes deposits worth fighting over. Pieces never run dry: they go through harvest
stages, slow to a trickle and grow back. **Iron** from ore deposits becomes a 6th resource, used only for rifles, cannons and armory
upgrades (arrives with F6 war; the early economy stays at 5), and the governor fetches it by itself. Not built; armory upgrades launch without iron. Revisit iron in a later phase.
**Camps (decided, 2026-11-02):** bandit camps are weaker near the capital and stronger farther
out; a cleared camp stays clear for 5 days, then may return somewhere nearby; the first clear gives
the better reward with a claim record, so reloads can't reroll it. Ruins and caches are one-time
finds (ryo, an item, or a map reveal). Native villages trade food and goods for special items and
scouts; relation rises with trade, falls with attacks. Fuller natives, set-piece areas and unique
items are Phase W5.

### W4.2. Camps in the world  [SMALL]
Needs: W4.1, W3 done
Files: new `game/src/sim/camps.js`, `game/data/world.json` (camp definitions), new `game/tools/test_camps_world.mjs`.
Do: when a chunk with a camp is loaded in the sim, spawn its units from the existing bandit unit
definitions with `e.camp = <id>`; store `state.world.camps[id] = { cleared, clearedDay, claimed }`;
unloading the chunk despawns the units but keeps the record. Native villages get
`state.world.relations[village][clan]` (start neutral); attacking villagers lowers it, and below the
threshold their units treat that clan as hostile. A first clear writes a claim record and
gives the reward once.
Check (pass/fail): reloading a chunk doesn't respawn a cleared camp before its respawn day; the
first-clear reward is given once, even after save/load and reload.
Done note: "W4.2 world camps in."

### W4.3. Nodes and site markers  [SMALL]
Needs: W3 done
Files: `game/src/render/world_ground.js`, `game/data/art.json` (marker props).
Do: draw resource nodes (stacked logs, stone outcrop, fishing posts) and unclaimed sites (survey
stakes with a small flag) from existing props, so they read at medium zoom.
Check (pass/fail): syntax copies pass; the pure placement helper is tested.
Done note: "W4.3 node and site markers in."

### W4.4. Scouting a site  [SMALL]
Needs: W2.3, W4.3
Files: `game/src/sim/discovery.js`, `game/src/world_map.js`, `game/tools/test_discovery.mjs`.
Do: when the hero scouts a site, compute and store its report: soil, water, defence, nodes within
600 units, distance to the capital by corridor, nearby camps. Show it in the World tab's site box and
as a small popup in the world.
Check (pass/fail): the report numbers match the world data for a test site; an unscouted site shows
no traits in the snapshot.
Done note: "W4.4 site scouting in."

### W4.5. Playtest  [TIM]
Explore, clear a bandit camp, scout three sites and compare them.

**Phase end:** tests pass; Docs keeper commits "Wilderness content"; playtest W4.5.

---

## Phase C: The city in the campaign

Goal (2026-11-02): the city keeps a real job in the campaign instead of a 10-dawn race. It is
the market, the recruiting ground and the seat of Influence, and the existing city operations become
economic warfare that feeds or starves the frontier. A lieutenant runs it while the hero is away.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/sim/bot.js` (rule list and `createBot` only),
`docs/rival_bot_plan.md` (first 40 lines).

### C1. Campaign city rules  [TIM]
confirms or edits: Influence replaces the season score (Renown feeds it; it unlocks town permits,
better import prices, police leniency, elite recruits; it never ends the game); frontier goods sell
through owned businesses (more and bigger businesses = better prices); Shakedowns, Sweeps and
contracts hit the target clan's city income and trade prices; the lieutenant's standing orders and
budget; what winning the campaign means (proposed: top Influence plus key businesses plus a share of
the island; can stay open until the campaign-rules phase).
**Decided (2026-11-05):** Renown stays and is earned exactly as in Classic; it is not converted or spent. Influence = Renown + businesses held per day + frontier trade. Unlocks for now: 2nd and 3rd town permits; cheaper imports (towns buying goods in; takes effect once F3 shipments exist); better export prices (each Influence tier raises what town Markets get per good sold, placeholder +10% per tier in data; Market base price is 1 ryo today). Police leniency is dropped. Elite recruits (enforcer, archer, rifleman) move to the warfare phase (F6). Win condition and campaign length: see [Endgame and campaign length (2026-11-05)](frontier_campaign_plan.md#endgame-and-campaign-length-2026-11-05). The existing C2 and C3 cards are approved as written ("good on all").

### C2. The lieutenant is the bot brain  [STRONG]
Needs: C1, F1
Files: `game/src/sim/bot.js`, new `game/src/sim/lieutenant.js`, `game/data/bots.json`
(`lieutenant` block), new `game/tools/test_lieutenant.mjs`.
Do: the lieutenant is the same bot brain the rival clans use (`createBot`), run for the player's clan
while the hero is outside the city, so he is exactly as competent as the AI by construction.
**Decided (2026-11-02), so the lieutenant isn't overrun:** (1) the same applies to every clan:
rival bosses also leave for the frontier and their cities run on their own lieutenants with the same
rules; (2) all standing orders are on by default, so he plays at full bot strength unless the player
restricts him; (3) every lieutenant gets a **city captain** (new unit type in `units.json`: a tough
crew boss with hero-like but lower stats, using an existing sheet) who leads defence and raids while
the boss is away; (4) campaign pacing in `settings.json` `campaignCity`: a raided business can't be
raided again for N days (placeholder 3), an HQ can be hit but not lost while its boss is away, and
the leader gang-up bounty (`sim/leader.js`) is off in campaign mode. Other changes from a rival bot:
only the rule groups the player's standing orders allow run (`defend`, `retake`, `shakedown`,
`sweep`, `contracts`, `hire`); spending is capped by the player's city budget;
he never sells or abandons businesses, never moves the hero, and never touches frontier towns or
armies. He uses the rival profile's competence settings (2026-12-01, was the match difficulty's). When the hero is back in the city, he
stops (or keeps running defend only, if the player wants).
Check (pass/fail): a Node run with the hero away and orders "defend + retake": he issues only allowed
commands, all accepted; the captain spawns when the boss leaves and stands down when he returns; a
raided business refuses a new raid for the cooldown; an away boss's HQ never changes owner; leader
bounties don't fire in campaign mode; spending never exceeds the budget; with "defend only" he never starts a
Shakedown; an all-bot comparison shows his win rate against a rival bot is close to even.
Done note: "C2 lieutenant in (bot brain with standing orders)."
**Built 2026-11-05 (campaign checkpoint 3), with changes:** C2 lieutenant in (`sim/lieutenant.js`). Every clan (player and bots) gets a lieutenant while its boss is on the island. It sends normal commands tagged `by: 'lieutenant'`, and the sim refuses any outside the standing orders or over the daily budget (300 ryo placeholder). It never moves the boss, never sells and never touches frontier towns. Differences from this card: defend, shakedown, sweep and ambush use the same deployment brain the bots use, plus a **city captain** (`city_captain`, 450 hp, not crew) who appears in the HQ when the boss leaves and stands down when he returns, instead of a full `createBot` run; retake only buys back a business the clan once held that is free again (a business a rival took needs a raid, not built). Campaign pacing: a raided business can't be raided again for 3 days; leader bounties are off in campaign. Not done: the all-bot win-rate comparison and big-event callouts (F4.4c) for log entries. Numbers in `settings.json` `campaignCity`.

### C3. Standing orders in Deployment  [SMALL]
Needs: C2
Files: `game/src/deployment_panel_ui.js`, `game/src/sim/lieutenant.js` (command `lieutenant
{ orders, budget }`), the Controls panel rows in `game/src/main.js`, `game/tools/test_lieutenant.mjs`.
Do: a "While I'm away" section in Deployment: order toggles, a budget slider, and a short log of what
the lieutenant did ("Retook the teahouse", "Shakedown on Kuroda warehouse: +180 ryo"). Big events also
use the F4.4c callouts.
Check (pass/fail): the command validates owner and values; a rejected command changes nothing; the
log keeps the last 20 entries.
Done note: "C3 standing orders panel in (controls.md line needed)."
**Built 2026-11-05 (campaign checkpoint 3):** C3 standing orders panel in (Deployment → While I'm away; controls.md row added).

**Lieutenant orders update (2026-11-06):** standing orders are defend, retake, shakedown, sweep, contracts (ambush), hire, buy, jobs and steal; all on by default, older saves get the new ones switched on.
- Buy (Yakuza, Kuroda): the captain walks to the free business nearest the HQ and buys it; at most one a day, inside the daily budget, always leaving `campaignCity.lieutenant.reserve` (200) ryo. While Buy is on, hiring keeps enough for the cheapest free business plus the reserve.
- Jobs (Shinobi): one contract a day at the shrine (Scout, or Thin out the bandits when a street bandit group no bigger than the squad exists); city crew carry it out; called off after `jobMinutes` (3).
- Steal (Shinobi): one Steal contract a night. Lieutenants never take Sabotage or Knock out the boss.
- The lieutenant never sends follow (regroup) orders to a player clan's units (the hero party stays under the player's control); bots are unaffected. Code: `sim/lieutenant.js`.
- Retake only walks to a lost business he can pay for today.
- The lieutenant's orders reach crew left in the city while the boss is on the island (`crew_orders.js`, `by: 'lieutenant'`, not follow). New crew are not auto-assigned to the Hero group while the boss is away; a bot's recruits don't follow an absent boss.
- Settings: default budget 600 (was 300), `reserve` 200, `jobMinutes` 3.
- Tests: `test_lieutenant_hero.mjs`, `test_lieutenant.mjs`; soak: `game/tools/lieutenant_soak.mjs [weak|average|strong] [days] [seed]`.
- Soak (seed 9, boss away 3 days): weak (0 businesses, 100 ryo) stays frozen, Influence 0 vs rivals 85/226; average (2 businesses, 400 ryo) buys a pawnshop on day 2, loses one by day 4, Influence 70 vs 175/140; strong (6 businesses, 3000 ryo, 7 crew) holds 5, 7,586 ryo, Influence 175 vs 225/238.

Known gaps (lieutenant):
1. A weak city with no income stays frozen and never affords Buy.
2. An average city still falls behind and loses businesses to Kuroda; no pull toward the average.
3. A dead captain is replaced the next tick for free.
4. A hero knocked out on the island wakes at the HQ and the Hero group is left out there.
5. Bandit jobs often time out (bandits move in gangs); a called-off job still uses that day's job.
6. Budget 600 and reserve 200 are placeholders.
7. Lieutenant goal cards wait until the lieutenant is settled.

### C4. Influence  [SMALL]
Needs: C1
Files: new `game/src/sim/influence.js`, `game/src/sim/territory.js` (campaign mode only),
`game/data/settings.json` (`influence` block), new `game/tools/test_influence.mjs`.
Do (updated 2026-11-05): in campaign mode, Influence is a running total per clan = Renown + businesses
held per day + frontier trade volume; Renown itself is unchanged. Unlock thresholds come from data (2nd and 3rd
town permits, import discount, Market export bonus per tier). Classic mode is unchanged.
Check (pass/fail): Classic matches today's season tests exactly; in campaign mode Influence rises
with the listed sources and unlocks fire once per threshold.
Done note: "C4 Influence in (campaign mode)."
**Built 2026-11-05 (campaign checkpoint 2):** C4 Influence in (campaign mode). Influence = Renown + 10 per business held at each dawn + 0.05 per good a town Market sells. Tiers at 400 / 700 / 1100 / 1600: each tier +10% Market export price and -5% import price (imports apply once F3 shipments exist); 700 unlocks the 2nd town permit, 1600 the 3rd. Each tier fires once (news + notice). Classic has no Influence. Bots stay at one town for now. All numbers are placeholders in `settings.json` `influence`. Influence shows in the Land Office window for now (no top-bar readout yet).

**Rival Influence (2026-11-20):** a Shinobi clan's Renown counts at half toward Influence (`settings.json` `influence.shinobiRenownRate`; also applies to a Shinobi player). Renown itself, crew slots and season points are unchanged. Standings show every clan's full Influence.

### C5. City ops hit rival income  [SMALL]
Needs: C4, F3
Files: `game/src/sim/shakedown.js`, `game/src/sim/sweep.js`, `game/src/sim/contracts.js` (one hook
each), `game/src/sim/frontier/logistics.js` (sale price modifier), `game/tools/test_influence.mjs`.
Do: a successful Shakedown, Sweep or sabotage contract on a clan also applies a timed modifier to that
clan's frontier sale prices and import costs (placeholders in data), shown in its alerts. Rewards stay
as they are.
Check (pass/fail): after a Shakedown on a rival, its next frontier sale earns less for the set time;
modifiers never stack past the cap; Classic mode is unaffected.
Done note: "C5 city ops now hit rival frontier income."

### C6. Playtest  [TIM]
Walk out with standing orders "defend + retake", come back after a few days and read the log. Check
Influence unlocks and that a Shakedown on a rival dents their trade.
Test note: city ryo from owned businesses grows without limit and there is little to spend it on.

**Phase end:** tests pass; Docs keeper commits "City in the campaign"; playtest C6.

---

## Phase E: Expedition and founding

Goal (2026-11-01): the campaign begins with founding. You lead your hero, a crew group,
settlers and riflemen into the wilderness, pick a site you like (for looks or for strategy), and
found a town there.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/sim/clans.js` (hire function only).

### E1. Expedition rules  [TIM]
**Decided (2026-11-05; replaces the 2026-11-02 party rules):**
- **Land Office:** the unused `telegraph_office` building in the capital becomes the Land Office. There the player buys a founding permit and hires settlers (moved from HQ). Hired settlers wait inside the HQ and all come along through the island gate. Settlers cost 60 ryo each (placeholder), campaign mode only, and don't count against the crew cap.
- **Permit requirements (player):** placeholders in data: 250 Renown, 8 crew, 3 businesses held (Shinobi: 1,500 ryo instead of businesses); meant as a late-game city unlock on a first playthrough. The founding cost (500 ryo, paid at founding) stays.
- **Party:** the expedition (Choose site and Walk out) takes the hero, the settlers (at least 5 to found) and the standing Hero group (up to 6 crew). Downed, jailed or clinic crew and all other groups stay in the capital under the lieutenant. Bots use the same command; their crew following the boss form the Hero group. While the hero is on the island, the Crew panel shows the Hero group and Settlers; capital crew fold into an "In capital · N" line that opens on click. Code: `sim/game.js` `expedition()`, `sim/frontier/land_office.js` `heroCrew()`, `src/grouped_crew.js`.
- **Leaving the city:** going through the island gate with a permit and settlers in the group opens a **Choose site** menu: open sites with their traits, plus **Walk out** (explore on foot first). Choosing a site places the hero and settlers there; from there they may walk anywhere and found at any buildable spot at least 1,600 units from other towns (B4). The 60 sites are hint spots with known traits; traits are computed for any spot from the terrain. More towns can be founded later, each with a new permit.
- **Camps:** camps never attack towns (already true in `sim/camps.js`; keep it for now). A newly founded town gets a 2-day grace in which camp bandits leave it alone. The site menu warns when a camp is close.
- **Unchanged:** a settler who dies is gone for good; if the hero is knocked out, the hero wakes in the city and the settlers walk home.
**Built 2026-11-05 (campaign checkpoint 1):** Land Office menu, permit, settlers group, Choose site menu, 2-day grace; numbers in `frontier.json` `founding.permit`, `graceDays`, `graceRadius`, `siteMenu`.

### E2. Settler unit  [SMALL]
Needs: E1
Files: `game/data/units.json` (settler type), `game/data/art.json` (reuse a civilian sheet first; any
new character uses the per-model sprite flow), `game/src/hire_menu.js`, new `game/tools/test_settler.mjs`.
Do: a non-fighting settler unit hired at HQ in campaign mode only (moves to the Land Office, E1 2026-11-05). Settlers follow the hero like
crew, flee from fights, and don't count against the crew cap (E1).
Check (pass/fail): hiring a settler costs the set price; settlers can't be hired in Classic mode;
they never attack.
Done note: "E2 settler unit in."

### E3. Found a town  [SMALL]
Needs: E2, F2 done, W4.4
Files: `game/src/sim/frontier/commands.js`, `game/src/sim/frontier/world.js`, new `game/tools/test_founding.mjs`.
Do: action `found { site }` is valid when the hero and at least the E1 number of settlers stand
on a buildable spot at least `founding.minSpacing` (1,600 from B4) units from other towns (bots: within 30 units of an unclaimed
W1 site) in campaign mode. It pays the founding cost, turns the
settlers into the town's first people, creates a settlement record (Shared design shape) with the
spot's traits (computed from terrain), sets the owner, places a tier 1 town hall and queues a stockade project.
Check (pass/fail): a valid found creates exactly one settlement and removes exactly those settler
entities; founding on unbuildable ground, too close to a town, or with too few settlers, is rejected and changes
nothing; a founded town survives save/load.
Done note: "E3 founding in."

### E4. Site traits change output  [SMALL]
Needs: E3
Files: `game/src/sim/frontier/economy.js`, `game/data/frontier.json`, `game/tools/test_frontier_economy.mjs`.
Do: soil scales farm output, resource spots and deposits within range scale timber and stone (updated 2026-11-04: lumber camps and quarries become placed node camps, see Loop 3 design), water
caps the housing per well, and defence gives the stockade a bonus. All factors live in `frontier.json`.
Check (pass/fail): two towns with different traits and identical buildings produce different
amounts in the expected direction; no factor is hard-coded.
Done note: "E4 site traits in."

### E5. The town in the world  [STRONG]
Needs: E3, W3 done
Files: `game/src/sim/areas.js`, `game/src/render/world_ground.js`, `game/src/render/view.js`.
Do: a town's economy runs from its settlement record whether or not its chunks are loaded
(decided 2026-11-02: cost grows with what is active, never with how many towns exist). Its
chunks load in the sim only while the hero, an army or a raid is there, and in render only when the
camera is near. Buildings
are drawn from the town records using existing building cutouts: unbuilt projects as a flat dirt
footprint, frames as the cutout at 50% opacity, finished as normal.
Check (pass/fail): Node: walking away from a town unloads its chunks, and its economy gives the
same numbers after 200 economy ticks as standing in it; walking back reloads the same buildings.
In game: see E7.
Done note: "E5 towns in the world."

### E6. Bot expeditions  [SMALL]
Needs: E3
Files: `game/src/sim/bot.js` (one new rule group), `game/data/bots.json`, new `game/tools/test_bot_founding.mjs`.
Do (updated 2026-11-05): in campaign mode, a bot clan hires settlers and uses the same Choose-site command as the player (it appears at the site, no long walk). Bots start only after the player founds their first town and once they can afford the permit; they have no Renown, crew or business requirement (the player may be holding them down). Fallback: if the player hasn't founded by about day 30 (data), bots go anyway. Site pick: score sites (traits plus distance) plus a seeded random roll per game, and pick among the top few. Clan taste: Kuroda passes and high ground, Yakuza coast and trade, Shinobi forest. A site is claimed when chosen, so no two clans pick the same one; departures are spread a few days apart. Same commands as the player; respects difficulty settings.
Check (pass/fail): an all-bot Node run founds one bot town by the set day; the bot never issues a
rejected `found`; no two clans claim the same site.
Done note: "E6 bot expeditions in."
**Built 2026-11-05 (campaign checkpoint 1):** E6 bot expeditions in (`sim/frontier/bot_expedition.js`, `test_bot_founding.mjs`; numbers in `frontier.json` `founding.bots`). After founding, the bot boss stays at its new town (C2: lieutenants run the city; built in checkpoint 3).

### E6b. Remove the test starter towns from real games  [SMALL]
Needs: E6, L3.1
Note (2026-11-04): the test starter towns stay until E6 bot expeditions are complete, then this card removes them.
Files: `game/data/frontier.json` (`settlements`, `roads`), new `game/tools/fixtures/frontier_fixture.json`,
the frontier tests that load `frontier.json` (about 16 in `game/tools/`; grep first), `game/tools/make_dev_save.mjs`.
Do:
  1. Move the fixture towns `s_frontier_1` ("First Frontier") and `s_frontier_2`, and the
     fixture roads `r1`/`r2`, into `frontier_fixture.json`. Tests merge it over `frontier.json`
     with a small `withFixture(data)` helper. No test assertion changes.
  2. A real campaign then starts with only the capital, and towns come from founding. Rival towns now come from E6 bot expeditions.
  3. `dev_frontier` keeps working: it founds its town through the normal `found` command.
Check (pass/fail): every frontier test passes unchanged with the fixture; a fresh campaign game has
exactly one settlement (the capital); `make_dev_save.mjs` rebuilds `dev_frontier` with a founded town.
Done note: "E6b test starter towns removed from real games."
**Built 2026-11-05 (campaign checkpoint 1), with a change:** E6b test starter towns removed from real games. Instead of a separate fixture file, the fixture towns stay in `frontier.json` flagged `"fixture": true` and are dropped when the game passes `fixtureTowns: false` (`main.js`); tests unchanged. `dev_frontier` keeps the fixture towns and now holds a permit.

### E7. Playtest  [TIM]
Hire settlers, pick a site, walk the expedition there (fighting off bandits on the way), found the
town, and watch it start building. Check the bot founds its own town.

**Phase end:** tests pass; Docs keeper commits "Expedition and founding"; playtest E7.

---

## Phase F3: Roads and shipments

**Revised (2026-11-07): rails replace world roads.** Roads exist only inside towns. No road-cart fallback: with no line, or a blasted line, nothing ships and nothing is bought. Armies march over open land. The horse road bonus applies on town roads only. Shipments follow the [rail shipments rules](frontier_campaign_plan.md#rail-shipments-rules-rail-step-5). C5 waits on rail shipments. The F3.x steps below are superseded where they describe world roads and carts.

Goal: goods really travel between the capital and the frontier town, and a blocked road stops them
without losing anything. All SMALL. In the campaign a road is a construction project along a
route the player picks between two settlements (or a settlement and the capital, or a junction on
another road), so roads form a branching network. A route planner suggests the cheapest path over
the W1 terrain grid (works without loading chunks, using the W3.1 route graph) and the player can
drag it through other points; its length and terrain set the cost. Building it costs timber, workers and 2 ryo per unit of length (placeholders in
`frontier.json`; a 540-unit road is about 1,100 ryo and a few days). Tests use the fixture road.
**Decided (2026-11-02): roads must never become the whole game or a constant chore.** Every
cart travels with an escort that beats bandits and random trouble except in rare cases; enemy clans
can raid roads (F6), but raids are capped and spaced out (F3.6).

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02).

### F3.1. Road graph and connection state  [SMALL]
Needs: E done (F2 for the rules; fixture road in tests)
Files: new `game/src/sim/frontier/logistics.js`, new `game/tools/test_frontier_logistics.mjs`.
Do: `createLogistics({ state, data, world })` with `route(from, to)` (shortest path over links by
travel time). Each link has `mode: 'road'` now; `'rail'` and `'sea'` come later with their own speeds,
so nothing assumes every link is a road. Also add `setBlocked(road, at, by)` / `clearBlocked(road)`. A road is `threatened` when a
hostile is within 100 units of it, `blocked` when occupied. Until armies exist (F6), only Node tests set these.
Check (pass/fail): route finds the one road; with that road blocked, route returns null; with two
roads, blocking one reroutes in-flight and new shipments over the other; state
changes push one `state.news` entry `{ kind: 'roadBlocked', road, at, affects: [...] }` per change,
not one per tick.
Done note: "F3.1 roads and connection state in."

### F3.2. Shipments  [SMALL]
Needs: F3.1
Files: `game/src/sim/frontier/logistics.js`, `game/tools/test_frontier_logistics.mjs`.
Do:
  1. `send(owner, from, to, cargo)`: take the cargo from the source stock at departure (ledger
     reason `'ship out'`), create a shipment record.
  2. Each sim tick, `progress += speed × DT` while the road is not blocked; while blocked,
     `state = 'waiting'` and no progress.
  3. On arrival, credit the destination (reason `'ship in'`), mark delivered, keep the record for
     one economy tick, then remove it.
Check (pass/fail): conservation including in-flight cargo at every tick; a shipment on a blocked
road never delivers until cleared; save mid-route and load, then it arrives on the same tick as a
straight run.
Done note: "F3.2 shipments in."

### F3.3. Governor trade  [SMALL]
Needs: F3.2
Files: `game/src/sim/frontier/governor.js`, `game/tools/test_frontier_governor.mjs`.
Do: in `review`, if priority is `trade` or a stock is above 3× its need, send the surplus of goods,
timber or stone to the capital; when it arrives the capital sells it for ryo at the F0.2 prices
(ledger reason `'sold'`, treasury credited). If the town is short of a resource the capital has,
send it out. Never more than 2 shipments in flight per settlement.
Check (pass/fail): surplus goods become treasury ryo only after delivery; no more than 2 shipments
in flight; nothing is sent while the road is blocked.
Done note: "F3.3 governor trade in."

### F3.4. Isolation rules  [SMALL]
Needs: F3.3
Files: `game/src/sim/frontier/economy.js`, `game/tools/test_frontier_economy.mjs`.
Do: while a settlement has no working road to the capital, imports stop, and projects whose cost
needs an import wait with `'blocked road'` in `waiting`. Local food, jobs and buildings keep working.
No pop loss, no ownership change.
Check (pass/fail): block the road for 300 economy ticks: pop never drops, owner unchanged, local
farm output continues, an import-dependent project waits and resumes after clearing.
Done note: "F3.4 isolation rules in."

### F3.5. Carts on the road  [SMALL]
Needs: F3.2, W3.4
Files: `game/src/render/world_ground.js` (or a new `game/src/render/carts.js`), `game/data/art.json`.
Do: a shipment within view of the camera is drawn as an ox cart with two escorts moving along the
road at its `progress`; out of view it stays a record only. Placeholder art (a box cart) until the
A1 ox-and-cart art exists. Render only: reads the snapshot, never writes.
Check (pass/fail): `.mjs` syntax copy passes; the draw code only reads snapshot data.
In game: a cart rolls along the road from the town to the city gate.
Done note: "F3.5 carts drawn on roads."

### F3.6. Escorts and road raids  [SMALL]
Needs: F3.2, W4.2
Files: `game/src/sim/frontier/logistics.js`, `game/data/frontier.json` (`roadRaids` block),
`game/tools/test_frontier_logistics.mjs`.
Do: every shipment has an escort (cost built into the shipment, no unit to manage). When it passes
within 100 units of a bandit camp, the escort wins automatically except with a small chance
(placeholder 3%, lower on roads you've cleared). On a loss, part of the cargo (placeholder up to
25%) is lost and the rest arrives late; never the whole shipment. Enemy clan raids (F6) use the
same caps. Anti-chore caps, all in data: at most one raid per road per 2 days, at most one loss
per shipment, and an alert ("Bandits took 12 timber on the Kiso road") instead of anything to
manage. The governor keeps sending; you never have to reroute by hand.
Check (pass/fail): with the seeded chance forced to 0, nothing is ever lost; with a loss forced, the
cargo lost is at most the cap, the rest is conserved and delivered; a second raid on the same road
within the cooldown never happens; Classic mode is unaffected.
Done note: "F3.6 escorts and road raids in."

### F3.7. Plan a road on the World map  [SMALL]
Needs: F3.1, W2.4
Files: `game/src/world_map.js`, `game/src/sim/frontier/logistics.js` (dry-run `planRoad { from, to,
via }` returning path, length and cost, changing nothing), the Controls panel rows in `game/src/main.js`.
Do: in the World tab, pick a town, choose "Plan road", click a destination (town, capital or a point on
an existing road); the suggested cheapest route shows with its cost; drag to add a via point; confirm
queues the road project.
Check (pass/fail): the dry run changes no state; the same from/to/via always gives the same path; a
route through mountains away from a pass is refused with a reason.
Done note: "F3.7 road planning on the World map (controls.md line needed)."

**Phase end:** frontier tests and regression set pass; Docs keeper commits "Frontier roads and
shipments"; playtest: watch a cart reach the city and the ryo arrive.

---

## Phase F5: Build your town

Goal: the player zones land (housing, farm, work), places buildings, roads, walls and gates, and the
governor fills what the player leaves. Design: [Loop 3 design](#loop-3-design-tim-2026-11-04) (2026-11-04);
Loop 3 builds the first slice: cards L3.1–L3.8 replace the F5.1–F5.4 detail for that loop (2026-11-04); F5.1–F5.4 below stay as the outline for the later deepen pass. Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: `game/src/input.js` (pointer handlers only).

### F5.1. Town grid and clearing  [SMALL]
Needs: E done
Files: `game/src/sim/frontier/construction.js`, `game/src/sim/frontier/town_layout.js`,
`game/tools/test_frontier_grid.mjs`.
Do (updated 2026-11-04): the grid comes from the settlement record, centred on the town hall
(players found anywhere, so not from `world.json` sites). 1 cell = 1 small building; big buildings
take 2 × 2. The grid covers the 600-unit work range, with a pretty big core for housing and work
zones that grows with the town hall tier. It replaces the spiral slots. Each cell has `stage`
overgrown → cleared → built (decided, 2026-11-02: no chore). Workers clear any zoned or placed
cell by themselves; a `clear { cells }` command also lets the player clear ahead (cost: workers and
time only, from data), ledgered as work, not resources. Store the grid as plain data in
`settlement.grid`.
Check (pass/fail): a cell goes through the three stages in order and never skips; a zoned overgrown
cell gets cleared without a `clear` command; the grid survives save/load; clearing uses only
assigned workers.
Done note: "F5.1 town grid and clearing in."

### F5.2. Roads, walls, gates and the trap check  [SMALL]
Needs: F5.1
Files: `game/src/sim/frontier/construction.js`, `game/tools/test_frontier_grid.mjs`.
Do: `place { kind: 'road' | 'wall' | 'gate', cells }` on cleared cells. A town can have several
gates (decided, 2026-11-02): each world road (F3) enters at a gate on the site edge, and many
roads can join the town. Before accepting, flood-fill from the gates over road and open cells:
reject with reason `'would trap'` if any zoned or built cell would lose a path to every gate. (Faster check 2026-11-22, same answers: see Camp card Move extras and tired camps.) Gates
count as passable. A market or storehouse only ships goods (F3.3) if it has a road path to a gate
whose world road reaches the buyer.
Check (pass/fail): a wall ring with no gate is rejected; the same ring with a gate is accepted; a
storehouse cut off from the gates stops shipping and resumes when reconnected; a road
cut that strands a house is rejected; rejections change nothing.
Done note: "F5.2 placement rules in."

### F5.3. Zones, health and growth  [STRONG]
Needs: F5.2
Files: `game/src/sim/frontier/construction.js`, `game/src/sim/frontier/economy.js`,
`game/src/sim/frontier/governor.js`, `game/data/frontier.json`, `game/tools/test_frontier_grid.mjs`.
Do (updated 2026-11-04): `zone { cells, kind: 'housing' | 'farm' | 'work' }` (more kinds
later). Zone output = painted cells × zone level × zone health; buildings inside a zone are its look,
not separate rules. Health = needs met (food, workers, road access). Healthy zones grow; housing grows
in stages (hut → house → bigger house). A zone short of needs for N economy ticks is abandoned (empty,
no output) and recovers when needs return; nothing is destroyed. Zone cells grow only within a few
cells of a town road (`waiting` "needs road"). Farm cells become crop fields with a farmhouse every
few cells. Commercial and military buildings are placed, not zoned (F5.4, F6 war). The governor zones
and places only what the player hasn't, and never repaints the player's cells. Rules in the sim,
numbers in `frontier.json`, same commands for players, bots and governors.
Check (pass/fail): zoned cells next to a road grow; cells away from roads stay empty with "needs road";
a starved zone abandons and recovers; the governor never overwrites a player cell; economy invariants
hold; no number is hard-coded outside `frontier.json`.
Done note: "F5.3 zones and growth in."

~~F5.3b Planning matters (desirability)~~ Removed (2026-11-04): folded into zone health (F5.3).

### F5.4. Build bar and placement  [STRONG]
Needs: F5.3
Files: new `game/src/frontier_build_ui.js`, `game/src/input.js`, `game/src/render/view.js`, the
Controls panel source.
Do (updated 2026-11-04): a build bar in the town panel with roads, walls, gates, zone brushes
(housing, farm, work), an eraser, and the placed buildings (town hall upgrades, storehouse, node
camps, stockade, and buildings with menus). Click-drag rectangles with a ghost coloured green
(allowed) or red (with the reject reason, asked of the sim through a dry-run action that returns a
receipt and changes nothing). Buildable ground only, not road or water. Right click or Escape
cancels. The zone tint shows only while the bar is open, plus a zone health overlay. Clicking a
building shows a tooltip (what it is, its zone, its state, the zone's state); placed buildings open
their own menu. Player RTS control of workers (select, right-click a spot) comes with this step.
Mock first; approves before building. All new keys and clicks go in the Controls panel.
Check (pass/fail): the dry-run action is covered in `test_frontier_grid.mjs` (no state change);
syntax copies pass.
Done note: "F5.4 build bar in (controls.md lines needed)."

### F5.5. Building art list  [TIM]
A SMALL thread lists which existing building cutouts can stand in for each building type (every
zone look per stage in F5.3, each placed building, plus gates, walls and the stockade) and which have none. decides whether to make new art
(image prompts follow the project rules). New art never blocks the rules; placeholders are fine.

### F5.7. Work camps and farmsteads  [SMALL]
Needs: F5.3, F3.1
Files: `game/src/sim/frontier/construction.js`, `game/src/sim/frontier/economy.js`,
`game/data/frontier.json`, `game/tools/test_frontier_economy.mjs`.
Do (updated 2026-11-04): `place { kind: 'workcamp', node }` puts a drop-off by a deposit or
spot outside every town's 600-unit range, linked to a town by a road; workers shuttle to it and its
stock ships to that town like a shipment (F3.2). A **farmstead camp** does the same for farms beyond
600 units. The governor staffs both from the town's workers. Pieces slow to a trickle but never hit
zero, and grow back (rates in data).
Check (pass/fail): a work camp without a road link is refused; its output arrives at the linked town;
a deposit's yield never reaches zero; an unlinked camp stops shipping and resumes when relinked.
Done note: "F5.7 work camps in."

### F5.6. Playtest  [TIM]
Clear a patch, lay a road from the gate, zone houses and a workshop, wall it with a gate, try to wall
yourself in (should refuse), watch it fill and grow.

**Phase end:** tests pass; Docs keeper commits "Frontier town building"; playtest F5.6.

---

## Phase F6: War (planned, not built)

Replaces the earlier F6 armies/road battles and F7 sieges cards. Numbers are placeholders in `game/data/frontier.json` (or a new `war` block). Nothing here is built.

### Overview

A war is a classic RTS match fought around one enemy town. The hero plants a war camp banner outside it (planting the banner is the declaration), and builds a camp: workers gather, buildings go up, troops are trained in queues, and the army attacks the town's forces and buildings. The defender fights back with the same rules from inside the town. All rules live in `game/src/sim` and run the same whether watched or not; players and bots use the same commands.

- **War length target:** a Camp war about 25 min, an average town 30–45 min, a fully built-up Town 45–60 min. Placeholder numbers are scaled to this.

### F6 phase 1: Declaring war

- **War area:** a circle of radius 900 around the target town's town hall. One town per war. Towns are founded at least 1600 apart (`founding.minSpacing`), so a war circle never reaches a neighbouring town's 600 build ring.
- **Wars at once:** one war per town at a time; no limit on how many wars a clan runs at once. The hero may leave a war and start another; the bot general runs the camp he left.
- **Declaring:** free. Planting the war camp banner is the declaration; there is no separate "Declare war" click. Only the hero can plant it, inside the war circle.
- **Rail lines and trains:** always attackable by anyone (outlaw acts: robbery, blasting a line), war or not. War gates armies, the camp and attacks on the town.
- A clan castle cannot be targeted until the attacker holds 4 of 6 zones with one next to the castle (Phase Z, planned).

### F6 phase 2: The war camp banner

- **Placement:** buildable ground between the target's build ring + 150 and ring + 300:
  - Camp (tier 1, ring 150): 300–450 from the hall
  - Village (tier 2, ring 300): 450–600
  - Town (tier 3, ring 600): 750–900
- **The camp is a mini town without zone painting:** placed buildings only.
- **Bringing troops:** only the hero and his crew come as the vanguard; every other troop is trained at the new camp. Open, possible later add-on: a standing army that survives a war and follows the hero (troops could ride the train to the own town nearest the target via "All aboard", then march).
- **Starting camp:** a camp hall (trains workers, workers' drop-off), 8 workers (data), and the timber and stone the hero brought. No starting ryo: the chest is what the hero brought (below).
- **Hero brings the war chest:** before setting out, the player fills the chest from the pot the hero stands in (Clan treasury in the city, a town's coffers in that town; typeable box). The hero carries it, and it becomes the camp's war chest when the banner is planted. Taking it all leaves that town's coffers empty for its own defence; the fill box shows what the pot keeps (e.g. "Ōhama keeps 50"), red when below a basic defence. The camp station is optional: a war runs fine without one, on what the hero brought. More ryo mid-war needs a rail line: a camp station building where a line from the clan's network ends; once linked, the treasury and town-coffer boxes send ryo by train (existing shipments). The line can be attacked like any line. If the attacker wins, it stays (useful if the town was captured; otherwise left or torn up for some materials back). The camp station counts on the camp's morale bar like its military buildings, and must be destroyed before the defender can channel; so does the spur's track inside the war circle, split into a few sections. When the camp falls, the rest of the spur is wrecked automatically; the spur gives no spoils. When the attacker wins: on capture the spur becomes a normal line to the captured town (if it has a station); on sack or burn it is torn up, half its rail cost back to the town it ran to.

- **Camp supply line in war:** track outside the war circle can be blasted like any line (existing dynamite rule: closed 1 day, then 4-day cooldown). To cut the camp off, the defender destroys the camp station and a few marked rail sections inside the war circle (count in data). During a war these show red on the map (hover: "Camp supply line: destroy to cut the camp off") and are listed on the camp's morale bar (e.g. "Rail section 2 of 3 destroyed −5"). When the last one falls a notice says the camp is cut off from the rail network; the whole spur is removed when the camp falls. When the camp falls, its war chest and its timber and stone stock go to the defender; the spur gives nothing.
### F6 phase 3: Camp economy

- Camp workers gather timber and stone from nodes inside the war circle and drop them at the camp hall or a camp lumber/stone camp.
- **Materials pay for camp buildings.** **Troops are paid in ryo from the camp's war chest.**
- **Three ryo pots, each with its own name and look:**
  - **Clan treasury:** the city's ryo (HUD gold badge, `game/src/ryo_badge.js`); the capital's ryo mirrors it.
  - **Town coffers:** each frontier town's own ryo (town panel, chest icon).
  - **War chest:** one per camp; pays troops. Starts with what the hero brought; topped up from the clan treasury and town coffers (a per-town spare-ryo setting) by train once a camp station is linked. The camp panel lists its sources, e.g. "Treasury 800 · Ōhama coffers 200 (on the train)". Treasury ryo reaches it as a ryo order by train (step 8e-1).
- **Treasury-only purchase: foreign mercenaries.** Pistolmen hired at the port with Clan treasury ryo (not the war chest), a few per war (cap in data). They are an elite unit for every clan: expensive, no army kit, full visual effects. Ability "Six-shot volley" (auto plus smart casting): six quick revolver shots into one chosen target at short range, then a long reload. No random targeting. They use the foreign visitor (gunslinger) body with the existing revolver item and need a set of Mixamo pistol clips.
- **HUD badge shows the local pot by hero location:** in the city, Clan treasury; inside an own town's ring, "<Town> coffers"; inside a war circle, War chest (red-banner badge). Hovering lists all three.
- Number inputs (amounts sent to the war chest, queue counts) are typeable boxes; +/- buttons only as an extra.

### F6 phase 4: Camp buildings and training

- **Camp buildings and unlocks** (all in the first build):
  - Start: camp hall, barracks, supply tents (each raises the troop cap), lumber and stone camps, palisade and gate, watchtower (sight; shoots on its own; detects hidden units).
  - After a barracks: rifle range, field clinic (heals troops at the camp).
  - After a barracks and a rifle range: clan hall (first clan special).
  - After the camp hall upgrade (materials + ryo + build time): stables (cavalry), foundry (siege weapons, Gatling), armory (blade and rifle upgrades).
  - After the clan hall and the camp hall upgrade: the second-special building (kennel, hidden dojo; the Gatling uses the foundry).
  - The defender's town uses the same tree; a war upgrade bought at the town hall (same upgrade and price as the camp hall upgrade, any town tier) unlocks it.
- **Training:** each building has its own queue with a typeable count. Troop costs about 60–120 ryo each (placeholder).
- The defender builds the same military buildings inside the town (see Phase 6).

#### Troop roster

- **Shared by every clan:** grunt (sword), brutes, enforcers, archers, riflemen, sword riders, mounted pikemen.
- **Enforcers:** a plain heavy melee unit every clan has, with no taunt or other ability in war. Shinobi use the Masked bodyguard look and Kuroda the shield guard look (both lose their city taunts in war). The Yakuza plain enforcer uses the Irezumi body. All plain enforcers wear the army kit. The Irezumi enforcer special keeps its taunt and its own look (no army kit).
- **Grunts by clan:** Yakuza grunt is the city swordsman body, Kuroda grunt the Kuroda spearman (spear in place of sword, same grunt stats), Shinobi grunt the city ninja; all wear the army kit.
- **Spearmen for everyone (open):** every clan gets both a sword grunt and a spearman, with Kuroda getting swordsmen too. Bodies and the sword vs spear difference are open. A Shinobi spearman can be the ninja grunt body with the existing spear item baked in at export (the Kuroda spearman is already the swordsman body plus the spear).
- **Clan bonuses:** numbers-only bonuses on the shared roster (for example Shinobi archers cheaper and riflemen pricier; Kuroda the rifle clan). Values to set in data.
- **War stats:** each unit type has a separate war stat block in data (health, damage, speed, attack rate) tuned for large battles. Every unit inside a war circle uses it, crew included. City fights keep their current numbers. In war mode no floating damage numbers or crit pop-ups are shown for any unit. Ordinary troops get lighter hit effects so 50-unit fights stay readable and cheap to run. Heroes and clan special units keep their full visual effects (glows, trails, ability effects). Health bars still show. Nameplates use the existing nameplate toggle.
- **Hero and hero crew in war:** the hero's crew come along as an elite squad. The hero keeps all abilities. The hero and crew get war blocks too; ability damage values are retuned in the war block, ability durations stay as they are. A unit switches blocks when it enters or leaves a war circle, keeping its health as a percentage. War blocks start as multipliers on each type's city numbers (health, damage, ability damage); the hero's crew get larger multipliers than plain troops; any type can get exact values later. The hero's crew count toward the camp's troop cap and heal at the field clinic like troops. Outside a war they also heal at a frontier town's infirmary. The hero follows the same healing and respawn rules, whatever knocked him out (war troops, roving bandits or enemy crew). Knocked-out crew and hero respawn at the camp hall during a war (the camp hall always stands while the war lasts, since losing it loses the war), and otherwise at their nearest own town hall, the way they respawn at the HQ in the city, or at the city HQ if they own no town.
- **Archers and riflemen:** similar damage per second. Archers fire faster at shorter range; riflemen fire slower, hit harder and reach farther. Archers have no arcing shot or other special trick.
- **Yakuza Yumi archer:** stays a separate Yakuza-only unit beside the shared army archer, keeping its slowing (hamstring) arrow and its own look (no army kit). The shared army archer has a plain shot and wears the army kit. Handled like the Teppō beside army riflemen: trained at the clan hall, no army kit, keeps its effects. The slowing arrow is an ability: auto by default and castable through smart casting. The Yumi archer deals more damage than the regular archer.
- **Army riflemen:** plain auto attack only. Aimed Shot belongs only to the Kuroda Teppō rifleman.
- **Clan special unlocks:** clan specials are expensive. The first special unlocks earlier; the second special needs its own matching building: Gatling crew needs the foundry, dog handler a kennel, kunoichi a hidden dojo (names and requirements open). Kuroda also field plain army riflemen and archers, so clan specials stand apart by look: specials do not wear the army kit (they keep their own full look) and keep their glows and effects in war mode.
- **Cavalry:** normal units with their own speed, health, damage and cost in data, fighting from the saddle. No charge bonus or counter rules. (Today `sim/mounts.js` dismounts on a hit or attack order; cavalry need their own rule.)

#### Clan special units (trained at the clan hall)

| Clan | First special (exists) | Second special (new) | Siege weapon |
|---|---|---|---|
| Shinobi | Geisha (charm) | Kunoichi | Horokubiya fire-bomb throwers |
| Kuroda | Teppō rifleman (Aimed Shot) | Gatling gun crew | Field cannon (Armstrong-style breech-loader) |
| Yakuza | Irezumi enforcer (taunt) | Dog handler | Wooden cannon (mokuhō) |

- **Kunoichi:** war stealth "hidden until she acts": invisible to enemies at any distance; attacking, being hit or casting reveals her for a few seconds. Only the kunoichi has this. Melee auto attack. **Ambush strike** (passive): her first hit from hiding deals heavy bonus damage and gives her a short buff (faster, harder attacks for a few seconds). **Vanish** (passive, cooldown): when she runs away (stops attacking and moves off, e.g. on a move order) she drops straight back into hiding, even with enemies near, ready to ambush again. No buttons: she runs around hidden and strikes on her own or where she is ordered. High damage, low health (fragile once revealed). Her loop is hide, strike, vanish, strike. No Assassinate (that stays the ninja hero's). Best around battles: scouting, hit-and-run on gun lines and siege crews, worker raids, at night. No unit cap at first; add one only if playtests need it.
- **Gatling gun crew:** a wheeled gun with 2 crew. Slow; must set up before firing; fires a cone that shreds packed troops; weak up close. Reworked 2026-11-21: setup/pack and Hold aim are replaced. The gun moves freely, spins up for 1 s with a cast bar, then fires 5 s bursts; a normal spin-up cancels if every enemy leaves range. Unload (Shift + key): 1.5x damage for 5 s at the clicked spot, 20 s cooldown, auto at 3+ enemies in the cone, always fires at the clicked spot. Range stays 13.
- **Dog handler:** one normal unit with a club auto attack. Ability "Loose the dogs": 2–3 dog sprites run straight at the target like a projectile (no pathfinding, not selectable, cannot be attacked), bite (brief knockdown and damage), then vanish in a small dust puff. Cooldown 30–45 s. Auto: targets the nearest ranged or fleeing enemy. Passive: detects hidden units within a radius.
- **Fire-bomb throwers:** low health; auto attack is a weak knife. Their special is the fire bomb (auto plus smart casting): a channel, then a thrown bomb that sets a fire on a building or deals devastating splash damage to units. A fire marker shows on the ground where it will land during the channel. Long cooldown. Bombs stack. Bomb range is shorter than archers' and riflemen's. Strong against anything wooden; the town hall and castle keep resist it. No siege unit cap: siege is balanced by cost and strength.

#### Abilities: auto plus smart casting

- Special abilities fire automatically by default and can also be cast on click.
- **Smart casting:** with a group selected, the action bar shows a button per special ability in the group. Key or click, then target: the nearest ready unit of that type casts; the others stay on auto. The button shows how many are ready and the cooldown (e.g. "Charm 1 of 2 ready").
- New and changed controls go in the Controls panel.

#### Stealth detection

- Yakuza dog handler: detects hidden units within a radius.
- Kuroda Teppō rifleman: passive short-radius detection.
- Watchtowers (every clan): detect hidden units in range.

#### Shinobi stealth on the frontier

`sim/stealth.js` today covers the city only (lanterns, rooms, day and night). The frontier gets its own rules:
- **Open ground:** by day ninjas are seen from farther than in city streets; trees and tall grass (cover) shorten the range.
- **Night:** the dark range applies; any light counts as lit ground: town lanterns, camp fires, the war camp and other frontier lights.
- **Horses:** riding reveals a ninja.
- **War circle:** inside a war circle only the kunoichi is hidden (her "hidden until she acts" rule). Ninja grunts and the ninja leader are visible there, and keep frontier stealth everywhere else.
- **Ninja hero in war:** his Smoke Bomb makes him invisible, and he stays invisible when he walks out of the smoke, for about 6 s (the smoke's duration) or until he attacks. While hidden by his smoke, Assassinate is ready at once (no 3 s wait), inside or outside the smoke; real stealth still needs the 3 s. The same rule applies in the city too, replacing today's "smoke doesn't count" rule (the Shinobi bot's smoke and Assassinate use needs updating with it).

### F6 phase 5: The assault

- Troops use the existing crew controls: box select, right-click move and attack, groups.
- **Structures:** buildings, walls and gates have health. Infantry damage them slowly, siege weapons fast. A broken wall section becomes a passable gap; a destroyed building becomes a ruin.
- **Watchtowers** shoot on their own.
- **Attacking buildings:** every unit can hit buildings: infantry slowly, ranged units barely, siege fast.
- **Torching:** grunts, spearmen, and the hero and crew when melee, can torch. The unit runs up and channels (about 3–5 s, data). Plain hits do not interrupt it; death does, and so does any ability that staggers, stuns, knocks down, charms or taunts (Aimed Shot counts). Riders, ranged units, brutes, enforcers, kunoichi, Irezumi and workers do not torch. One fire per building. A finished torch starts a fire that eats the building's health over time (burn rate about equal to 8–10 grunts attacking it, data) until workers put it out or it burns to a ruin.
- **Workers repair and douse:** any clan's workers repair damaged buildings (timber and stone, slower than building) and put out fires, also under attack; repairing workers can be attacked and killed.
- **Town hall:** the strongest building; health grows with tier; on the morale bar. Workers (and townsfolk) shelter inside, as the stockade shelters units today; sheltering workers do not gather or farm. At 0 health it becomes a ruin: everyone inside is pushed out, and while it is a ruin the town cannot place new buildings or train workers (buildings already standing keep training). Workers can repair the ruin back.
- **Garrisons in zone buildings:** houses, workshops and farmhouses hold up to 10 troops (garrison code as the stockade: hits on units inside go to the building; at 0 everyone piles out). Melee inside cannot attack; ranged troops shoot out, no limit beyond the troop cap. No healing inside. Zone buildings are not on the morale bar.
- The town hall fight is outdoors (no interior fight).
- **Economy effects of attacks (current rules):** a healthy cell regrows one stage per minute, so a burned house in a well-stocked town is back in about 3 minutes. Without food, housing stops growing and is abandoned after about 40 economy ticks; without goods, houses regrow only to stage 1. Farms and workshops need about 0.5 workers per cell, so killing workers stops food, goods and gathering. Retraining a worker costs 10 ryo + 5 goods.
- **Win: town morale.** The target town has a morale bar, shown on a war bar at the top of the screen for both sides. It drops only when military buildings (barracks and other military buildings, watchtowers, walls and gates) or the town hall are destroyed, so it works as a progress bar. Once all its military buildings are down, the attacker channels at the town hall to take it (the hero channels about 1 minute (data value), like planting a War Lantern, and any hit interrupts it, giving the defenders a last stand). The winner picks the outcome at the hall before channelling, and the channel carries it out (burn choices: flames build over the channel in the existing HQ fire look, `render/hq_fire.js`; capture: a different channel look, e.g. the clan banner going up). When the channel completes the town falls; any defending troops still alive rout (run out of the town ring and disband), so no straggler has to be hunted down. Rushing the hall does not end the war, because the channel needs every military building down first. Every drop is made clear: the bar flashes and a short line by the bar names the cause and amount (e.g. "Barracks destroyed −10"); hovering the bar lists what is left. Burning farms, houses and workshops does not drop morale; it hurts the defender through the economy instead. Outcomes: capture (town becomes yours, keeps its tier, ruins rebuild cheaply, counts toward the 9 zones), burn its defences / sack (town stays theirs, military buildings gone, part of its coffers taken; a clan's last town can only be sacked), burn everything (the defender loses the town entirely: it is wiped and the zone goes empty; the attacker gains nothing but has nothing to defend or upkeep; a burned zone does not count toward the 9; anyone, including the clan that burned it, can found a fresh town there at full cost with no wait, since a fresh town starts at the bottom tier and costs more than a capture; a town founded there counts toward the 9 like any zone you own; founding there works like any founding: the hero group brings settlers out from the Land Office, either along with the hero during the war (they wait at the camp and can be killed) or after the town is burned; the town is founded only once the war ends: every founding needs a permit with no cap on count,; a rising permit price only if playtests show town spam). Capture is usually best; burn everything and sack are for towns the attacker cannot hold. Holding a town costs only its military building upkeep; a just-captured town has no defences (they were destroyed to win), so its risk is being retaken once the cooldown ends. keep all three, since each has its own trade-off.

### F6 phase 6: Defender, bots and the end of a war

- **Defenders** place the same military buildings inside their town, recruit from their town coffers, and fight with the same controls. walls, gates, watchtowers and military buildings can be built inside the town ring any time (town materials); military buildings only train while a war is declared on that town (paid from its coffers, the defender's war chest). To keep a prepared town from being too strong: military buildings in a town pay the normal frontier building upkeep (timber and stone), and both sides share the same building limits (`war.buildings` max and needs). A muster delay: the defender's queues stay locked for a few minutes after declaration (length in data). The defender gets a war chest too, fed the same way: the town's own coffers (typeable box at the town hall, any time from the declaration to the end). Clan treasury and other towns' ryo reach it only by train (step 8e). After a war the defender war chest's leftover, plus the ryo of troops still in a town queue, goes back to that town's coffers (not the clan treasury); the attacker's chest is unchanged. A war chest exists only while its war is on; there is no separate peacetime defence fund, so ryo sent to an attack leaves the treasury and coffers that would otherwise defend your towns, and two wars at once split the same money.
- **Bot general:** runs any side nobody is watching (the player's side while away, and bot clans always). All clans play the same. Each bot rolls one of three hidden strategies at the start of a game and keeps it: Rush (fast cheap army, early pressure before the muster delay ends), Siege (palisade, towers, big army and siege, breaks defences one by one), Raider (workers, repair crews and supply incl. rail spurs, then pushes). Each has a matching defence style. The strategies are balanced with bot-vs-bot war runs in Node (like the economy soak).
- **Attacker loses:** mirror of the win. The camp has its own morale bar on the war bar, dropping as its military buildings (barracks, ranges, clan hall, watchtowers, palisades and gates) fall. Once all are down, the defender channels at the camp hall for about 1 minute (same data value as the hall channel; the long channel gives far-off troops time to run back). A hit on the channeller resets the channel to zero (both channels). When either channel starts, the other side gets a clear alert and a map ping; any hit interrupts it, so the attacker's remaining troops rush in for a last stand. When it completes the camp burns and the attacker's troops rout; the crew need not be hunted down. Only the defending hero can channel, so the defender's hero has to come to the town to finish a camp off. What is left in the attacker's war chest goes to the town's coffers as spoils.
- **Surrender:** either side can start a surrender at any time; it cannot be taken back and always ends in that side's loss. While terms are open there is a ceasefire: no attacks, everyone stands down (about 60 s per offer, data; running out counts as refused for good).
  - The surrendering side offers a ransom (typeable box, filled with a suggested price). The other side accepts, says no (a new offer can be made) or refuses for good.
  - Accepted: the ransom is paid. A defender keeps the town and its buildings. The attacker's hero and crew go to their nearest own town, the camp and troops pack up and leave, and the town cooldown starts (`war.surrender.cooldownDays` 3).
  - Refused for good, or no offer: the surrendering side retreats. Its troops walk off unharmed and disband; its hero and crew go to their nearest own town. A defender's town falls and the attacker picks capture, sack or burn. An attacker's war chest and camp spoils go to the defender.
  - **Bot terms:** a bot estimates its chance to win from what it has seen (towns it has found, troops spotted, buildings seen, what is still standing; never the other side's war chest), with some noise. Its price is roughly the town's worth (tier, coffers, buildings) times its win estimate; it accepts any offer at or above it. The same estimate fills the suggested ransom, and gives the player a "fair offer" hint when a bot offers terms. Bots start a surrender rarely: only when they estimate a loss as very likely (about 85%+, data), then by a small chance per check.
- **Mid-war defender buildings:** military buildings the defender builds during a war count on the morale bar like the others.
- **After a war (fresh build):** all war troops on both sides disband and leave the map; the camp packs up (its buildings are removed); the defender's town keeps its own military buildings. The hero and his crew stay. Unspent war chest ryo returns to the clan treasury (except when the camp falls: the attacker's chest goes to the defender as spoils); disbanding troops walk off and fade rather than vanishing on the spot. Possible later add-on: a standing army or garrisons (field force guarding lines and trains, clan-wide cap, frontier troop upkeep). Troops are only trained at a war camp, so troops lost outside a war can only be replaced at the next war camp. outside a war circle army troops cannot attack another clan's units or buildings (only bandits, fighting back, and stopping outlaw acts on lines and trains), and cannot enter another clan's town ring unless at war with that town.
- **Cooldown:** 3 game days (a game day is 10 real minutes; `cooldownDays`, data) after a war ends before anyone can declare war on that town again. Repeat attacks on one town are mostly stopped by natural costs: every war needs a fresh camp and army, and a sacked town has little left in its coffers. The bot general skips freshly sacked towns.

### Town hall tiers and art

- Three tiers stay. Tier 1 (Camp) gets new hall art; the current manor art becomes tier 2 (Village); tier 3 (Town) becomes a castle (tenshu keep or jin'ya compound, look to choose). Tiers 1–2 shared by all clans; the tier 3 castle may differ per clan.
- Shinobi get their own building looks.
- All of this art waits for the art pass after gameplay is done.

### Art list (art pass after gameplay)


- **Army kit** for every unit shared between clans: existing city bodies plus a clan-colour sashimono back banner and a uniform tint.
- **Grunts:** existing bodies with army kit, no new model: Yakuza use the city swordsman, Kuroda the Kuroda spearman, Shinobi the city ninja.
- **Cavalry:** riding sprite sheets for sword riders and mounted pikemen (ride, gallop, strike, fall), one set per type, shared by all clans; the pikeman reuses the existing spear item (`assets/models/items/spear.glb`). Rules can start on placeholder sprites.
- **Horses:** coat recolours (bay, grey, chestnut) of the existing rig, plus one new Tencent warhorse body (reuses the mare rig script); the existing saddle is fitted onto it the way `mare_saddled` was made (`saddle_fit.py`). Later idea, probably not: Shinobi riders bareback on the unsaddled horse (own rider sheets).
- **Siege:** field cannon and wooden cannon are already rigged and exported; fire-bomb throwers are new.
- **Second specials:** kunoichi, Gatling gun and crew, dog handler plus a Tosa dog run and bite clip and a dust puff.
- **Town halls:** tier 1 art, clan castles, Shinobi buildings.
- Fire effects use the painted building fire (`game/src/render/building_fire.js`, 2026-12-03).

- Minimum concept prompts for the war art: `assets/image_prompts.md` (War concept prompts) (6 Tencent models, sashimono item, camp building sheet, palisade pieces, war banner); everything else reuses existing art.
### F6 war rules (2026-11-10)

These rules take precedence over earlier bullets in this phase where they differ.

**Win and loss**
- The hall must be at 0 health (a ruin) before the channel can start, in addition to every military building being down. This holds for the town hall and the camp hall; the camp hall has health and a ruin state like the town hall.
- Walls, palisades and gates are not on the morale bar and do not block the channel; they have health and can be breached. Only buildings count: barracks, rifle range, clan hall, stables, foundry, armory, second-special buildings, watchtowers, camp station and the stockade (a military building in a war, with its existing health).
- Once a channel has started, new or repaired military buildings do not stop it. Only a hit on the hero resets it to zero (both channels).
- Outcomes are capture, sack and burn. Sack takes half of the town's coffers (data). Capture transfers everything: people, workers, stores, governor settings, the station and the track inside the town ring; open shipments are cancelled and the town is cut from the old owner's rail network.
- Spoils when a camp falls (changed 2026-11-16): the defender gets the war chest (to the town coffers) and the camp's timber and stone stock (to the town's stock, up to its storage room; the rest is lost). The rail spur gives nothing.
- Ransom is paid from the Clan treasury (attacker) or the town coffers plus treasury (defender), never from the war chest.
- Respawn after a loss or surrender: hero and crew go to their nearest own town, or the city HQ if the clan has none.
- Founding cap (`founding.permit.maxTowns`, raised by Influence) applies to founding only; captured towns ignore it. Founding on ground a clan burned counts as a normal founding under the cap; the outcome choice at the hall states this before Burn is picked (e.g. "You are at your founding limit: you could not found a town here").

**Military buildings and tiers**
- The tech tree is unlocked by a war upgrade bought at the town hall (same upgrade and price as the camp hall upgrade), at any town tier.
- Both sides share one set of building limits (data); no per-tier limits except supply tents (2026-11-21, below). Tier gives hall health, workers, ring size and coffers.
- Town military buildings pay the ordinary placed-building upkeep. Unpaid upkeep has no effect on placed or military buildings (town panel warning only).
- War camps pay no upkeep (no building upkeep, no worker wages). Troops are a one-time ryo cost.
- Troop cap: the same hard cap for both sides per war, about 60 (data), reached with supply tents.
- No town hall tier upgrade starts while a war is on that town.

**Camp economy**
- The hero brings timber and stone like the war chest: a chosen amount from the pot he stands in (typeable box), at least 200 timber and 100 stone, up to a cap in data. More comes from gathering or by train through a camp station. The carried chest and materials stay with the hero through a knockout; he can add at any own pot before planting.
- No limit on the ryo in the carried war chest.
- Camp workers cost ryo only, from the war chest; fixed camp worker cap (data). Camp-only gather speed value in data (normal at first); town workers never gather faster because of a war.
- The camp is sealed from the town economy: nothing a camp gathers goes to a town. A winner gets back at most the unused part of what was brought.
- A linked camp station carries timber and stone from the clan's towns as well as ryo. A rail spur lays like any rail line (rail gang look, normal link time, normal rail cost from camp stock by stretches); no camp workers needed.
- Camp buildings are placed in a chain: each within a set distance (data) of another camp building, anywhere inside the war circle, never inside the town's build ring.
- No buildable ground in the banner band: the band widens outward in steps to the 900 circle.
- The defender has a separate war chest, filled from the town coffers with a typeable box.

**Units in a war circle**
- War troops cannot leave their own war circle. Only the two sides of a war fight each other there; other clans, carts and trains pass through untouched. Both sides can still fight bandits and other hostiles.
- Town workers can be attacked; wandering townsfolk cannot.
- Only the town's owner can garrison its zone buildings.
- Foreign mercenary pistolmen are trained in a queue at the camp hall or town hall with a longer training time, paid from the Clan treasury. Defenders can hire them too.
- "One fire per building" covers torches and fire bombs. "Bombs stack" means several bombs can hit the same units.

**Player away from a war**
- The player picks Rush, Siege or Raider for his own bot general on the camp or town panel (default Siege) and gets an alert when a war is declared on his town.
- A war can be watched from afar with no orders, like Watch the city.

**Collisions**
- Houses, workshops and farmhouses block movement; crop fields and roads stay open.
- Group move orders share one route field and end in a loose, jittered spread; no formal formations.
- Heavy units (horses, cannons, Gatling) push infantry and are barely pushed.
- Blocked areas round placed buildings are trimmed to the art where they stick out.

### Open

- Cost and training time of archers and riflemen.
- Whether burning a town should leave a lasting cost (ruins cleared with timber and stone, burned ground that can't regrow for a while, or slow return of townsfolk) or only matter during the war.
- Later addition: gun cavalry and pistolmen (mounted carbineers, foot and mounted pistolmen; rifle and revolver items exist). Foot pistolmen are the foreign mercenaries (see Phase 3); look and names of the gun cavalry open.
- Foreign mercenary Six-shot volley auto targeting order (heroes, elites, siege crew, then others).
- Frontier stealth numbers: detection ranges on open ground by day, how much cover shortens them, light radii.

### Build outline

Small checkpoints; each one leaves the game running and the Node tests in `game/tools` passing.

Mockups before each new panel (camp panel, war chest, queues, action bar ability buttons). Controls panel updated in the same change as each new control. Each checkpoint adds its state to the save and the parity test. Checkpoints run on Opus; switch to Fable for checkpoint 8d, the bot general and its balance runs.

1. War data block, war records, plant banner as the declaration, one war per town, cooldown. **Built 2026-11-10:** data in the `frontier.json` `war` block; records in `state.frontier.wars` {list, cooldown, history}; `sim/frontier/war.js` `createWar`, exposed as `frontier.war`. Command `{type:'frontier', action:'plantBanner', town, x, z}`: only the hero, on the island, inside the 900 circle, banner within placeRange of the hero, in the band ring+150 to ring+300 (widens outward if the ground can't be built on), never inside any town ring; one war per town; cooldownDays 3. Dev command `devEndWar`. Test `tools/test_war.mjs`. No UI yet.
2. Banner placement rules and the starting camp.
3. Camp workers, gathering and drop-off; war chest and its feeds; HUD badge by location.
4. Camp buildings, the camp hall upgrade, training queues and supply cap. A dev command to start a war from either side. (The early stand-in defender was replaced by the bot general in 8d.)
5. Shared roster and clan bonuses in data; cavalry rule. A Node speed benchmark (two wars at full caps). **Built 2026-11-11:** roster in `frontier.json` `war.units` (ryo, trainTicks, at, type and model per clan): barracks grunt, brute, enforcer; rifle range archer, rifleman; stables sword rider, mounted pikeman (`cavalry: true`). War-only units.json types without a price (never in city hire menus): war_enforcer (no taunt), army_archer (plain arrow), army_rifleman (plain shot), sword_rider, mounted_pikeman. `war.clanBonus` multiplies ryo, trainTicks, hp and damage per clan and unit. Cavalry spawn on a horse (`war.cavalry` speed and horse per clan), never get off, fight from the saddle, and the horse is removed when its rider falls. Bodies are stand-ins until the army kit and cavalry art pass. Benchmark `tools/bench_war.mjs`.
5b. Collisions: solid zone buildings, footprint trim, loose spread, unit weight. **Built 2026-11-11:** town buildings, grown houses and workshops (`zones.kinds.*.blocksMovement`) and built war camp buildings block the ground their art stands on: `game/art/cutouts.json` "blocks" per building cut-out (boxes in art pixels on the ground from the footprint centre), written by `tools/build_art_blockers.py` from the art outline (wall height per art: `art.json` `blockWall`), scaled in `sim/frontier/art_blocks.js` to the drawn size. `townArt._noBlock` lists art that blocks nothing (war banner). Building sites, empty plots, fields and roads stay open. Units inside a new blocker step to the nearest open ground (`frontier.js` nudgeOut). Group moves on the island: one shared route, own lanes, loose spread (`units.json` `rules.groupMove`, `sim/crew_orders.js`). Units pass through each other with the soft push; no unit weight. Speed pass: island sight asks the last witness first, target search uses `sim/util.js` `spatialIndex`. Test `tools/test_collision.mjs`; `tools/bench_war.mjs` prints an outcome fingerprint.
6. Structure health, breaches, ruins, torching, watchtower fire, town hall shelter. **Built 2026-11-12** (sim/frontier/structures.js; numbers are placeholders in `war.structures` and `war.buildings`):
   - Health: every town building, the town hall (4000 / 6000 / 8000 by tier), wall cells 1600, gate cells 2000 (2026-12-01, were 800 and 1000, doubled to match the 2026-11-15 doubling of other buildings), grown houses and workshops (300 / 450 / 600), every built war camp building (camp hall 4000 / 6000, others 600 to 2500, palisade piece 1200, camp gate 1600 (2026-12-01, were 600 and 800)). Stored only once damaged. The stockade keeps 1500.
   - Only the two sides of a war damage each other's structures: the attacker the town's, the defender the camp's.
   - Damage by attacker: melee x1 and sets a fire (one per structure, 15 a second, dies 3 s after the last melee hit), ranged x0.25, siege x4.
   - At 0 health: a building becomes a ruin (stops working and blocking; a training queue is lost with no refund); a wall or gate cell becomes open ground with rubble; a house or workshop drops to an empty plot and regrows by the zone rules. A breach cannot be rebuilt during the war in a bot clan's town; a player may build a wall or gate piece over it at normal cost (2026-11-17).
   - Watchtower: shoots the nearest enemy unit of its war within 18, one arrow every 1.5 s, 14 damage.
   - Town hall shelter (2026-11-19, replaces every worker sheltering while any attacker is inside the ring): during a war on the town a worker runs to the town hall when an attacker comes within `war.structures.shelter.nearRange` (40) of him, his job spot, or where he was when he fled; the other workers keep working. His load goes into the town stores as he goes in. An automatic one goes back to his job after `calmTicks` (300) with no enemy near. By hand: the badge over the hall ("Shelter workers" during a war; "Workers inside N / room, Back to work") or the worker panel's To hall button, command `hallShelter { town, mode: enter | leave, workers? }`; workers sent in this way stay until Back to work. Room `capacityByTier` 40 / 40 / 90 (Camp, Village, Town). Everyone comes out when the hall falls; automatic ones also when the war ends. The same with the governor on. Inside, workers cannot be attacked and do not work.
   - Idle workers: an idle worker carrying a load, with no job and no order, walks it to the nearest drop-off.
   - Gates in a war: a town's gates stop the attacker; a camp's gates stop the defender; a broken gate is a gap. Outside a war gates are open to all.
   - Camp palisade (5 timber a piece, a piece every 3.2 along the line, line placement) and gate (40 timber, two pieces long).
   - Health bars over damaged structures (src/structure_bars.js); painted base fires (render/structure_fire.js via building_fire.js; 2026-12-03 replaced the centre ground patch that floated mid-wall; the base is read from the drawn footprint box). No damage numbers.
   - Ruin art: tools/add_ruins_art.py cuts ruin_wall, ruin_gate, ruin_palisade, ruin_palisade_gate, ruin_house, ruin_hall, ruin_watchtower, ruin_tent from ruined_buildings1_cut.png (made by tools/key_checker_sheet.py); `townArt._ruin` maps them; other ruins show burned_ruin.
   - Tests: tools/test_structures.mjs, tools/test_gates.mjs.
   - Open: ranged hits on structures show no projectile; fire-bomb throwers, cannons and Gatling as trained units (7); the long-distance island route graph does not know about gates; ruins and breaches after a war (8a); ruin wall and gate facing not checked by eye.
7. Clan specials, smart casting, war stealth and detection. **Built 2026-11-12** (numbers are placeholders in data):
   - 7-0 Torch: a plain right-click on an enemy structure attacks without fire; Shift + right-click (or the Torch button) sends every selected melee unit to set it on fire. `war.structures.fire.maxFeeders` 3.
   - 7-1 Ability row (src/ability_rows.js, sim/special_cast.js): Shift + Q/E/R/F by position, one caster per press, right-click for auto (e.autoCast). Clan hall trains geisha (Shinobi), Teppo rifleman (Kuroda), Irezumi enforcer and Yumi archer (Yakuza).
   - 7-2 Foundry: field cannon (Kuroda), wooden cannon (Yakuza), fire-bomb thrower (Shinobi). Cannons deal siege damage to structures and are heavy in separation. Fire bombs: area damage to troops and fire on wood; reduced damage and no fire on stone (town hall, town wall). Ranged shots at structures fly as projectiles (state.frontier.shots) and damage lands on arrival.
   - 7-3 Kennel (Yakuza, needs the clan hall): dog handler (2026-11-21: Loose the dogs has a 15 s cooldown and 30 range when cast by hand; auto stays at range 12). Loose the dogs (sim/dogs.js): 3 dogs run at one enemy, bite with a short knockdown, then vanish. Auto picks ranged or fleeing enemies.
   - 7-4 Gatling gun crew (Kuroda, foundry; sim/gatling.js): sets up before firing, packs up to move, fires a cone, no fire inside its minimum range, no melee. Reworked 2026-11-21: setup/pack and Hold aim are replaced. The gun moves freely, spins up for 1 s with a cast bar, then fires 5 s bursts; a normal spin-up cancels if every enemy leaves range. Unload (Shift + key): 1.5x damage for 5 s at the clicked spot, 20 s cooldown, auto at 3+ enemies in the cone, always fires at the clicked spot. Range stays 13. 2026-11-25: walls, palisades and buildings stop Gatling fire (land crew and deck Gatling) as they stop arrows and rifles; a Gatling only fires at enemies it has a clear line to.
   - 7-5 Hidden dojo (Shinobi, needs the clan hall): kunoichi, hidden on the island until she acts, shown a few seconds after attacking or being hit, ambush first hit, Vanish on a move order (cooldown). Detected by an enemy dog handler (wide), Teppo rifleman (short) or a built watchtower in range. Inside a war circle no other Shinobi unit is hidden, the hero included.
   - No ruin is rebuilt while a war is on the town: not by the governor, the owner's Rebuild order, or the general (2026-11-24, replaces 2026-11-17). A ruin no longer counts toward its building limit, so a new one can be placed from scratch at full cost, on the ruin (placing over a ruin clears it for nothing; not a town hall or station ruin) or anywhere in the build area. Erasing a ruin gives nothing back. The general replaces ruined military buildings this way in plan order; a ruined station waits for the war's end. After the war the governor rebuilds ruins whose type is under its limit.
   - Building sites (2026-11-24): in a war, every building site of the war town (an authorized placed-building project) and of the camp (rail sections excepted) can be attacked. war.structures.site 300 health (placeholder). At 0 the site is gone and what was paid for it is lost (a rebuild site leaves its ruin). Sites are not in structures.list() (towers, morale and the general's lists see built buildings only); attacks, find() and health bars see them. Not repaired, only built.
   - Camp slipway: no longer rebuilt in place; erase the ruin and place a new one, as every camp building. The camp station and rail sections still rebuild in place (no other way back).
   - Repair spend pops: structures.js sums what each repair takes and casts 'repairSpend' { x, z, h, owner, spent } once a second; render/hitfx.js spend() shows it over the building's health bar for the owner only (index.html .dmg.spend).
   - Art: town wall, wall post, gate, watchtower, war armory and field clinic cut by tools/add_warcamp2_art.py; kennel and dojo have ground blockers.
   - Dev save war_test_yakuza: clan hall, foundry, kennel, three supply tents, 8000 ryo.
   - Tests: test_special_cast, test_siege, test_dogs, test_gatling, test_kunoichi.
   - Open: 7b frontier stealth; stand-in sounds for dogs and fire bombs; cannons have no minimum range; moving clips for cannon and Gatling.
7c. Playtest fixes (plan 2026-11-12; numbers are placeholders in data):
   - **7c-1 Quick fixes, built 2026-11-12:** war_test_yakuza starts with only the camp hall (tier 1), 8 workers, 40000 ryo, 12000 timber, 10000 stone. Placing a camp building or palisade line closes the build menu (Shift keeps placing). Bigger text on crew command buttons and ability slots. Troops button and Shift + C (keybinds selectTroops) select every war troop where the hero is, hero group left out; C ("Select hero group") never picks war troops. Group moves end twice as tight (rules.groupMove spacing 1); a spread spot is used exactly when its ground is free. Double-click a war troop selects every war troop of its type within 100; again centres the camera on it. Projectile bodies drawn again (lost in 86b093c) and enlarged. Cannon range: field cannon 32, wooden cannon 28. Moving smoke over ruined buildings. Field clinic: attacker troops, hero and crew within 30 of a finished clinic recover 8x faster (war.buildings.field_clinic.heal). Watchtower sight 30 for its owner, day and night (war.structures.tower.sight); hidden units stay hidden. War troops of either side are held inside the 900 war circle; hero and crew are not. No zone growth or regrowth while a war is on the town. Test tools/test_cp7c.mjs.
   - 7c-1 follow-up: melee units on a raze order each take their own spot round the structure, at least war.structures.slotGap (1.3) from other attackers of their clan, nearest their side; stuck short of it for 1.5 s they hit from there if in reach, else the nearest wall. Ranged units stop in range. On the island a unit that arrived on a move order keeps the spot the spacing push gives it (walks back only when shoved more than 1.5), and one that gets no closer to its move spot within 1.2 for half a second stops there. City units unchanged.
   - Ranged ranges (world units; unit sight 18): field cannon 32, wooden cannon 28, watchtower arrows 18, Gatling crew 13 (none inside 2.5), rifleman 11, Teppo aimed shot 10, Yumi archer 8, archer 7, fire-bomb thrower 6, geisha 5.5.
   - Watchtower fire (2026-11-25, placeholders): every 1.5 s a built watchtower looses a volley of 3 arrows (war.structures.tower.arrows), 18 damage each (was 1 arrow of 14), one at each of the 3 nearest enemies in range (all at one when only one is there; ships only with no one else in range). Range 18 unchanged.
   - **7c-2 built 2026-11-13:** Torch: units of war.structures.torch.types (thug, swordsman, spearman, ninja, ninja_tanto, shinobi_spearman) and a melee hero, never mounted; cast torch.castTicks 20; fire burns until doused or the building falls (fire.burnTicks 0, fire.damage 60 a second). Fire bomb (sim/firebomb.js, SPECIALS.firebomb): knife attack damage 8; 1.5 s channel, range 5.5, 140 damage within 2.6, 250 to a building (stone x0.25, no fire), cooldown 15 s. Spearman at the barracks for every clan (60 ryo, 10 s); shinobi_spearman 153 hp, 17 damage, reach 2.0; Yakuza and Shinobi spearmen use the Kuroda spearman body as a stand-in. Test tools/test_cp7c2.mjs. A unit casting the torch shows a TORCHING bar over it for the cast (`order.cast.start` / `until`).
   - Plan, 7c-2: only grunts, spearmen and a melee hero and crew torch, by Torch order, a 1 s cast interrupted by stagger, stun, knockdown, charm and taunt; they keep trying until it burns, then keep hitting. Fire-bomb thrower: weak knife attack; the bomb is a channelled special with a ground marker, long cooldown, fire on buildings or heavy splash on units, stone resists. Every clan trains a sword grunt and a spearman at the barracks (spearman: slightly longer reach, more damage per second, a little less health).
   - **7c-3 built 2026-11-12:** camp hall and war coin open the hall menu (Build, War chest, Hall; no Train tab); every other camp building opens its own menu with unit cards, queue pips and countdown (src/war_camp_panel.js; test tools/test_camp_menus.mjs). Training times halved (grunt 10 s, archer and brute 12.5 s, rifleman 15 s, enforcer 17.5 s, riders 22.5 s, specials 20 to 35 s). New troops come out on the building's side facing the town and gather in one spot. War chest art not made yet.
   - **7c-3b built 2026-11-12 (pulled forward from 8b):** left-click a town building of your towns or of a war you are in for a card with name, health and troops inside (src/structure_card.js). House, workshop and farmhouse garrisons up to 10 troops (war.structures.zoneGarrison): ranged shoot out, melee do not, hits land on the building, all pile out at 0 health, number badges. The hero may garrison any garrisonable building (houses, workshops, farmhouses, town and camp stockades), off his horse; Shift+K also brings him out of a house (2026-11-19, was troops and crew only). Bot towns at war: every third stand-in troop is an archer that garrisons the nearest house with room (war.structures.standIn.ranged). Test tools/test_zone_garrison.mjs.
   - **7c-5 item 27 built 2026-11-12:** war troops are not in the crew panel; the selection panel shows only units that are not your crew; past 18 selected it shows one card per unit type with count and total health, a click picks that type (selection_panel.js).
   - 7c-3 Camp menus: one menu per building, units trained at their building; the camp hall keeps the build list, war chest and hall upgrade. Train cards with a sprite still and health, damage per second, range, speed, cost and train time. New war chest graphic.
   - **7c-4 built 2026-11-13:** one merged build area outline (src/camp_build_area.js). Lumber camps and quarries may stand outside it within resourceCampReach 45 of their resource and never extend it. Builders are manual (worker order 'work'); a bot clan's camp still sends up to war.builders. Site with no crew flashes Needs workers (src/site_flash.js). Repair and douse: fire out after repair.douseWork 60 worker ticks, then repair.hpPerTick 2 (2026-11-24, was 0.5) per worker a tick, paid timber 0.06 and stone 0.03 per health. A ruined town hall blocks placing and worker training until repaired (stands again at half health). Rebuild command 'rebuild', not during a war; governor.maintain only for autoBuild towns and bot clans; bot workers douse their own fires (repair.botDousers 2). Camp worker pane with task coins and Spots (worker_panel.js).
   - Plan, 7c-4: one merged build area outline (ground outside darkened while placing); lumber camps and quarries may sit outside it by their resource. Builders, repair and douse are manual (selected workers sent to a site; more workers build faster; a new site flashes until it has workers). A ruined town hall stops placing and worker training until repaired. Ruined placed buildings come back only by a Rebuild order on the ruin carried out by workers; a governor with initiative and bot clans give that order after the war. Zone pieces regrow by themselves after the war. Camp menu tab for nearby resource spots; camp worker pane with task filters.
   - **7c-5 items 28 and 29 built 2026-11-13:** only the attacker of a war on the town can hit an ox cart; at 0 health it is destroyed (load lost, replaced after carts.replaceTicks 2400), no downed outline. Frontier command cartOrder recall / send; Ox carts section in the town panel overview. Night lighting: brazier, lantern_post and campfire art beside finished camp buildings (townLights.camp). bench_war fingerprint 85112f59.
   - Plan, 7c-5: one small card per selected troop (shrinking, overlapping, grouped by type past a set number). Ox carts: no execute border; the other side can destroy them in a war; recall in a war; carts parked in a town or the camp listed in their own section of the town panel with Send out. War camp night lighting.
   - Burned towns have no lasting cost: they rebuild after the war.
8a. Win and loss channels and outcomes. **Built 2026-11-14** (numbers are placeholders in frontier.json):
   - Morale bar per side (src/war_bar.js, sim/frontier/war_morale.js): war.morale.weights (town_hall 40, camp_hall 40, stockade 20, clan_hall 20, barracks / rifle_range / stable / foundry / armory 15, kennel / hidden_dojo 10, watchtower 5); unlisted types do not count. Bar = weight standing over the weight of every counted building that has stood during the war; repaired or new buildings raise it. Each drop: news moraleDrop, flash and a 6 s line. Saved as war.morale = { town: { seen }, camp: { seen }, last }.
   - Taking a hall: at bar 0 the other side's hero, within war.channel.reach (8) of the ruin's edge, presses Use. Attacker picks Capture, Sack or Burn, then a war.channel.seconds (60) channel; defender's channel starts at once. Any health loss restarts it; moving more than moveCancel (1.5), a new order, going down, boarding, leaving the island or Use again stops it. New or repaired buildings do not stop it; the hall cannot be repaired while being taken. Commands warTake { war, outcome }, warTakeCamp, warTakeStop; saved war.channel and hero.hallChannel; news hallChannel, hallChannelReset, hallChannelStop, warEnded (sim/frontier/war_end.js).
   - Capture: the town changes owner with everything in it (ruins stay ruins); its railway lines are torn up; settlement.captured = { tick, from }; a captured town does not count toward the founding limit. Sack: war.outcomes.sackShare (0.5) of the coffers to the attacker's Clan treasury. Burn: the town is removed (world.removeTown) and its site is free. A clan's last town can only be sacked. The rest of the war chest returns to the attacker. Mounts stored in a captured or burned town move to the old owner's nearest other stable (sim/frontier/war_outcomes.js).
   - Planned change in Phase Z: dropped once castles exist (a clan's last town can only be sacked).
   - Defender wins (campFell): the attacker's war chest goes to the town coffers; the attacker's hero and crew inside the war circle fall back on foot to their nearest own town hall (or the island side of the city gate) with health as it is (island_respawn.js fallBack).
   - After any ending every war troop routs: runs war.rout.run (70) away, fights nobody, fades and is removed after war.rout.seconds (6). The town cooldown starts (cooldownDays 3).
   - Tests: tools/test_war_morale.mjs, tools/test_war_end.mjs.
   - Look of a hall being taken (2026-11-15):
   - src/render/hall_channel_fx.js, drawn over the ruined hall while a channel runs; it grows with the channel.
   - Burn, and the defender taking a war camp hall: the painted building fire (render/building_fire.js, 2026-12-03): the front corner catches first, runs along the walls, roof last. Base fires come first, then the whole ruin.
   - Sack: mostly smoke with small base fires; after a sack they die down over 40 s.
   - Capture: the attacker's war banner in his clan colour tilts up from lying flat to upright on the ruin. It stays on a captured town's ruined hall until the hall is rebuilt.
   - A ring at the channelling hero's feet fills with the channel.
   - Fires: the biggest flames are always round the base of a building, smaller ones on the roof (building_fire.js height envelope; this also applies to the HQ raid fire).
   - Snapshot (sim_snapshot.js): wars carry lastTown for the attacker's view and the last few ended wars (history); a foreign captured town carries captured.
   - War camp stable (2026-11-14): tabs Train and Yours; Take out, Recall (camp stable counts when nearest; stored.town 'war:<war id>'), Recall all; makes none and adds no room. At war end, camp-stored and empty attacker mounts within rules.garage.warArea (900) go to the nearest town stable (or the capital stable). War cavalry horses never count toward stable room and are not listed as your horses. Test tools/test_war_camp_stable.mjs.
   - Builders: a build order puts at most war.builderCap (4) workers on one site or hall upgrade, the nearest of those sent; repair and douse have no cap; bot camps still send war.builders.
   - A hero taking a hall shows a channel bar over his head to both sides (render/abilityfx.js, mode `hall`): BURNING HALL red, CAPTURING HALL gold, SACKING HALL amber, TAKING CAMP red for the defender at a camp hall; seconds left at the right end; sparks from the bar's tip and off the hero; a hit that starts it over gives a short burst. Data from `warEnd.view(war)` through `view.setHallChannels`.
8b. Defender building and muster delay. **Built 2026-11-15** (numbers are placeholders in frontier.json). Every town building selectable with health and a garrison icon; garrisons in houses, workshops and farmhouses (7c-3b). The military zone moved to 8d; foreign mercenary pistolmen come after 8e (camp hall or town hall, Clan treasury, need pistol clips).
   - 8b-1 Town military buildings:
   - `frontier.json` `buildings` has the camp military types as town buildings: barracks 2x2, supply_tents 2x2, watchtower 1x1, rifle_range 2x2, field_clinic 2x2, clan_hall 2x2, kennel 2x2, hidden_dojo 2x2, foundry 2x2, armory 2x2. Each: `military: true`, the camp cost, `jobs` 0, `housing` 0, `buildTicks` = camp buildTicks / 20.
   - Placed inside the town ring with the normal placement, paid from town stock, built by the town builders like any building. Ruins, repair, rebuild and torching use the existing structure rules (no rebuild during a war, 2026-11-24: place a new one).
   - Limits are the camp ones: `war.buildings[type].max`, `needs` and `clan` (kennel Irezumi, hidden dojo Shinobi). needs `upgrade` = the town hall war upgrade. Refusal reasons: "Your clan does not build the X", "Needs a built X", "Needs the town hall war upgrade", "A town has at most N X". Code: sim/frontier/town_military.js, placement.js, commands.js queue.
   - Town hall war upgrade: command `{ type: 'frontier', action: 'warUpgradeHall', settlement }`. Costs `war.hallUpgrade.cost` (300 timber, 250 stone, 300 ryo) from town stock, paid at once, at any tier. Then the town builders build it: `war.town.upgradeWork` (480) builder work, each economy tick adds the number of builders (about 120 s with 4). Other projects in that town wait while it is under way (report waiting "war upgrade"). It pauses while the hall is a ruin. Saved: `settlement.warUpgrade = { left, total }`, then `settlement.warHall = true`. News `warHall` when done. It unlocks foundry, armory and stable cavalry.
   - Upkeep: `upkeep.buildings` has a timber and stone rate for each military type. Unpaid upkeep sets `settlement.militaryShort`, adds "military upkeep" to the town report and the alert `militaryUpkeep`; nothing else happens.
   - 2026-11-23: workshops and the market leave `upkeep.inputKeepTicks` (60) economy ticks of the town's upkeep bill in stock; the military upkeep alert only fires after `alerts.militaryShortTicks` (30) unpaid ticks in a row.
   - 2026-11-23: a resource above its keep line gives workers to one below its own; when no camp spot has room and no camp slot is free, they take the nearest free spot in reach.
   - Watchtowers in towns detect hidden units and shoot like camp towers. Town military structures use `war.structures.town` hp (camp values). They count on the morale bar (8a weights), including those built during the war.
   - No town hall tier upgrade starts while a war is on that town (tiers.js upgradeCheck: "not while a war is on this town").
   - The town keeps its military buildings after the war.
   - 8b-2 Defender war chest and training:
   - War record `defense = { chest, put, returned }` (sim/frontier/war_defense.js). Only the defender's snapshot carries it.
   - Command `warChestTown { war, amount }`: defender only, whole positive amount, at most the coffers ("The town coffers have only N ryo").
   - Muster: `war.town.musterSeconds` (180) after the declaration; until then training is refused ("Mustering: training opens in N s").
   - Training: commands `townTrain { war, building, unit, count }` and `townUntrain { war, building }` (Cancel last, full refund). A built military building trains the same units as the camp one; the town stable trains war cavalry once the hall war upgrade is done ("Cavalry need the town hall war upgrade"). Paid in ryo from the defender chest. Training time = the camp time divided by `war.town.trainSpeed` (1).
   - Troop cap: `war.troopCap.base` (10) plus each built supply tents' cap, at most `war.troopCap.max` (100 since 2026-11-21); troops out plus queued count. Supply tents unlock by tier (`war.buildings.supply_tents.maxByTier`): camp 4, then 12 after the camp hall upgrade; town 4 before the town hall war upgrade, 12 after (the upgrade can be bought any time, war or not) (replaces the 8b no-tier-limit rule for tents). Siege guns take troop places (`slots`): Gatling 2, cannons 3.
   - A finished troop appears by its building on the side facing the camp and walks out a little. Defender troops are war troops of the town owner: they fight, rout and fade like the attacker's. Town field clinics heal the owner's units in their radius.
   - War end: the chest and the ryo of queued troops go back to the town coffers (reason "war chest returned"), the queues are cleared, before the outcome (so a sack takes its share after the return).
   - 8b-3 Screens:
   - Town war window (src/town_war_panel.js, camp panel style). Opened by: the Military button on the town panel's town hall row (shows the war upgrade state), right-click on your town hall during a war on it, or the red war coin while the hero is in the war circle of a war on his town.
   - Tabs: Military (cards for each military building the clan can build, count of max, cost against town stock, lock lines; a card hands its type to the build bar's place tool; Being built list with Cancel), War chest (only during a war: chest, typeable Put in box, what it pays for, what happens at the end, muster banner), Hall (war upgrade cost, Upgrade, progress, what it unlocks). Side coins: War chest, Troops (out and training of cap), Coffers, Muster.
   - Building menus: right-click a military building of your town (or your stable during a war on the town) for its own menu: training cards (picture, health, damage a second, range, speed, ryo, typeable count, Train; disabled while mustering), queue pips, troop cap line, Cancel last. Outside a war it says what it trains and when. Buildings that do not train say what they do.
   - Stable window: a Cavalry tab during a war on the town opens the stable's war menu.
   - Build bar: military types are in their own Military row with used and max counts.
   - War coin: in a town of yours under attack it shows that town's war chest ("WAR CHEST, Defending"); click opens the town war window.
   - Data:
   - `war.town = { upgradeWork: 480, musterSeconds: 180, trainSpeed: 1 }`; `rates.maxBuilders` 4 (was 3): at most 4 builders on a town project, the same as `war.builderCap` in camps (2026-11-15); `war.structures.town` military hp; `upkeep.buildings` military rates; top-level `_militaryBuildingsNote`.
   - Tests: tools/test_town_military.mjs, tools/test_war_defense.mjs, tools/test_town_war_panel.mjs.
   - Audit additions (2026-11-15):
   - Kennel and hidden dojo need the clan hall and `tier2`: in a town a town hall at tier 2 or higher, in a camp the camp hall upgrade (`war.buildings.kennel/hidden_dojo.needs` ["clan_hall", "tier2"]; town_military.js, war.js missing).
   - Troop cap: the side's hero crew standing inside the war circle count toward it with the trained troops (not the hero, workers, settlers or guides), for the camp and the defending town (war.js crewIn, war_defense.js).
   - During a war, an attacker knocked out inside his war circle comes round at his camp hall while it stands (hero at once, crew after `rules.islandRespawn.crewSeconds`), at `hpShare` health (sim/island_respawn.js). Elsewhere the town hall rule is unchanged.
   - When the attacker wins (capture, sack, burn), the camp's timber and stone, up to what was brought and never more, go to his nearest own town (reason "war camp returned"); saved on the history record as `materialsBack = { town, timber, stone }` (war_end.js). A fallen camp gives nothing back.
   - The Burn outcome card shows "You are at your founding limit: you could not found a town here" when the clan is at its founding limit; Burn stays allowed (war_outcome_menu.js, land_office.js atLimit).
   - A unit on a horse (war cavalry or mounted crew) is heavy in the push: `units.json rules.riderWeight` 4 (cannons and the Gatling crew 8).
   - In a war circle only the two sides of that war fight each other: a war troop and a unit of a third clan leave each other alone, and so do a side's units and a third clan's units inside the circle. Bandits and other hostiles stay fair game; outside war circles frontier crews fight as before (game.js warNeutral).
   - Frontier stealth (`units.json rules.stealth.frontier`, placeholders): on the island a ninja is seen within dayRange 8 by day; at night within darkRange 2, or litRange 5 inside a town ring or within campLight 40 of a war camp building or bandit camp; coverTerrain (forest, bamboo, marsh) multiplies the range by coverFactor 0.5; running by runFactor. Riding reveals a ninja (city and island).
   - Smoke Bomb: the ninja hero in his own smoke is veiled, also inside a war circle, and stays veiled `rules.stealth.smokeLinger` (6) s after walking out or until he attacks. While veiled, Assassinate needs no hidden time (hero_abilities.js); the Shinobi bot uses it the same way (ninja_bot.js).
   - Tests: tools/test_war_audit.mjs, tools/test_frontier_stealth.mjs (new); test_war.mjs, test_town_military.mjs, test_frontier_economy.mjs and test_frontier_construction.mjs updated. bench_war fingerprint is now dd6135a9 (was f7dd8ae5: crew in the cap, rider weight, neutrality).
8c. Surrender. **Built 2026-11-15:**
   - sim/frontier/war_terms.js (module `warTerms`). `war.terms = { by, clan, at, offers, offer { amount, at, until }, until, last, low, state, ended }`.
   - Commands: `warSurrender { war }`, `warOffer { war, amount }`, `warLeave { war }`, `warAnswer { war, answer: accept | no | never }`, `warOutcome { war, outcome }`.
   - One offer at a time: a new offer only after the last one is answered. Each offer is open `war.surrender.offerSeconds` (60); The first offer must come within `war.surrender.firstSeconds` (60) of the surrender, and after a No the next within `gapSeconds` (30); running out counts as refused for good. A defender's refused surrender gives the attacker `outcomeSeconds` (60) to pick capture, sack or burn, else sack.
   - Ceasefire while `war.terms` is set: the two sides do not attack each other, towers and garrisons do not fire, fires go out, channels stop, no training (game.js warNeutral, structures.js).
   - Ceasefire building (2026-11-18): during a ceasefire neither side builds: no camp or town placing, line, upgrade or rebuild; started sites and repairs pause (the camp and the war town only). The war bar shows a terms notice ("Waiting on terms", "Terms: your answer is needed", "Terms: make your offer") with an Open terms button that flashes when it is your move. While an offer waits for your answer the terms window stays open: Esc does nothing and the close button asks to refuse for good.
   - Results on the history record: `ransomed` (accepted), `attackerSurrendered` (as campFell), or captured / sacked / burned with `terms.by` 'defender'. Cooldown `war.surrender.cooldownDays` 3.
   - Estimate and price: `chance(w, clan)` from what that clan has spotted (`war.spotted[clan]`), never a war chest, seeded noise; `price(w, viewer)`. Snapshots hide the other side's `suggest` / `fair` and `spotted`.
   - The confirm box states that the war ends on the surrendering side's terms or in its defeat, the 60 s for the first offer, and what a defeat costs: an attacker's war chest goes to the town; for a defender the enemy decides what happens to the town (src/war_surrender_foot.js).
   - A bot's first offer comes `war.surrender.bot.answerSeconds` after its surrender.
   - Bots answer after 3 s, refuse for good after 3 offers below their price, and start a surrender rarely (`war.surrender.bot`).
   - Screens: src/war_terms_panel.js (offer, answer, outcome and lost faces; opens by itself when the terms change), src/war_surrender_foot.js (Surrender line on the camp and town War chest tabs), war bar "Ceasefire" line, news callouts and pings with a bell.
   - war_end.js finish(w, result, by, { days }); island_respawn fallBack options; game.js warSendHome.
   - Tests: tools/test_war_terms.mjs, tools/test_war_terms_panel.mjs.
   - Playtest fixes (2026-11-15):
     - Palisade: pieces every `war.buildings.palisade.length` 3.2 (the art is drawn about 3.3 long), cost 5 timber, buildTicks 65, max 240, lineMax 60. A run follows world x or world z. Pieces of one run share `line`; workers sent to one piece build on along the run.
     - Joints: every palisade and gate piece has two ends. A run's start, and a gate, lock onto an end within `war.lineSnap` (4). The far end locks onto an end on the run's line (the pieces close up to meet it exactly) or comes level with one beside it. Pieces may stand 0.6 of a piece apart (corners).
     - Gate: `war.buildings.gate.length` 6.4 (two pieces; art `_placedFootprint.gate` 1.16). On a palisade it replaces the piece under the cursor and the next one along, standing in the wall; by a free end it carries the run on, or square to it when turned (R); alone it is along x, or z when turned. `campPlace` takes `turn`; `campCheck(war, type, point, { turn })` returns `{ point, rot, replaces: [ids], lock }`.
     - Open camp gate: art gate_x_open / gate_z_open (doorway darkened) while a unit is within 3.5; gate creak sound gate_open_1. Stand-ins until open-gate art.
     - Palisade builder (2026-12-01): paths (war.js campPathCheck; campLine takes path = corners; corners snap to whole pieces from the first, so corners and a closed ring meet exactly); one site per run (presentation: structure_card.js, war_camp_panel.js, site_flash.js; bots count a run as one of attack.sites); campCancel with line; campLineRebuild / campLineRebuildCheck; ruins cleared by what is placed over them (clearRuinsUnder; camp_station and rail_section excepted).
     - Eraser: command `campErase { war, building }`, check `campEraseCheck(war, point | id)`. Full refund of the building's cost to the war chest (site or built); a ruin gives nothing. Not the camp hall, not while training, not the last stable with mounts stored.
     - Horses: on horseback Q is the ability; H gets the hero on or off; Shift+H or a Mount card right-click gets crew off; Q still empties an omnibus or rickshaw.
     - Hero attack mode (frontier only, players only, `e.attackMode`): see the Controls row. X attack-move takes the hero when he or his crew is selected.
     - Hero joins attack orders: a right-click on an enemy unit or building, and X, send the hero too when he is selected or nothing is selected (2026-12-02; crew alone no longer pull him in). The building under the cursor is found within 3 of the click.
     - Crew panel: on the island one Frontier crew group, hero first; health bars and numbers on all cards. War troops and war cavalry are never in it; the Frontier crew header click and right-click leave them out.
     - Sounds are heard as far as the camera view reaches (view.js audioFocus hear = camera width x 0.9, between 24 and 140).
     - Tests: tools/test_gates.mjs, tools/test_hero_attack_mode.mjs, tools/test_crew_frame_selection.mjs. bench_war fingerprint unchanged (dd6135a9). war_test_yakuza rebuilt.
8d. Bot general and Node balance runs. War length targets: camp about 25 minutes, average town 30 to 45, built-up town 45 to 60. No time limit on a war. **Built 2026-11-16:**
   - General (sim/frontier/war_general.js, sim/war_general_brain.js): one general brain per clan, created in save.js makeBots (config `{ general: true, clan }`), campaign mode only. It gives orders through player commands tagged `by: 'general'`. Its memory is private and saved with the bots (saveState, loadState).
   - A general runs a side of a war when the clan is a bot, or when the player's hero is outside that war's circle. When the hero walks back in it stops; troops keep their last orders.
   - `clan.warStrategy`: rush, siege or raider. A bot's is rolled from the game seed and kept. The player's default is siege. Command `warStrategy { strategy }`. A rival's strategy is stripped from the client snapshot.
   - `town.warKeep`: share of the town coffers the player's general leaves alone (default `war.general.keepShare` 0.5). Command `warKeep { town, share }`. Bots use `botKeepShare` 0.25. The general never spends the Clan treasury. Exception (8e): during a war it may order Clan treasury ryo by train above the treasury keep line, within the daily cap.
   - Reviews every `war.general.reviewSeconds` (5). Stands down while surrender terms are open. Answers terms for an away player (war_terms.js `led`); never starts a surrender for the player. Generals do not see hidden units. Replaces the stand-in defender and the stand-in douse (war.js `generalOn`, structures.js `botDouse`).
   - Defence: fills the war chest from the coffers down to the keep line, trains to the strategy's mix after the muster, garrisons archers and riflemen in houses, sends workers to douse and mend. The army meets attackers within the ring plus `defendReach`, sorties at the camp at `sortieAt` troops, else holds between the hall and the camp. A defender that can train no more and outnumbers what is left of the attacker takes its archers out of the houses and razes the camp. A bot hero takes the camp hall when the camp's morale is 0. Peacetime (bots): the town hall war upgrade and the strategy's `defend.build` list, one at a time, keeping `buildReserve`.
   - Attack (bots): a bot launches a war only from an own town founded at least `launchTownDays` (3) game days ago, one war at a time (`maxAttacks`), when that town can pay the pack for the target (`attack.packByTier`, see 8d-8), paid from the launch town's coffers. Target: any clan's town that is not a capital, not on cooldown and not sacked in the last `sackedSkipDays`; scored by distance, worth and seen forts. The hero packs at the launch town, walks to the band and plants the banner. The camp builds in the strategy's order, hires workers, trains to the mix, pushes at `pushAt` troops (or with what it has once it cannot grow), falls back at `fallBack`. Targets by strategy, then military buildings, the hall, then anything that still holds morale. The hero takes the hall at morale 0: capture, else sack.
   - Player screens: General tab on the town war window and the war camp panel (src/war_general_tab.js): Rush, Siege, Raider cards; in a town the keep percent box; a General coin on both. War alert (src/war_watch.js): a card with a bell and a map ping when a war is declared on a town of yours; buttons Watch, Show on map, Close. Watch a war: the camera goes to a war of yours that the hero is not in (render/view.js `setWarWatch`); no orders and no hero movement while watching; the General tab and surrender answers still work; Esc, Home, Back on the war bar, the banner button, or the hero being hit end it. War bar: a Watch or Back button, and "General in command" while the general runs your side.
   - Military zone (8d-5): `zones.military` (`char` m), not one of `zones.kinds`: it never grows and has no cap. Painted from the build bar's Zones row, shown red in the build view, cleared by the eraser. Only military buildings and the stockade (`buildings.stockade.militaryZone`, 2026-11-22) can be placed on it; placing one clears the cells it covers. The general places military buildings in the zone first. In a player's town it builds only inside the zone, only with the governor's initiative On, and never the hall upgrade. Rivals build anywhere in the ring after the zone is full (since 2026-11-22 both first grow the quarter by strips; see frontier_campaign_plan.md, Quarter growth). The general does not save for a stockade the town hall tier cannot hold (2026-11-22).
   - Balance (8d-6, retuned 2026-11-16): all building health doubled: `war.structures.townHall` [20000, 30000, 40000], `campHall` [8000, 12000], `zone` [1200, 1800, 2400], every `war.structures.town` and `war.structures.camp` building doubled (camp palisade 600 and gate 800 unchanged), stockade `buildings.stockade.garrison.hp` 3000; walls (800) and gates (1000) unchanged. Every `war.units[*].trainTicks` doubled (grunt 400, spearman 400, brute 500, enforcer 700, archer 500, rifleman 600, sword_rider 900, geisha 1000, teppo 1000, irezumi 1000, yumi 800, dog_handler 1000, kunoichi 1100, gatling 1400, cannon 1200, wooden_cannon 1200, fire_bomber 900, mounted_pikeman 900). Strategy build lists and mixes: see 8d-8. Seeded runs (seed 1, 27 pairs): camp about 10 min, average and built-up town about 17 to 18 min; further tuning is open.
   - War troop prices halved (2026-11-19), `war.units.*.ryo`: grunt 30, spearman 30, brute 40, enforcer 60, archer 40, rifleman 50, sword rider 80, mounted pikeman 85, geisha 120, teppo 120, irezumi 120, yumi 90, dog handler 110, kunoichi 130, gatling 160, cannon 150, wooden cannon 130, fire bomber 100.
   - Tools: tools/test_war_general.mjs, tools/test_war_general_tab.mjs. tools/soak_war.mjs: seeded bot-vs-bot wars, `node game/tools/soak_war.mjs <attack> <defence> <size> [seed] [maxMinutes]` or `all`. tools/bench_war.mjs: `GENERALS=1` adds a general on each side. Default fingerprint dd6135a9; with generals 734fa79a (since 8e).
   - **8d-8 built 2026-11-16 (smarter generals):** sim/war_general_brain.js, war_general_tab.js, frontier.json `war.general`.
     - Troop mix and build lists:
       - A strategy's `mix` may name roles as well as roster units. `war.general.roles`: `special` = what the clan trains at the clan hall, kennel or hidden dojo; `siege` = at the foundry; `rider` = at the stable. One list serves every clan.
       - Training follows the mix across buildings: a building waits while its best unit is `mixSlack` (1) or more ahead (held / weight) of the unit the mix is shortest of that the chest can pay.
       - Build lists may name clan buildings (kennel: Yakuza; hidden dojo: Shinobi); another clan skips them. `upgrade` in a town list = the town hall war upgrade. In a camp, a building that needs `tier2` or `upgrade` makes the general buy the camp hall upgrade.
       - New lists (`war.general.strategies`):
         - Rush defend: barracks, watchtower x3, rifle range, clan hall, kennel, hidden dojo. Mix grunt 3, spearman 2, archer 1, special 1.
         - Rush attack: barracks, supply tents, barracks, lumber camp, quarry, rifle range, clan hall, supply tents, kennel, hidden dojo. Mix grunt 3, spearman 2, archer 1, special 1.
         - Siege defend: barracks, watchtower x2, supply tents, rifle range, watchtower, supply tents, watchtower, clan hall, field clinic, kennel, hidden dojo, foundry, supply tents. Mix grunt 2, spearman 2, archer 2, rifleman 1, brute 1, special 2, siege 1.
         - Siege attack: barracks, lumber camp, quarry, supply tents, watchtower, rifle range, supply tents, watchtower, clan hall, foundry, supply tents, barracks, kennel, hidden dojo, field clinic. Mix grunt 3, spearman 2, archer 2, rifleman 2, brute 1, special 2, siege 2.
         - Raider defend: barracks, watchtower, supply tents, rifle range, watchtower, clan hall, upgrade, stable, kennel, hidden dojo, field clinic. Mix grunt 2, spearman 1, archer 2, enforcer 1, special 1, rider 2.
         - Raider attack: lumber camp, quarry, barracks, supply tents, field clinic, rifle range, supply tents, stable, clan hall, kennel, hidden dojo. Mix grunt 2, spearman 1, archer 2, rider 3, special 1.
       - `rangedUnits` (go into houses): archer, rifleman, teppo, yumi.
       - The armory is on no list (it has no effect yet).
     - War pack by target:
       - `war.general.attack.packByTier`, by the target's town hall tier: 1200 ryo / 400 timber / 200 stone; 2400 / 600 / 300; 4000 / 800 / 400. A bot picks only targets whose pack its launch town can pay on top of `attack.keep`.
     - Walls (bot towns, peacetime):
       - `defend.wall.share`: Siege 1 (the whole ring), Raider 0.5 (the half the town's roads leave by; with no roads, the half facing the nearest town of another clan), Rush none.
       - The line runs `wall.inset` (1) cell inside the build ring. Gates first: one at each road or rail crossing (a road cell there is swapped for a gate) and at least `wall.gates` (4, times the share) spread round the line, `wall.gateGap` (8) cells apart. Then the wall, `wall.step` (40) cells per look, keeping `wall.reserve` (250) timber. Costs are the player's (`placeCosts`).
       - Starts after the town's first military building. Not during a war on the town. A finished wall is looked at again after `wall.lookDays` (1), a new tier or a war. A player's town is never walled by the general.
       - Attack: walls and gates are broken only to get in. When no way leads to the army's target with the town's gates shut, it breaks a gate or wall piece it can walk up to, the one nearest its way in (`wallReach` 8, the nearest `wallTries` 8 pieces are tried), and stays on that piece until it is through. `wall` is no longer a target kind: Siege `attack.targets` is tower, military, hall.
     - Camp digs in:
       - `war.general.attack.fortify`: after `afterSeconds` (600) of war, after a push is given up, or when at least `least` (4) defenders in sight are worth `edge` (1.3) times its own troops in ryo, the camp builds `build` (watchtower x3) before the rest of its list and the palisade ring, for the rest of the war. Applies to the player's general too (it spends only the war chest and camp stock).
       - Palisade ring (2026-12-01): `attack.palisade` = { at 0.75, margin 10 }: a rectangle `margin` outside every camp building (not gather camps, slipway, rail), sides along world x/z, gates in the middle of the side facing the town and the side opposite. Siege rings its camp once `at` of its own list stands; Rush and Raider once dug in and `at`. Pieces on water, cliffs, rail, by a building or out of the war circle are left out (the terrain closes the gap). Once it stands, new camp buildings go inside it. Broken pieces are laid again when no enemy is within 40. Cause fixed: the old straight line 55 out toward the town always hit the camp's own front buildings, so rival camps never built it.
       - Findings (2026-12-01): rival towns do wall and build stockades; in 4 soak games Siege and Raider walls came about 35 min after founding (day ~8), the first stockade about day 13 (needs Village); Rush builds neither (2026-11-16 rule).
       - Pushes are waves: troops trained during a push gather at the camp for the next. A wave is given up at `fallBack` of its size. After each push given up the next waits for `regroup` (1.5) times more troops, `regroupMost` (3) times at most and never above the troop cap. Once the camp cannot grow, the reserve joins.
       - Massing (2026-11-25, placeholders): a push needs at least the strategy's least force (attack.pushLeast: Rush 6, Raider 12, Siege 20), an early push too, and regroup times more after each beaten push (capped at the troop cap). When the general weighs the defence he counts every defender troop near the town, in houses, stockades and towers too, and each standing tower (attack.towerWorth: watchtower 120, cannon tower 240). With no ryo left to train he pushes only from attack.spentShare (0.5) of his least force. A push marches as one army: it forms up at the rally point and moves in legs (attack.march: leg 60, waits for 80% of the wave, at most 40 s), until it is near the town (80 units); defenders met on the way are fought first. march.leg 0 turns marching off.
     - Town sallies:
       - The defending army in the field goes for the war camp when it is worth `sallyEdge` (1.5) times the attacker troops it can see (in ryo), with at least `sortieLeast` troops, without waiting for `sortieAt`. It comes home when it is worth less than `sallyHold` (1) times them and rests `sallyRest` (120) seconds.
     - Camp workers and banner spot:
       - A bot plants its banner where trees and stone lie within `attack.resourceRange` of the spot (outside the town's ring) before a spot without, then on the side its hero comes from.
       - `attack.gather`: the general keeps `timber` (0.6) of the camp's gatherers on timber, `short` (0.75) on a resource whose stock is under half the other's; one worker moved per look, at most `perSpot` (3) on one spot, no spot further than `far` (450) from the camp hall. (Camp workers on their own stay on the resource they first picked.)
     - Workers:
       - Raider's "workers" target now finds worker units (they carry `workerOwner`, not `owner`).
       - An army breaking a structure first attacks enemy workers within `menderReach` (30) of it (attack and sortie).
     - Player screens:
       - General tab card hovers name roles as clan specials, siege guns and cavalry, and mention gate breaking, digging in and sallies.
     - Tools:
       - tools/test_war_general.mjs: sally, walls by strategy, pack by tier, clan specials, digging in.
       - tools/soak_war.mjs output adds walls, gates, brought, attackerUnits, defenderUnits, campBuilt; `DUMP=1` prints the troops of an unfinished war.
   - **8d-9 built 2026-11-16 (the stockade as a fortress):** garrison.js, structures.js, war_general_brain.js, frontier.json, garrison_card.js, structure_card.js, town_hover.js, town_props.js, selection_panel.js, build_tooltips.js, war_camp_panel.js, war_general_tab.js, index.html (Controls).
     - Camp generals put ranged troops not on a push into the camp stockade first, then the camp's watchtowers (4 each); they come out when a push starts (2026-11-25).
     - Health and count:
       - `buildings.stockade.garrison.hpByTier`: full health by town hall tier: 32,000 at Village, 48,000 at Town (2026-11-18, was 40,000 and 60,000; `hp` 40,000 is the fallback). `stockadeHp(data, tier)` in garrison.js; structures.js `townMax` and the garrison card use it.
       - `tiers.list[].placed.stockade`: 0, 1, 3.
       - Stockade cost by town hall tier: `buildings.stockade.costByTier`: Village 400 timber and 450 stone, Town 500 timber and 600 stone (`cost` 400 / 450 is the fallback). `buildingCost(data, type, s)` in sim/frontier/tiers.js gives a placed building's cost in a town: `costByTier` by the town's tier when the building has one, else `cost`. Placement, construction projects (rebuilds included), the general's saving check and the build tooltip use it.
       - Each stockade holds `garrison.capacity` (40). Membership is per stockade: `garrison.membersIn(town, building)`, `usedIn`, `forts`, `keyOf`; a sheltering worker carries `worker.garrisonIn` (building id).
       - Command `{ action: 'garrison', mode: 'enter' | 'leave', town, building?: <building id>, units, walk }`: with `building` that stockade; without, each unit goes to the nearest stockade with room (walking units carry `order.garrisonB`), and leave empties all of them.
     - Troops inside:
       - War troops (`e.warTroop`) hold a stockade the structure way (as a house): `e.garrison = { town | war, key, zone: true, fort: true, heal, x, z }`. The town command above sends them that way; `{ action: 'garrison', structure: <key> }` works for a stockade too. The hero, crew and workers shelter as before (`e.garrison = { town, building, key, heal }`). Both kinds share one stockade's room (`garrison.capOf(st)`, `rangeOf(st)`).
       - Every ranged unit inside a stockade shoots out during a war on its town or camp (structures.js `garrisonFire`), `garrison.reach` (5) further than from a house. Melee units inside do not fight. Troops inside heal `healFactor` times faster. Hits on them go to the stockade; when it falls everyone piles out.
     - War camp stockade:
       - `war.buildings.stockade`: cost 400 timber and 450 stone, buildTicks 1600, radius 10, max 1. Health `war.structures.campStockade` by camp hall tier: 32,000, 48,000 (2026-11-18: the same as a town stockade; was 16,000, 24,000). Fire stays 60 a second.
       - The attacker's troops go in by the structure command (Ctrl + right-click it, or Garrison selected on its building card). Not camp workers; the hero may go in off his horse (2026-11-19).
     - Generals:
       - `stockade` in a `defend.build` list = a town stockade, as many as the list names and the tier allows: Siege three, Raider one, Rush none. In an `attack.build` list = the camp stockade: Siege builds one; `attack.fortify.build` is now watchtower, stockade, watchtower, watchtower (any camp that digs in).
       - Attacking armies leave stockades for last: `pickTarget` takes a town stockade only after the strategy's targets, the other military buildings and the hall; a sortie takes the camp stockade after the camp's other counted buildings.
       - Ranged troops (`rangedUnits`) go into a stockade with room before a house (town: `garrisonRanged`; the pre-general defender `garrison.defendIn` too). At the camp, the ranged troops that are not on a push go into the camp stockade; they count toward the push and come out when it starts.
     - Player screens:
       - Garrison card: members, health and Send in / out for the stockade it was opened on. One badge per stockade. Building card: a war camp stockade has Garrison selected and Send all out. Build tooltip, camp menu text, general tab hovers and the two Controls rows on garrisons updated.
     - Tests:
       - tools/test_frontier_garrison.mjs: "garrison fortress" (health by tier, two stockades, per-stockade room, hits, leave one or all).
       - tools/test_war_general.mjs: "stockade: towns" (Siege Town builds three, Village one, ranged troops go in first, shoot out, hits land on the stockade, a fallen one lets everyone out) and "stockade: war camp" (camp builds it, ranged reserve holds it, comes out for the push).
   - **8d-10 built 2026-11-16 (generals plan their war):** war_general_brain.js, frontier.json (`war.general.attack`, Rush `attack.probes`), war_general_tab.js.
     - Siege answer: `war.general.attack.siegeUp` {build ["foundry"], siege 2}: once the town a camp attacks has a built stockade, the camp's list gets `siegeUp.build` right after its first barracks, lumber camp and quarry (the camp hall upgrade comes with the foundry), and its mix trains role `siege` at least `siegeUp.siege`. It keeps to that for the rest of the war. The strategy itself does not change.
     - Build before pushing: a camp's plan = its strategy's `attack.build` (with the siege answer). While a building of the plan is not built, the army pushes only as a probe: `attack.probes` pushes at most (general 1, Rush 1), until `attack.buildWaitSeconds` (2700) after the war began. The reserve does not join a push before then. (A patient general; a bold one, or one well ahead, may push earlier: see Temperament, 8e Built.)
     - Dig-in extras (`attack.fortify.build`) are built first when affordable, but never when paying one would leave the camp stock short of the next building of its own list; they do not hold up the rest of the list or the pushes.
     - Training keeps back the ryo of the camp hall upgrade (`war.hallUpgrade.cost.ryo`) while a building of the plan still needs the upgrade.
     - Player screens: General tab camp hover: builds its whole list before it pushes in full, with a probe before that; answers a town stockade with a foundry and siege guns.
     - Tests: tools/test_war_general.mjs "siege answer, plan before pushes".
8e. Supply and upgrades. **Built 2026-11-17** (numbers are placeholders in frontier.json and railways.json):
   - **What exists today (checked in code)**
     - Before 8e: ryo was not freight, there was no camp station or spur, the ryo badge showed the Clan treasury only, and the armory menu said Troop upgrades come later.
   - **8e-1 Ryo by train (ryo orders)**
     - A ryo order is a normal shipment order whose cargo is ryo. Source: the Clan treasury (capital station). Destinations: an own town's coffers, a defending town's war chest (only while its war is on), a war camp's war chest (needs a linked camp station). Needs an open rail route from the capital.
     - Order source pin (2026-11-25): a manual shipment order's source can be pinned to the capital, which buys it all there; a town pin still never buys.
     - Placed from the town Shipments tab (Order, Ryo) and from the war chest screens (town war window, camp hall War chest tab): typeable box "Send from Clan treasury".
     - The ryo leaves the treasury when the order is placed and shows as on the way in the Rail ledger and the war chest sources list. Cancel before loading refunds it.
     - Route: the fewest stops over the clan's connected lines, the same as every shipment today (shipments.js `route`); a train may pass through several own towns.
     - Travel: the next train from the capital, normal trip time. Ryo rides in the guard car and does not take wagon space; at most `ryoPerTrain` (data) per train, larger orders go over several trains.
     - Arrival credits the destination. If the war ended first: ryo for a camp goes back to the Clan treasury; ryo for a defending chest goes to that town's coffers. If the camp fell, undelivered ryo goes back to the treasury; a cut line holds orders until mended.
     - Same as any line: queue cap per line, blasting, robbery (robbed ryo is lost; share decided in the robbery step, maybe the full amount).
     - Auto orders go to war chests only, and only while that war is on (never town coffers in peacetime). Who: the town governor for its defending war chest; the bot general and the player's away general for camps and defending chests; rival clans the same rules. This is the one way the away general may use the Clan treasury (changes the 2026-11-15 rule "never the treasury").
       - Treasury keep line: auto orders never take the treasury below it. One clan-wide typeable amount, default 1000 (same as the lieutenant raid keep).
       - Daily cap: auto orders take at most `autoShare` (data, e.g. 25%) of the treasury above the keep line per game day.
       - Manual player orders ignore both; the box shows what the treasury keeps, red below the keep line.
   - **8e-2 Camp station and spur**
     - 2026-12-04: a clan with a castle hub can link its camp spur to the hub.
     - Blow up the line (2026-12-04, sim/frontier/rail_demolish.js): once a rival station (town or war camp) is a ruin, in a war with that clan, the hero on foot anywhere on the first 40 of track out of it can press Space for "Blow up the line": 20 s wiring, broken by any hit or step. Then 5 rail blasts run along every line at that station, 1 s apart; lines are torn up for good, nothing back, and only that station's cargo yard is emptied. The owner rebuilds the station and lays lines again at full cost; a camp re-lays its spur by itself once its station stands. Numbers in railways.json demolish.
     - Camp station: a camp building placed where a line from the clan's rail network can end. Optional; a war runs on what the hero brought.
     - Spur: lays like any rail line (rail gang look, normal link time, normal rail cost from camp stock by stretches); no camp workers needed. It runs from the camp station to the station of the nearest own town (no length limit). If the nearest own town has no station, the spur goes to the nearest own town that has one; with no station at all, no spur. Treasury ryo and other towns' cargo reach the camp through that town (station transfer), passing through as many own towns as needed.
     - Once linked it carries ryo (8e-1) and timber and stone from the clan's towns (normal shipment orders into the camp).
     - Everything that applies to normal lines applies (link time, one train, blasting, robbery).
     - The camp is still sealed from the town economy: nothing a camp gathers goes to a town.
   - **8e-3 Feeding a war chest**
     - Camp war chest: hero's pack, then ryo orders from the Clan treasury and from town coffers (per-town spare-ryo setting), by train once linked. Camp panel lists sources, e.g. "Treasury 800 · Ohama coffers 200 (on the train)".
     - Defender war chest: own town coffers any time (typeable box, built 8b). Clan treasury and other towns' coffers only by train, through a rail link to the capital (or to that town), as orders with travel time.
     - Timber and stone reach a defending town by normal shipments (already built).
   - **8e-4 Cutting the line, war end**
     - Track outside the war circle can be blasted like any line (closed 1 day, 4-day cooldown); needs rail step 6.
     - Inside the circle: the camp station and a few marked rail sections (count in data). Red on the map during a war, hover "Camp supply line: destroy to cut the camp off". Listed on the camp's morale bar (e.g. "Rail section 2 of 3 destroyed -5"). The station or any one section down cuts the camp off from the rail network (notice).
     - The camp station and the inside sections count on the camp's morale bar and must be destroyed before the defender can channel at the camp hall.
     - Camp falls: whole spur removed. Spoils = war chest plus the camp's timber and stone stock (to the town, up to storage room); the spur gives nothing.
     - Attacker wins: on capture the spur becomes a normal line to the captured town (if it has a station); on sack or burn it is torn up and half its rail cost goes back to the town it ran to. After a capture the owner can tear it up any time (half its rail cost back).
   - **8e-5 Bots and the general**
     - Every bot camp (all strategies) builds the camp station and spur as soon as it can; Raider leans on supply.
     - Generals order refills (ryo, timber, stone). Treasury ryo only during a war, above the treasury keep line and within the daily cap; town coffers as before (down to the general's keep line).
     - Defending generals target the camp station and marked sections.
   - **8e-6 Ryo badge by location**
     - HUD badge shows the local pot: city = Clan treasury; inside an own town's ring = "<Town> coffers"; inside a war circle = War chest (red-banner badge). Hover lists all three.
   - **8e-7 Armory upgrades**
     - Bought at the armory (camp or town), war only: reset when the war ends, like the troops.
     - Troops only; hero and crew are not affected.
     - Four unit groups: melee, ranged, mounted, siege. Two tracks each: Weapons (+5% damage per level) and Armor (+5% defence per level), 3 levels (max +15%). Cost per level (placeholder): 100 / 200 / 300 ryo from the war chest plus 100 timber and 100 stone, 60 s each. Generals buy them by strategy.
     - No iron for now. Iron (planned 6th resource for rifles, cannons and armory upgrades) is not built: revisit in a later phase (note also at the iron line in Loop 3 resources).
     - Unit groups: Melee: grunt, spearman, brute, enforcer, irezumi, kunoichi, dog handler. Ranged: archer, rifleman, teppo, yumi, geisha. Mounted: sword rider, mounted pikeman. Siege: cannon, wooden cannon, gatling, fire bomber.
   - **Not in 8e (decided elsewhere)**
     - Train robbery and blasting gameplay: next step after 8e.
     - Foreign mercenary pistolmen: after 8e (needs pistol clips).
     - War balance (length, broke sides, stockade stalls): after 8e, playtests first. No surrender step for broke rival sides.
     - Generals weighing how much to spend and how much a town matters: later idea.
     - Hero and crew war stat blocks: review at the end of the war build.
   - **Built (2026-11-17)**
     - Ryo orders: `{ type: 'frontier', action: 'ship', mode: 'ryo', from: 'treasury'|townId, into: 'coffers'|'chest', to, war, amount }`; ryo leaves its pot when ordered, rides the guard car (`railways.ship.ryoPerTrain` 2000, `ryoMin` 10), Cancel (`mode: 'cancel'`) refunds what is not loaded. Into 'coffers' is manual only.
     - Auto ryo: `mode: 'autoChest', war` (generals) and the town governor for its defending chest. Treasury keep line `clan.treasuryKeep` (default `war.supply.treasuryKeep` 1000, command `mode: 'treasuryKeep', ryo`), daily share `war.supply.autoShare` 0.25, refill when the chest is below `chestLow` 300 by `refill` 500, one open at a time.
     - Camp station: camp building `camp_station` (cost 300 timber, 200 stone, max 1; rebuilt for the same cost). Once built the camp lays its spur to the nearest own town with a station; spur cost from the camp stores at `railways.link.campCostPer100` (8 timber, 3 stone per 100; stone stands in for goods, camps hold no goods). Station menu: progress, cost, waiting reason, linked or cut status, "Order timber and stone" rows into the camp stock.
     - Supply line: `war.supply.sections` 3 short pieces in a row just outside the camp (camp buildings `rail_section`, health `war.structures.camp.rail_section` 800): the first starts `sectionStart` 60 along the track from the camp station, each `sectionLength` 30 long with `sectionGap` 10 between (squeezed to fit when less track lies inside the war circle). Hit anywhere within `sectionWidth` 3 of the red piece (hit boxes along it). Drawn red on the island, World map and minimap; morale weights `camp_station` 15, `rail_section` 5. The camp station or any one section down cuts the line: notice to both sides, open orders to the camp cancelled, ryo in yards and trains back to its pot. Trains run again only when the station and every section stand.
     - Rebuild: a ruined camp station or section is rebuilt in place from the camp station menu ("Supply line down" rows, command `{ type: 'frontier', action: 'campRebuild', war, building }`); it becomes a site built by camp workers. Section cost `war.supply.sectionCost` 60 timber, 20 stone, `sectionBuildTicks` 400. Cancel before work refunds and leaves the ruin. A ruined station or any section cannot be erased.
     - Camp ruins: a ruin takes no building slot (only a look until erased); placing over one says "Erase the ruin first". A ruin's own menu says the same.
     - Tip: a player defending against a camp gets a one-time callout when that camp's spur links (news `supplyLineTip`, once per clan). No notice.
     - War end: camp fell or attacker surrendered = spur removed, spoils include the camp timber and stone up to the town's storage room (also in the war-end news); capture = the spur becomes a normal line to the captured town (spur flag); sack or burn = torn up, `war.supply.spurRefund` 0.5 of its cost back to the town it ran to. Captured spur: "Tear up" row in that town's station menu (rail `mode: 'tear'`), same half back.
     - War chest screens (camp hall War chest tab, town war window War chest tab, src/war_chest_send.js): Send rows for the Clan treasury and up to 3 own towns' coffers (typeable box + Send), "Keeps N" red below the keep line, greyed with the reason when no rail line reaches the chest; "On the way" list with Cancel; sources line.
     - A war camp's spur lays in 4 minutes (railways.link.campSeconds; town lines stay 10 min); its drawn track and rail gang keep up with the true progress (2026-11-25). The camp station menu has tabs Spur, Ryo (send ryo by train from the treasury or town coffers into the war chest) and Orders (rail ledger for the camp). The War chest tab only shows the chest and points to the station (2026-11-25; replaces sending ryo from the camp hall War chest tab).
     - Camp worker swing (2026-12-03): camp workers swing at a spot for at least war.camp.swingTicks (120 ticks, 6 s; town workers 2 s); the load grows by the same share of the trip, so camp income is unchanged. Hammer taps also play for sleeping workers drawn near the camera (render/sound.js drawnWorkers).
     - Camp hall fixes (2026-11-25): a camp hall upgrade adds its extra health (8000 to 12000), so a damaged hall keeps only the damage it took; the camp stockade too. Sheltering camp workers gather in an arc in front of the camp hall (war.structures.shelter.campFront, 6 past its radius), not at its centre. Workers the player has selected never auto-shelter (others still run in when an enemy is near) and a hand order brings a sheltering worker out (narrows the 2026-11-19 auto-shelter rule). Shelter button: noren curtain icon over the hall (town_hover.js); camp hall menu Shelter tab (src/camp_shelter_tab.js).
     - Camp worker cap by camp hall tier (2026-11-25): war.camp.workerCapByTier [24, 40], before and after the camp hall upgrade (workerCap 24 stays as fallback); src/sim/frontier/camp_worker_cap.js, used by hiring (workers.js), the camp panel and the war coin.
     - Polish (2026-11-25):
       - Arrow and pellet tracers: watchtower arrows and arrows shot from inside a stockade draw a faint, see-through trail; rifle shots from a stockade draw a short pellet trail. All three arrows of a tower volley are drawn (before, only one showed). Look only (src/render/crewfx.js TRACER).
       - Stockade firing slots (2026-11-25): a stockade still holds 40, but only 12 ranged units inside shoot at once (buildings.stockade.garrison.firingSlots, the first by id); the rest shelter and heal. Town and war camp stockades.
       - Riders can garrison (2026-11-25): the hero, crew and troops on a horse get off and go inside a stockade, tower or house. Cavalry units still cannot garrison.
       - Camp building costs cut 25% (2026-11-25): every war camp building (war.buildings) costs 25% less, rounded to 5 (barracks 110 timber 45 stone, stockade 300/340, camp station 225/150, palisade piece 4, gate 30, and so on). The camp hall upgrade has its own cost, war.hallUpgrade.campCost: 225 timber, 190 stone, 300 ryo. Town buildings and the town hall war upgrade are unchanged.
       - Training times cut 25% for all war units (2026-11-25): every war unit's trainTicks (war.units) is 25% lower, ships, cannons, Gatlings and clan specials included; camps and towns both train from these. The 8d "train times x2" rule is now 1.5x the pre-8d times. Examples: grunt 300 (was 400), rifleman 450, cannon 900, warship 1800, transport 1350.
       - Train deaths: a unit run over by a train drops to 0 health (its bar goes as with any death), the hit sprays the usual blood and plays the death thud.
       - Worker rings: your workers' green team ring (town and camp) has a thin pale brass full ring just outside the arcs, with a dark gap between them; brighter zoomed out.
       - Stockade art: all three tiers drawn 8% smaller with shear -0.2 so they sit in their 2x2 footprint (town and war camp).
       - Train loot at a war camp: cashing stolen ryo at a war camp adds it to the war chest; koban coins fly from the camp to the War chest badge, the badge blooms gold and "+N ryo, stolen chest" shows beside it.
       - Dog handler, Loose the dogs: dogs run at speed 7 (was 10, then 8.5; 7 since 2026-11-28 so they are easier to see); loosed dogs have a thin lamp-gold glowing outline and a soft painted glow under them (2026-11-28).
       - Capture moment: at morale 0 the ruined hall your hero can take pulses slow pale gold (soft gold edge, timbers lit a little, faint gold light on the ground) until a channel starts. The capture banner is dyed in the victor's clan colour with the clan seal, at 0.95 of the art's size (was 1.6), still rising with the channel. On completion the hall flares gold for about 3.5 s, the town fireworks go off, and for 8 s the war bar shows "<Town> captured / The town is now yours" (player's own captures only).
       - Fireworks (town tier-ups and captures): gold chrysanthemum bursts, about a third in the town owner's colour (the victor's on a capture); a rocket about every 13 ticks for fireworksTicks; a little see-through. A tier-up still names the new tier over the hall.
     - Shipments tab: "From Clan treasury" ryo row (typeable box + Send into that town's coffers), greyed "Needs a line" without a route from the capital; open ryo orders show "from the Clan treasury" or "from X coffers". Rail ledger names: "Siege of X camp", "X war chest".
     - General tab: Clan treasury keep line row (typeable box, hover explains auto orders and the daily share).
     - World map: hovering a standing red section reads Camp supply line: destroy to cut the camp off (rail_map.js supplySectionAt).
     - War bar: morale hover lists each loss line ("Rail section 2 of 3 destroyed -5") and what is left.
     - Ryo badge (src/ryo_badge.js): war circle = War chest, inside an own town's ring = "<Town> coffers", else Clan treasury; hover lists all three plus ryo on the train.
     - Armory (src/sim/frontier/war_armory.js, menu src/war_armory_menu.js): command `{ type: 'frontier', action: 'armoryUp', war, group, track }`; data `war.armory` (levels 3, step 0.05, seconds 60, cost 100/200/300 ryo + 100 timber + 100 stone); `war.units.<unit>.group`. Ryo from the war chest, timber and stone from the camp or town stock; works only while the armory stands; one at a time per side; applies to that side's troops of the group, those already out too (`warUp` damage and taken in stats.js). Gone at war end.
     - Generals (war_general_brain.js): every bot camp builds `camp_station` when the clan has a town with a station (Rush second, Siege after the quarry, Raider first); refills the chest (treasury auto order within the share, else coffers down to the keep share) and orders timber and stone below `general.attack.supply` (timberLow 200, stoneLow 120, order 200; Raider 400/250/400); buys armory levels for the group with the most troops while above `general.armory.reserve` (300 ryo, 150 timber, 100 stone); defenders target the camp station, then sections, before other buildings. A cut supply line is mended before the rest of the plan (station first, then sections, one at a time, keeping `general.buildReserve`). A ruin is a gap in the build plan again: in plan order, when paid for, the general erases the ruin and builds the same type on its spot.
     - Tests: tools/test_ryo_freight.mjs, test_camp_spur.mjs, test_armory_upgrades.mjs (new); test_war_general.mjs "8e-7 supply line" block; test_shipments_tab, test_town_war_panel, test_war_general_tab, test_camp_menus extended; test_camp_spur.mjs also covers short pieces, hit boxes, any-break cut, rebuild, cancel, no erase, ruin slot and reason; test_war_general.mjs "mending" (section rebuilt, ruin cleared and rebuilt on its spot). bench_war default fingerprint unchanged (dd6135a9); with generals now 734fa79a.
     - Generals, supply tents (2026-11-17): while a side is at its troop cap with ryo to train more (memory `capped`), its general places the next supply tents before the rest of its plan (town: `place`, camp: `campPlace`; one at a time, up to `war.buildings.supply_tents.max` 6 = troop cap 58).
     - Generals, build on (2026-11-17): after its strategy's own list (`defend.build`, `attack.build`) a general goes on with supply tents up to their max and then `general.buildOn` (armory, field_clinic, watchtower x2, barracks, rifle_range, watchtower x2), on top of what the list names; a type at its max is skipped. A camp gets the camp hall upgrade the armory needs. A town at peace builds only the supply tents of this tail; the rest once a war is on it. The tail never holds a push back (`left` counts the own list only). The camp's palisade line comes after the own list, before the tail; short of timber the camp saves for it.
     - Generals, town hall war upgrade: a town at war does not wait on the hall upgrade it cannot pay (the coffers feed the chest); the rest of its list goes on, and the upgrade is bought when the coffers can pay it. At peace it saves for it as before.
     - Generals, ryo by train (`chestByTrain` in war_general_brain.js): while the chest holds less than `war.supply.chestLow` that it can spend (a camp's chest less the camp hall upgrade's ryo it keeps back), one open auto order from the Clan treasury (keep line, daily share, refill unchanged) and, beside it, one order from an own town's coffers down to the general's keep share, sized to what it can spend (free troop places x `general.troopRyo` 120, at least `refill`, at most `railways.ship.ryoPerTrain`). A bot's defending town also draws on the clan's other towns' coffers; a player's defending general does not.
     - Generals, timber and stone by train: a linked camp orders while stock plus what is on its way is under the larger of its low mark (`attack.supply.timberLow` / `stoneLow`) and the cost of the building it is saving for (memory `want`) plus `general.buildReserve`; an order is at least `supply.order`, and all its open orders stay within the line's queue (`railways.ship.queueTrips` trainloads).
     - Generals, selling (bots only): a defending bot town whose chest is under `chestLow` sells what it can spare above the town's keep amounts at the capital by train (`general.sell`: goods, stone, timber; the best paying first, a trainload at a time, one sale open at a time).
     - Shipments fix: an open ryo order into a town or camp no longer counts toward that place's goods queue (`queueTrips`); ryo rides the guard car.
     - Dev save `war_defend_yakuza` (tools/make_dev_save.mjs, replaces `rail_test_kuroda`): Yakuza town Tetsumichi with a station, a line to the capital, barracks, rifle range, 2 watchtowers, supply tents and average stock (food 3000, timber 1500, stone 800, goods 300, capped by storage; 2500 ryo, of which 1000 is in its war chest). A Kuroda bot town at tier 2 with a station and a capital line has declared war on it: its camp holds the tier-2 war pack (2400 ryo, 600 timber, 300 stone), a barracks and a camp station, and its spur is linked with the 3 red sections standing.
     - tools/soak_war.mjs: `RAIL=1` gives both towns a station and a line to the capital and adds `line: { linkedMin, cuts, cutMinutes, station, spur }`; `TREASURY=n` starts both clans' Clan treasury at n ryo; `attackerUse` / `defenderUse`: `{ ryoByTrain, goodsByTrain, capPeak, tents, armory, chestLeft }`.
     - Tests: test_war_general.mjs "supply tents on demand" (camp), "bot defence" (town tents beyond its list, bigger cap), "supply line, armory, mending" (coffers order beside the treasury order, orders within the queue, tents after the list); test_ryo_freight.mjs (goods order beside an open ryo order). bench_war fingerprints unchanged (dd6135a9; generals 734fa79a).
     - Rebuild in war (2026-11-17): the `rebuild` command works while a war is on the town (the reject "not while a war is on this town" is gone). Cost, builders and the ruin card are unchanged. A rebuilt building counts on the town morale bar again.
     - Generals, town rebuild (`rebuildTown`, `townRuins` in war_general_brain.js): a defending general rebuilds one ruin at a time: a ruined station first, then ruined military buildings and stockades in the order of `defend.build` (types not on the list last), when the town stores hold the cost plus `general.buildReserve`. While a ruin of the plan stands, nothing later in the plan is placed (supply tents at the troop cap excepted).
     - Town station cut (rail.js `townStations`): while every station of a town is a ruin, each finished line at that town is closed (`closed`, `cutBy: 'station'`, `cutAt`); routes through the town are blocked; the line opens when a station is built again. Notice to the line's owner, the town's owner and attackers at war with the town: "<Town> has lost its railway station: no trains run there until it is rebuilt".
     - Trains on a closed line (camp supply line cut, or town station cut): a train at a station stays there; one on the way runs to the next station and stays; its cargo stays aboard (`held`) and is unloaded when the line opens.
     - Cut lines hold orders (2026-11-17): open orders into a cut camp or through a closed line stay open; cargo on a train or in a yard waits; all carries on when the line opens. Nothing is refunded at the cut. A war that ends first settles them as before (unloaded ryo back to its pot, ryo on the way to the town coffers or the treasury).
     - Auto refill and the camp hall upgrade: the `autoChest` ship command takes `held` (ryo of a camp chest the general keeps back for the camp hall upgrade, at most `war.hallUpgrade.cost.ryo`); the chest counts as below `war.supply.chestLow` without it, so a camp saving for the upgrade still gets its treasury refill.
     - UI: station menu lists a closed line as "To <place>" with "Line cut: no trains until it is rebuilt" and no boarding; the ruin card of a station adds "No trains run here until it is rebuilt"; War chest tab "On the way" rows show "line cut: waiting"; camp War chest tab and camp station menu say orders wait until the line is mended.
     - tools/soak_war.mjs: the attacker's launch town starts with the same stock as the defender's town and holds just the war pack plus `attack.keep` when its hero packs (`ATTACKER=<size>` or `ATTACKER=rich` changes it); output adds `launchTown`, `defenderTown` (ryo, timber, stone when the banner goes up) and `town: { ruined, rebuilt, stationDownMinutes }`.
     - Tests: test_town_military.mjs (rebuild during the war, bar rises again); test_ryo_freight.mjs (station cut: lines closed, route blocked, train held, order waits and arrives after the rebuild); test_camp_spur.mjs (order into a cut camp waits and arrives once the line is mended; auto refill with `held`); test_war_general.mjs "bot defence" (the general rebuilds a ruined watchtower during the war).
     - Train load: `railways.ship.wagonLoad` 120 (was 60): 240 a trip with the 2 goods wagons; the on-order cap per line is `queueTrips` 3 trainloads = 720. `ship.sell.batch` 240 (was 120). `ship.ryoPerTrain` 2000 unchanged.
     - 2026-11-23: goods wagons carry 240 each (`wagonLoad`, was 120, 2026-11-17), so a train carries 480 and the order queue cap is 1440; ryo per train unchanged at 2000.
     - 2026-11-23, last resort: when a town's workers cannot bring in more of a resource under its keep line, the rail clerk's auto-buy budget for it is `railways.ship.budgetShare` (5%) of the town's ryo, at most one trainload's price; a typed budget stands.
     - Camp sales: a linked war camp sells timber, stone, food or goods from its stores at the capital by train (ship command `mode: 'sell'` with `town: 'camp:<war id>'`). The amount is held in the camp stores (`camp.reserved`) until a train takes it; it pays `ship.sellPrice` each into that side's war chest on arrival (war chest source "Sold at the capital"), into the Clan treasury if the war has ended. The order ends with the war like other camp orders. Camp station menu: "Sell to the capital" button opens one row per resource with a typeable amount box and Sell.
     - Camp buying: a camp order may carry a ryo offer (`ryo`, from the war chest); when no own town can spare enough, the rest is bought at the capital at `ship.buyPrice`, paid from the war chest at once. Ship command `mode: 'offer'` sets the offer of an open order (any town or camp order). Camp station menu: "Buy at the capital" box under the order rows (ryo from the war chest each new order may spend; 0 = towns only).
     - Bot towns feeding their camp: a bot's town fills its own camp's timber and stone orders down to `war.supply.botCampKeepShare` 0.25 of its storage instead of its keep amount; other orders, and a player's towns, keep the keep amount.
     - Generals, camp buying and selling (`campSupply`): a new camp order carries an offer for what the clan's linked towns cannot spare (buy price, war chest above `war.supply.chestLow` and the camp hall upgrade's ryo it keeps back); an open camp order no town has filled for `attack.supply.buyAfterSeconds` 60 gets one (`mode: 'offer'`). Stores beyond what the rest of the plan still needs (memory `planNeed`: buildings not standing, the camp hall upgrade), the low marks and `buildReserve` are sold, the better paying first, a trainload at a time, at least `attack.supply.sellMin` 100, one sale open, never a resource it has on order.
     - Governor overflow sale (`ship.overflow`): timber and stone are sold only when the store is full (`at` 1, within 1 of storage), down to `downTo` 0.9 of storage and never below keep, one open sale per resource; never while a war is on the town or while it fills a war camp's order. Food is never sold on its own; the goods sale at `sell.aboveShare` 0.7 is unchanged.
     - Tests: test_camp_spur.mjs (camp sale into the war chest, camp buy from the war chest, offer on an open order, bot camp keep share); test_shipments_clerk.mjs (overflow sale: only when full, not in war, food never, one at a time).
     - Temperament (2026-11-17): at war start each side's general is `bold` or `patient` (`warGeneral.temper(war, side)`, kept on `war.temper`, rolled from the game seed). Odds: the strategy's `attack.bold` (rush 0.7, raider 0.5, siege 0.25), else `war.general.attack.bold` 0.5. A patient general builds its list before a full push (8d-10). A bold one pushes in full once it has `attack.boldReady` troops (10) with that many ranged (2). Any general pushes in full early when its troops are worth `attack.edgePush` (1.5) times the defenders it sees within `attack.scout` (600) of the town (by ryo, war chest unseen). No early push into a town with a stockade before the camp has siege guns. Probes and the fall back (`attack.fallBack` 0.35, then regroup) are unchanged. Memory `early`: 'bold' or 'edge'.
     - Camp stock (2026-11-17): a general counts as needed (`planNeed`) only the timber and stone of the next `attack.supply.planAhead` (2) buildings of its plan that are not standing, plus the camp hall upgrade when one of them needs it; stores beyond that, the low marks and `buildReserve` are sold at the capital (as before).
     - Bot founding (2026-11-17): a bot does not leave to found its town before its Hero group holds `founding.bots.heroCrew` (2) standing crew; while it is short it does not save, so it may hire.
     - Player's defending general (2026-11-17): fills the war chest by train from the player's other linked towns too, never below each town's keep line (`warKeep`, default `keepShare`). Treasury rules unchanged.
     - Raider and supply lines (2026-11-17, Raider only): `strategies.raider.defend.lineRaid` {party 3, home 3, giveUpSeconds 150, restSeconds 180}: while the defenders are not strong enough to sortie, `party` troops (riders first) go to break the war camp's supply line (camp station first, then the nearest rail section) while at least `home` stay home, resting `restSeconds` after each raid (memory `raid`, `raids`, mode `lineRaid`). `strategies.raider.attack.targets` starts with `station` (the town's railway station; a ruined station closes its lines).
     - Breaches in war (2026-11-17): the owner of a player town may build a wall or gate piece over a breach during the war, at normal cost (placement.js). A bot clan's town still waits for the war's end; its general does not rebuild breaches.
     - Camp stock writes: war_armory.js and war_end.js change camp stock only through `addCampStock` (frontier_lint).
     - Tests: test_war_general.mjs (temperament roll kept, seeded, odds by strategy; bold push before the list is built; no early push into a stockade before siege; planNeed only the next buildings, spare stock sold; the player's defending general orders ryo from his other town within its keep line); test_structures.mjs (a player builds over a breach during the war, a bot town does not).
   - **Build steps** (each step is a checkpoint: game runs, nearby Node tests pass, nothing half-edited, one-line note to the coordinator. New or changed controls go in the Controls panel and keybinds.js in the same step. Mock before each new panel or visual. Backups of replaced files in to_delete/_8e/.)
     - 8e-0 Mocks (reviewed before the screens are built):
       - Camp hall War chest tab and town war window: "Send from Clan treasury" and "Send from <town> coffers" typeable boxes, what the pot keeps (red below the keep line), sources list e.g. "Treasury 800 · Ohama coffers 200 (on the train)".
       - Treasury keep line box (General tab).
       - Camp station building and marked rail sections in red on the map, with hover.
       - Ryo badge in city / town ring / war circle, hover with all three pots.
       - Armory menu: four groups x Weapons / Armor, level pips, cost, war-only note in the hover.
     - 8e-1 Ryo as freight (sim):
       - shipments.js: an order may carry resource `ryo`, source Clan treasury (capital station). Destinations: own town coffers (manual, any time), a defending town's war chest (during its war), a camp war chest (needs a linked camp station, 8e-4).
       - Ryo leaves the treasury when the order is placed (world/clan change, reason "ryo by train"); Cancel before loading refunds it.
       - Ryo rides in the guard car, takes no wagon space; `railways.ship.ryoPerTrain` (data) per train; larger orders over several trains. Route: fewest stops, as today (`route`).
       - Arrival credits the destination. War over first: a defending chest's ryo goes to that town's coffers; a camp's goes back to the treasury (same as camp chest leftovers). Camp fell: undelivered ryo back to the treasury. Line cut: orders wait (Cut lines hold orders, 8e Built).
       - Rail ledger shows ryo orders and losses; robbery hook `shipments.rob` covers ryo (share set in the robbery step; robbed ryo is lost).
       - Town coffers as a ryo source too (manual orders from a town's Shipments tab to another own town's defending chest or a camp).
       - Save, snapshot (own orders only), parity test.
       - Tests: tools/test_ryo_freight.mjs (place, refund, guard car cap, split over trains, arrival to coffers / defending chest, war ended in flight, cut line refund).
     - 8e-2 Treasury keep line, daily cap, auto ryo orders (sim):
       - Clan setting `treasuryKeep` (default 1000, command `{ type: 'frontier', action: 'treasuryKeep', ryo }`), `war.supply.autoShare` (0.25) of treasury above the keep line per game day for all auto ryo orders.
       - Auto orders to war chests only, only while that war is on. Who: the town governor for its defending chest; bot general and the player's away general for camps and defending chests (only exception to "never the treasury", changed 2026-11-16); rival clans same rules.
       - Town coffers as auto source: down to the general's keep line (8d `warKeep`, the per-town spare-ryo setting).
       - Manual player orders ignore keep line and cap.
       - Tests: keep line never crossed by auto orders, daily cap resets per game day, no auto orders outside a war, away general only while away and at war.
     - 8e-3 Ryo order screens:
       - Shipments tab: Ryo in Order (Simple and Advanced), source Clan treasury or another town's coffers.
       - War chest screens (camp hall War chest tab, town war window War chest tab): send boxes from Clan treasury and from each linked town's coffers, keeps-line text, "Needs a rail line" greyed state.
       - General tab: Treasury keep line box (typeable) with hover explaining auto orders and the daily cap.
       - Rail ledger: ryo rows. Controls panel rows if any new control.
       - Tests: tools/test_shipments_tab.mjs, test_war_general_tab.mjs extended.
     - 8e-4 Camp station and spur:
       - Camp building `camp_station` (war.buildings: cost from camp stock, max 1, health; art stand-in = town station art until camp art). Optional for every war.
       - Spur: a rail link from the camp station to the station of the nearest own town with a station (no length limit); none = refused "Needs one of your towns with a station". Route finder as for town lines (rail_route.js). The camp acts as a rail node (link end = camp id).
       - Laying: exactly like any line: the usual rail gang look and 10 min link time, normal rail cost (`costPer100`) paid from camp stock by stretches. No camp workers needed.
       - Track cost (2026-12-04): 8 timber + 3 stone per 100 (stone for the track bed; was goods). railways.json link.costPer100.
       - Once done: one train like any line; station transfer at the town so cargo from the capital and other towns reaches the camp.
       - Everything for normal lines applies (link time, blasting and robbery when those exist). Nothing gathered at a camp goes to a town.
       - Camp hall menu: station card; build bar place tool. Controls row if new.
       - Tests: tools/test_camp_spur.mjs (place, nearest station town, payment from camp stock, laying, train runs, refused with no station town).
     - 8e-5 Feeding the camp:
       - Shipment orders into a camp: timber and stone from the clan's towns into camp stock (normal sources, never below keep), ryo into the war chest (8e-1).
       - Camp panel sources list ("Treasury 800 · Ohama coffers 200 (on the train)").
       - Defender: treasury and other towns' coffers reach its chest only by train through a link to the capital (or that town); timber and stone by normal shipments.
       - Tests: camp order delivery, sources list in the snapshot.
     - 8e-6 The supply line in war:
       - Marked rail sections inside the war circle (`war.supply.sections` count, health in data); attackable by the defender's troops, hero and crew like buildings.
       - Red on the World map and minimap during the war; hover "Camp supply line: destroy to cut the camp off".
       - Morale bar: camp station weight and per-section weight (`war.morale.weights.camp_station`, `rail_section`; e.g. "Rail section 2 of 3 destroyed -5"). They must be down before the defender can channel at the camp hall.
       - The station or any one section down: notice "camp cut off from the rail network"; orders to the camp wait and carry on when the line is mended (Cut lines hold orders, 8e Built).
       - Track outside the circle: blastable once rail step 6 exists (no work here beyond leaving the hook).
       - Camp falls: whole spur removed; spoils = war chest to town coffers plus camp timber and stone to the town's stock up to storage room, the rest lost; the spur gives nothing (war_end.js campFell / attackerSurrendered).
       - Attacker wins: on capture the spur becomes a normal line to the captured town (if it has a station); on sack or burn it is torn up and half its rail cost goes back to the town it ran to. After a capture the owner can tear it up any time (Tear up on the line, half its rail cost back to that town).
       - Tests: test_war_end, test_war_morale, new section tests.
     - 8e-7 Bots and generals:
       - Every bot camp (all strategies) builds the camp station and spur as soon as it can; Raider leans on supply.
       - Generals order refills: ryo (treasury per 8e-2, coffers per 8d keep line), timber and stone into camp stock.
       - Defending generals target the camp station and marked sections.
       - Generals buy armory upgrades (8e-9) by strategy.
       - Tests: test_war_general.mjs "supply line"; soak_war a few seeds; bench_war fingerprint updated.
     - 8e-8 Ryo badge by location:
       - ryo_badge.js: city = Clan treasury; inside an own town's ring = "<Town> coffers" (chest look); inside a war circle = War chest (red-banner look). Hover lists all three.
     - 8e-9 Armory upgrades:
      - Condensed (2026-11-25) to two tracks for all troops: Weapons (+5% damage a level) and Armor (5% less damage taken a level), 3 levels each; ryo halved to 50/100/150, timber and stone 100/100 unchanged. Old saves fold per-group levels into one (best level of each track).
       - Bought at a built armory (camp, or town during a war on it), war only: reset when the war ends.
       - Troops only; hero and crew unaffected.
       - Groups: melee (grunt, spearman, brute, enforcer, irezumi, kunoichi, dog handler), ranged (archer, rifleman, teppo, yumi, geisha), mounted (sword rider, mounted pikeman), siege (cannon, wooden cannon, gatling, fire bomber). `war.units.*.group` in data.
       - Two tracks per group: Weapons (+5% damage per level) and Armor (+5% defence per level), 3 levels (max +15%). Cost per level (placeholder, data): 100 / 200 / 300 ryo from the war chest plus 100 timber and 100 stone from camp or town stock, 60 s each. No iron (revisit later).
       - Applied in the war stat block for every troop of that side and group, including troops already on the field.
       - Armory menu cards; general buys them (8e-7).
       - Queue (2026-11-18): one upgrade in the work per side, up to `war.armory.queue` (5, the one in the work included) queued, each paid when queued. A waiting one cancels for its full price; later levels of the same track in the queue are cancelled and refunded with it. Command `armoryCancel { war, index }`. Bot generals still buy one at a time.
       - Tests: tools/test_armory_upgrades.mjs (buy, cost, applies to group only, not hero/crew, reset at war end, both camp and town).
     - 8e-10 Checkpoint end:
       - All tests touching changed code, bench_war, a short soak, dev save war_test_yakuza rebuilt.
       - Doc proposal: docs/frontier_build_steps.md 8e "Built" notes, docs/controls.md rows; sent to the coordinator.
After 8e: foreign mercenary pistolmen (needs pistol animation clips). Waiting: gun cavalry.

## Phase Z: Zones and castles (planned, not built)

Design: `frontier_campaign_plan.md`, Zones, castles and campaign win (2026-11-19). Rough steps; each gets a card when its build plan is agreed:
1. Zone data and the zone control rule, with tests. No visible change.
2. Zones on the M map and a zone goal.
3. The default castle, first at the East Plains site for the player; it takes over the frontier jobs of today's capital point (rail hub, selling, arrival).
4. Rival castles at their sites and rival expansion: more than one town, the 2 per zone cap, the three campaign strategies. The goals pass stopgap (rivals settle 2,500 to 4,500 from the player's first town) comes out here.
5. The 4 of 6 gate, castle sieges, a clan being out, empty towns and claiming them.
6. Choosing a start: the home pick on the new campaign screen and the ship ride between the city and any castle. Starts with a check of how much code assumes the east capital point is the frontier hub.
7. Later content, one piece at a time: the hand-designed castle for each site, rings, moat and drawbridge, castle art.

### Phase Z built so far (2026-11-19 to 2026-11-20)

Zone data and caps, the zones map, the default castle with its rail hub, rival castles and rival expansion, and the ship ride are built. What is not built yet is listed at the end.

**Castle (first default layout, v5; replaced by v6 below)**

- Data `data/castle_default.json` version 2: 36 by 43 cells of 11 units. Outer wall with moat on three sides, sea side with a plank dock, drawbridge and land gate, rail gate and rail bridge, inner terrace (level 1) and keep terrace (level 2), each reached by one land bridge. Terrace edges are thin cliffs on the cell line and cannot be broken.
- East Plains castle stood at (13055, 2125) with v5, dock toward the sea. Site S47 is closed.
- A castle is a settlement with `capital: true`, so town rules for economy, governor, zoning, founding limits and war targets skip it.
- Shooters on a higher terrace reach 15 percent further per level (placeholder).

**Watchtower garrison**

- Watchtowers can be garrisoned in towns, war camps and castles: 4 troops, plus 4 reach while inside (placeholders, `frontier.json` `war.structures.zoneGarrison.byType`).
- Bot defenders put ranged troops in watchtowers as they do in houses.

**Rail hub at the castle**

- A clan with a castle has its rail hub at the castle station. The node is still called `capital` in orders, shipments and saves.
- The line leaves the station, passes the rail gate and crosses the rail bridge. Trains are boarded and left at the castle station on the island.
- Lines laid to the city before the castle stood are routed to the castle once.
- A clan with no castle (rivals, until rival castles are built) keeps the city end.

**Campaign zones in play**

- Cap: a clan may found at most 2 towns in one zone. The site list says "Zone full". Founding on foot is held to the same cap. Captured towns count toward the 2.
- Castle sites (S55, S43, S56, S41) and S47 are closed to founding.

**Rival campaign**

- Data: `data/campaign_zones.json` `rivals`. Code: `sim/frontier/rival_campaign.js`. Saved in `state.frontier.rivals`.
- Each rival rolls a home zone (never East Plains, never Sutra Heartland) and one hidden strategy at the start of a campaign.
- First town: the boss's own trip, to a site in the home zone.
- Later towns: the clan pays the permit, the settlers and the founding cost from its treasury. The settlers land at the home harbour, run to the site and found the town with the normal founding rules. They are real units. If fewer than the minimum arrive, the trip is lost and the founding cost comes back.
- Site order: home zone first, then zones touching it, then onward. A site with no way to it on foot is skipped.
- No settlers are sent while one of the clan's towns is under attack.
- Strategies (placeholders): Expander founds every 3 days up to 8 towns and starts no war while it can still found. Fortress founds every 6 days up to 5 towns and starts no war with under 3000 ryo in the treasury. Warlord founds 2 towns, then goes to war, and picks the least defended town it knows.
- A rival's general only targets towns it knows: towns in zones where it has a town or its home, zones touching those, and towns of any clan that attacked it.
- A clan that lost every town founds again from home the same way.

**Rules replaced (from 2026-11-19)**

- The 2026-11-09 rule "a clan's last town can only be sacked" is gone. Any town can be captured, sacked or burned.
- The 2026-11-19 stopgap that made rivals settle 2500 to 4500 from the player's first town is gone.
- The war goals (news of rival towns, pack a war chest, declare war) now wait until a rival town stands in a zone where the player has a town, or in a zone touching one.

**Tests**

- `tools/test_castle_rail.mjs`, `tools/test_tower_garrison.mjs`, `tools/test_rival_campaign.mjs`. Updated: `test_castle`, `test_bot_founding`, `test_war_end`, `test_war_terms`, `test_war_general`.
- Tests that need the castle, zones or rival campaign must pass `castleBlueprint` and `campaignZones` in the frontier options.

**Not built yet**

- Castle sieges (the 4 of 6 gate, a clan being out, empty towns). Start pick on the new campaign screen.
- Per-strategy town build order (Fortress walls first, Expander light defences).


**Rival castles (Z5)**
- Each rival's castle stands at its home zone's castle spot from the start of a campaign, the default layout turned so its dock faces the sea. Spots (`data/campaign_zones.json`): Northern Thaw S55 area, Southern Wilds S43 area (S37 closed), Red Desert S56 area, Western Reach S41 area. No town may be founded within 900 of any castle spot (`castleSpacing`).
- A rival's rail hub is its castle station. Its settlers land in front of its drawbridge.
- A rival castle shows like a rival town: only the parts your units have seen, remembered as last seen.

**Ship to your castle**
- Space on the city harbour pier, or on your castle's dock, takes the ship across. You and your party within 16 go aboard (up to 40); horses stay ashore. The crossing takes 20 seconds; Space skips it after 3. Placeholders in `campaign_zones.json` `ship`.
- Only a clan with a castle sails. Code `sim/frontier/ferry.js`, test `tools/test_ship_ride.mjs`.

**Zones on the World map (Z3)**
- Layer "Zones" on the World tab, on by default: dashed borders between the six zones, a tint over a zone one clan holds, and a label per zone with its name, who holds it and "Your towns n of 2".
- Rival towns count only once their ground is discovered. A zone where you have a town shows its true holder. A zone with no known towns reads "Free" once a third of it is discovered, else "No towns known".
- Your castle is always marked, a rival castle once discovered. The goal row reads "Hold 4 of 6 zones, one next to a rival castle" with a bar.
- Code `src/zone_map.js`, test `tools/test_zone_map.mjs`. Label spots: `labelAt` per zone in `campaign_zones.json`.
- Zone labels rework (2026-12-01): the six zone names are painted lettering, with the holder's crest on a paper seal at the left end; an empty ring means free (red-brown when contested). Names fade under the cursor. A held zone gets a wash and a band in the clan colour; all borders are hand-inked; the boxed chips are gone. The hover plaque shows the region, the zone with its holder, your towns against the cap, the biome in its colour and the grid square. The open map hides the town overlays under it (world_atlas.css). The plaque is a fixed size; a hovered mark's details go on its second line (towns, rival marks and the surveyor's pick keep their cursor cards), and x/z follow the grid square (2026-12-01).

**Castle walls**
- Castle walls and gates use art fitted by `tools/fit_castle_wall_art.py`: each wall piece climbs exactly the ground diagonal and is half a cell long, so pieces join end to end. A gate run (2 or 3 cells) is the wall running on with one gatehouse over its middle.
- Art `castle_wall` and `castle_gate` (made from `town_wall` and `town_gate`); `frontier.json` `_castleWalls`. Town walls are unchanged.
- The castle track runs dead straight from the castle station through the middle of the rail gate and over the rail bridge, and turns only out past the moat (`castleStraight` in `sim/frontier/rail.js`).


**Default castle v6 (chosen "a third smaller")**
- Every castle uses the same layout, now 28 by 31 cells (was 36 by 43): the same three levels, walls, gates, towers and buildings, packed tighter. The keep is 6 cells a side, yards are 2 to 3 cells wide, both land bridges are 2 cells long. File `data/castle_default.json` (hall [12,16]).
- The castle spots moved 5 cells toward the sea so the docks still reach the water: East Plains 13055, 2180; Northern Thaw 5869, 513; Southern Wilds 9820, 6560; Red Desert 769, 2906; Western Reach 3411, 7516 (`campaign_zones.json`).
- Castles stay free of management: no zones, workers or upkeep (reconfirmed 2026-11-19).

**Castle gates**
- You walk through a castle gate only between its door posts, 5 world units across the middle of the gate run (`townGrid.castleGateDoor`). The rest of the run blocks like wall.
- The rail gatehouse, and the wall running through it, turn see-through black while a train car is under it (also the city's railway gate). Drawing only (`render/world_ground.js` fadeGates).
- The stone pillar at each wall corner is drawn over both walls (`_castleWalls.w.postDepthBias`).

**Dev save**
- castle_test keeps the castle tour (2026-11-20: leave it in): empty castles at the two spots no clan holds, all castles seen and pinned on the World map.
- Castle docks are walkable: the water under a placed castle's ground is cut out of the terrain blockers (`sim/castles.js` castleWalkBoxes, `sim/areas.js` walkOver, `sim/chunk_gen.js` option `walk`). Moat banks: `world_paint.json` `moatBank`, `frontier.json` `townArt._ground` `bankFade` / `bankCorner`.
- Castle look (2026-11-20): land bridges are stone ramps with cut-stone sides, low parapets on open sides and steps across the climb. Every terrace and ramp face has a sloped stone footing whose outer and top edges wander and fade softly (no straight lines); the top edge on the face varies in height.
  - `src/castle_height.js`: `PARAPET`, `FOOT` (wobbleUp 0.45, fadeUp 1.6, lift 0.04); piece kinds rampFace, parapet, footing, footFade. `src/render/world_ground.js` adds uvw and per-corner alpha; `src/render/shading.js` terraceMaterial has a fade option. Pieces in `data/frontier.json` townArt._castle.pieces; tested by `tools/test_castle.mjs`.
- Z6 castle sieges and the end of a clan (2026-11-20):
  - A castle can be attacked only by a clan that holds 4 of 6 zones, one of them the castle's zone or next to it (`campaignZones.siege(clan, zone)`). Other capitals cannot be attacked. Refusal text names what is missing. The banner band at a castle is measured from the outer wall box (`war.js` bandOutline).
  - Castle defence: the war chest is the Clan treasury (spend, refunds and armory ryo), no muster wait, no timber or stone cost. The panel shows "Clan treasury" and hides the war chest tab and coffers.
  - Taking the keep has one outcome, fall (result 'fell'), and the clan is out (`war_outcomes.js` clanOut): its towns lose their owner and non-capital towns become empty (`s.empty`); the castle gets `s.fallen`; rail to its towns is cut, its businesses become free, its city hideout closes; its units leave the map except war troops (they rout) and the player's hero; its other wars end; `clan.out` is set. Player out sets `state.campaignEnd` with winner null; one clan left sets it with the winner.
  - Empty towns (`sim/frontier/empty_towns.js`): any hero channels claimSeconds at the town hall (Space, "Claim X"); a hit restarts the count, moving or a new order stops it; the zone town cap applies. Empty towns produce nothing; unclaimed, buildings are ruined after ruinDays and the town is removed after decayDays, freeing the site. Numbers in `data/campaign_zones.json` emptyTowns (placeholders): claimSeconds 60, reach 8, moveCancel 1.5, ruinDays 2.5, decayDays 5.
  - Rivals: the general besieges the nearest castle its gate allows (pickCastle), never singling out the player, and claims known empty towns within its cap before launching a war.
  - End screens (`src/campaign_end.js`), shown when `state.campaignEnd` is set: the camera goes to the player's castle (victory) or the fallen castle (defeat) at zoom 0.2 and drifts side to side; HUD and unit overlays hidden. Victory: gold rays, embers, gold crest, rival crests struck through with the day each fell, stats (Days, Zones, Towns, Castles taken); Main menu, Keep playing (restores HUD, camera and zoom). Defeat: colour drained, fire glow, ash, cracked grey crest, the clan still standing highlighted; Load a save, Main menu (both reload to the start screen).
  - Tests: `tools/test_castle_siege.mjs`, `tools/test_castle_siege_bots.mjs`.
- Z7 choosing your home, the sail to your castle, ferry ships (2026-11-20):
  - A new campaign starts with no player castle (start screen passes home 'pick'; `match_options` home is 'pick', 'random' or a zone id, default east_plains for non-founding setups).
  - After buying the founding permit, the player chooses a home at the old surveyor (city). The talk shows a coast map (`src/home_map.js`): terrain, zone borders, the city, the five castle sites; sites taken by rivals are greyed and cannot be picked. Button "Raise my castle in X" places the castle (castles.place), sets `state.match.home` and posts news 'homeChosen'. A home is chosen once.
  - Until then: survey refuses "Choose your home first", the island expedition refuses "Choose your home with the old surveyor first", and the island gate refuses. With no towns yet, survey distance is measured from the castle.
  - Rival castles wait while a non-bot clan has no castle, until founding.bots.fallbackDay (10); rivals then roll their homes from the free sites.
  - Goal cards: "Choose your home" (row Castle site chosen, points at the surveyor) after the permit, then "Sail to your castle" (row Ship from the harbour, points at the city pier). The sail takes the hero's party plus the clan's waiting settlers (`clan.settlersWaiting`), who land at the castle dock.
  - Ships (`render/ferry_ships.js`): the ferry uses the coastal ship model, drawn at berth.size, until a passenger ship is made. One ship lies at the city harbour pier, one off each castle's dock (out past the dock end, lying across it). While a clan's party is at sea a sailing ship is drawn where they are and that clan's moored ships are hidden; the city ship is away while any party is at sea.
  - Ship sprite exported at full character scale (pxPerUnit 160/3, 768 px cells, 10 pages; was 80/3, 384). Far out the half pages are used.
  - Numbers (placeholders), `data/campaign_zones.json` ship.berth: size 1.725, city [19.5, -40, 1] (x, z, dir), castle { out 12.5, side 0, turn true }.
  - Tests: `tools/test_start_home.mjs`.
- Z7b ship boarding, dock fixes, smooth sailing (2026-11-20):
  - The ship's Use prompt works anywhere on the castle dock's planks (within ship.dockReach of the line from the landing point to the dock's sea end).
  - Boarding is an All aboard call, as on trains. Use on the city pier or the castle dock calls it: a gold zone of ship.zoneRadius shows for ship.callSeconds, with a banner (seconds left, crew in the zone, "Space sails now"); the prompt reads "Space  All aboard now: N crew in the zone, sailing in S s". Castle side, the zone lies at the sea end of the dock, ship.zoneInset back along it, so its far edge reaches the moored ship; city side, on the pier point.
  - When the call runs out, the hero and every unit of the hero's in the zone sail (on foot or horseback; never workers, vehicles, sector crew or city reserves). Settlers waiting at the HQ join when sailing to the castle. Use again during the call sails at once. The hero may stand anywhere on the pier or dock; leaving it calls boarding off.
  - The moored ship lies ship.berth.castle.out off the dock end. A sailing ship is drawn between sim ticks, so it glides.
  - Numbers (placeholders), `data/campaign_zones.json` ship: dockReach 20, zoneRadius 20, zoneInset 9, callSeconds 10; berth.castle.out 12.5.

## Phase W5: Exploration and natives

Goal (2026-11-02): the wilds are worth exploring: native villages with their own relations,
one-time set-piece areas, and unique items you can only find out there. Builds on W4 (basic camps,
nodes, the relation record) and runs after F6 war.

Reads: the WHOLE plan (`docs/frontier_build_steps.md`) and `docs/step_runner_guide.md` (the rule, 2026-11-02). Extra: the existing loot and item-slot code (function list
only).

### W5.1. Natives, areas and items list  [TIM]
**Decided (2026-11-02):**
- **Natives:** 2 to 4 villages in the wilder regions. They buy food and goods and sell herbs, furs and
  a few unique items. Favours (drive off a nearby bandit camp, escort their hunters) raise relation.
  High relation unlocks native guides (reveal part of the map) and native warriors as mercenaries.
  Hostile natives raid carts and nearby work camps under the same caps as bandits (F3.6).
- **Exploration areas:** about one set piece per region (ideas: abandoned mountain shrine, shipwreck
  cove, old flooded mine, bandit fortress, hermit's hut, old battlefield). Some are interior fights
  like the town hall (rooms, a guardian or boss), some outdoor. First visit gives lore and reveals the
  map around it; clearing gives the loot, once, with a claim record.
- **Unique items:** named items found only in the wild (for example a cursed blade, a fast-reload
  rifle, a hermit's smoke lantern, a sea captain's spyglass for longer sight). They are the top
  tier of the existing loot rarity; usable ones go in the B item slot. Some are **town relics**
  (for example a shrine bell that lifts mood when placed in a shrine).
A SMALL thread drafts the list (names follow the W1.1 names rule; image prompts follow project
rules) for the OK.

### W5.2. Native villages  [SMALL]
Needs: W5.1, W4.2, F3
Files: `game/src/sim/camps.js` (natives part) or new `game/src/sim/natives.js`, `game/data/natives.json`,
new `game/tools/test_natives.mjs`.
Do: trade (command `trade { village, give, take }` at the village, prices from data), favours as
simple tasks with a reward to relation, guides and mercenaries unlocked by relation thresholds,
hostile raids through the F3.6 caps.
Check (pass/fail): trades conserve stock; a favour raises relation once; unlocks fire once per
threshold; a hostile village never raids past the caps; bots use the same commands.
Done note: "W5.2 native villages in."

### W5.3. Exploration areas  [STRONG]
Needs: W5.1, W3 done, F6 war
Files: `game/data/world.json` (`areas` list), new `game/src/sim/exploration.js`, interior data per
area, new `game/tools/test_exploration.mjs`.
Do: set pieces placed by the W1 generator (one per region) or by hand in `world_overrides.json`.
Outdoor ones are a chunk with fixed props and guards; interior ones use the town-hall room system.
First visit: lore popup plus map reveal; clearing: a one-time reward with a claim record.
Check (pass/fail): a cleared area never gives its reward twice (also after save/load); first visit
reveals the set radius; an interior area is entered only by its door.
Done note: "W5.3 exploration areas in."

### W5.4. Unique items and relics  [SMALL]
Needs: W5.1, W5.3
Files: the existing item data and loot code, `game/src/sim/frontier/economy.js` (relic effects),
`game/tools/test_items_unique.mjs`.
Do: add the W5.1 items as the top loot tier; each exists at most once per campaign; relics placed
in a town building apply their effect from data.
Check (pass/fail): a unique item can't be duplicated by reload or trade; a relic's effect applies
only while placed; usable ones go in the B slot only.
Done note: "W5.4 unique items in."

### W5.5. Playtest  [TIM]
Trade with a village and do a favour, clear one set-piece area (one interior), find a unique item,
and place a relic in a town.

**Phase end:** tests pass; Docs keeper commits "Exploration and natives"; playtest W5.5.

---

## Phase S: Seafaring (designed 2026-11-22; planned, not built)

Goal (2026-11-19): ships are for fighting. No sea cargo or goods system; new systems feed the fights, not town upkeep.

**Design (2026-11-22, planned, nothing built; numbers are placeholders in data files):**

| Ship | Model | Role | Guns | Hold | Troop places | Exists |
|---|---|---|---|---|---|---|
| Warship | ship_war | fight, shell, land a few | cannon + deck Gatling, automatic | 6 | 5 | only during a war |
| Transport | ship_coastal | carry troops, light fire support | one cannon (half the warship's damage), automatic | 12 | 4 | only during a war |
| Fishing boat | boat_river | peacetime mount on water | none | rider only | none | bought and kept, like horses |

- Units: warships and transports are RTS units (select, move, attack, X attack-move, Z hold fire, auto-attack in range). Hero, crew and troops can go in a hold; troops still count their troop places. No ship cap: the war troop cap is the limit. Transport hull about 1.5 times the warship's; it cannot board. Siege guns, Gatling crews and horses do not fit in a hold.
- Warship weapons: cannon (siege cannon range, single target; ships, the buildings a siege cannon may hit, siege guns) and deck Gatling (short range, troops only; every clan). Both fire while unloading. Ships fight only inside the war circle and cannot leave it during the war.
- Where built: only during a war, from the war chest (ryo, plus timber from stock). Defender: Shipyard, a war building of a town with a harbour (world.json site.harbor) or on a main river, on the shore at the harbour outside the ring, one per town. Attacker: Slipway, a camp building on any landable shore in the war circle (not chained to the camp, never in the town ring), one per camp. Neither is on a morale bar. Ruin loses the ship in training, not finished ships; rebuilt in place. Queue as troops (war.units, at shipyard / slipway). Offered only where water can work (navigable water at the harbour; landable shore on navigable water in the circle).
- Water: warships and transports use the sea and the four main rivers (V1 to V4); fords stop them. Road bridges over warship water swing open (P7, 2026-12-02); ships wait outside until a bridge is fully open. Rail bridges are trestles ships pass under. Fishing boats also use the streams (under bridges, over fords).
- Landing: any walkable shore; mountain and cliff coast blocks. Units step off one at a time (start 1 s); loading the same, and the All aboard ring works. Helpers: a pale line on landable shore (world, minimap, World map) while anyone of yours is aboard; right-click shore to land (anchor cursor, red over blocked coast, a click there goes to the nearest landable shore); anchor marks at the surveyor's coastal picks.
- Hull: arrows, rifles, melee and Gatling do almost nothing; siege cannons, cannon towers and ship cannons do the damage (own row beside war.structures.damage). One cannon tower sinks a ship in about 60 s. Stages: smoke under 66%, fire under 50%, listing under 15%. Under half health a ship moves at half speed. Repair only docked (within 20 of its own yard), full in about 60 s, paused 10 s after it is hit or fires; no other regeneration; a ruined yard repairs nothing. Sinking: plain troops aboard drown; hero and crew wash ashore downed at the nearest landable shore in the circle outside any wall ring (else island respawn). Camera pans only when the player's hero was aboard; otherwise an alert and minimap ping.
- Boarding (warship special, manual only): select ships, press the ability key, click an enemy ship; one press sends the nearest selected ship with troops aboard. Grapple 4 s alongside, then both ships stop while the holds fight (a bar over both), one fighter at a time falling until one hold is empty. Strength = war.units ryo cost (hero 400, crew 200); each second each side removes 10% of its current strength from the other. Defenders on a ship under half health fight at x0.6; a defending warship's Gatling removes 20% of the boarders before the struggle. Winner takes the ship with its damage; losing hero or crew wash ashore downed. Break off with the same key after 3 s, then 15 s before boarding again. Others may shoot the locked ship or join from the free side. Tie or both empty: defender keeps it with its strongest survivor. An empty hold is captured at once. A captured ship counts its troop places. Generals board only with a clearly stronger hold against a ship under half health.
- Cannon tower (new land building, all wars): siege cannon range, less damage, more health; targets ships and siege guns first. Cap by town hall tier 1 / 2 / 4; war camps 1, 2 after the camp hall upgrade. On the morale bar like a watchtower; needs the town hall war upgrade; at most 4 menders.
- War end: warships and transports (captured too) sail off and fade; they first land hero and crew (defender at their harbour, attacker by the slipway or nearest shore to the camp hall). Troops in the hold go with the ship. Fishing boats stay.
- Peacetime: fishing boats bought and recalled like horses at a Boathouse (placed town building for harbour or river towns) and at the castle dock. Harbour travel: a skippable sail between your own harbour towns and your castle harbour. Settler ship at the castle dock and your harbour towns: steer it yourself, land on any landable shore, unload; it then sails off. First trip free, then a fare. Goal card: after the ferry, two rows, ride out or sail out.
- Rival general: builds a yard only when ships can do something (a target within ship gun range of water, or a shorter or unwalled way in); shells, lands troops away from the camp, sinks or boards enemy ships, guards its slipway.
- Pirates: not planned for now.

Checklist (2026-11-22):
- [x] S0 Check sprites (all three exported and packed with half pages; confirm KTX2 pages and near/far page use in game), data blocks (war.ships, war.units, war.buildings shipyard / slipway / cannon_tower, structures health, cannon_tower morale weight), dev save ship_test.
- [x] S1 Water navigation: water grid, bridges and fords as blockers, landable shore cells, ship path finding.
- [x] S2 Ship as a unit: hull, steering, selection, move, attack-move, hold fire, hold boarding, land and unload, drawing, Controls rows.
- S0 to S2 built 2026-11-23 (`sim/frontier/water_nav.js`, `sim/frontier/ships.js`, `render/ship_marks.js`; tests test_water_nav, test_ships; dev save ship_test):
  - Water: sea and the 4 main rivers are big-ship water, stopped by bridges and fords; streams are shallow, fishing boats only (grid at 20 units); all lakes are warship water (P7, 2026-12-02). About a third of the sea coast is landable; every harbour site has some landable shore inside its war circle. The river V2 cannot be reached from the sea.
  - Ships stay inside the war circle. A ship lying still within reach of landable shore takes men aboard or lets them off one a second. Units aboard are hidden and safe; hits go to the hull (S4 adds hull damage and guns). A right-click on the ground at war (a raze order) sails selected ships there.
  - Look: a ring at the waterline in your teal (vermilion for enemies), a lacquer plate over the masthead with health and, for your own ships, hold sockets and a count; foam wake and bow wave only while under way.
- [x] S3 Shipyard and slipway: placement, training queue, troop places, dock repair, ruins, menus.
- S3 built 2026-11-23 (`sim/frontier/shipyard.js`, test_shipyard):
  - Shipyard: a town war building (military, town only) on the shore, within 30 of water big ships sail, within 250 of the town's harbour (a river town without a harbour: anywhere on its grid); it may stand outside the build ring. Offered only to a town with such water near its harbour (or within 300 of its hall). One per town. Cost 250 timber, 100 stone.
  - Slipway: a camp building on buildable shore ground inside the war circle, outside the town ring, within 30 of water big ships sail. Not chained to the camp; does not widen the build area. Offered only when the circle has such shore. One per camp. Cost 250 timber, 60 stone. A ruined slipway is rebuilt in place.
  - Neither is on the morale bar. Both use the boatbuilder art. A ruined yard loses the ship it was building.
  - Ships train in the yard's queue like troops: ryo from the war chest, timber from the camp stock (slipway) or the town stock (shipyard), troop places as listed. A cancelled or unfinished ship gives its timber back. A finished ship comes out on the water beside its yard.
  - Repair: a ship stopped within 20 of its own built shipyard or slipway mends to full in 60 s, paused 10 s after it is hit or fires (from S4); no mending anywhere else. No new controls.
- [x] S4 Guns and hull: auto fire, damage row, stages, sinking, drowning and wash-up, pan or ping.
- S4 built 2026-11-23 (`render/ship_fx.js`, test_ship_guns; three new vfx particle shapes puff, tongue, shard):
  - Guns fire on their own at war, never under a ceasefire or terms. Z (Stop) holds still and holds fire; any move or follow order lifts it.
  - Warship broadside: 8 balls of 22.5 at one target within 32, every 15 s; enemy ships first, then siege guns, then buildings. Hulls and buildings take it x4 (siege); troops take half. Transport bow cannon: 1 ball of 90, same range, reload and targets. Warship deck Gatling: the land Gatling's fire at enemy troops within 13, troops only.
  - Hull damage by attacker kind: siege guns, cannon towers and ship cannons x4; bombs x0.25; melee x0.02; ranged x0.01; Gatlings 0. Troops never chase a ship to melee it. Watchtowers shoot a ship only when nothing else is in range.
  - Under half health a ship sails at half speed until repaired above half. Smoke under 66%, fire under 50%, a list under 15%. At 0 it sinks; news: your ship lost (minimap and big map ping unless the hero was aboard), or "Enemy warship sunk". Firing or being hit pauses dock repair for 10 s.
  - Look: the broadside ripples bow to stern with a flame from each port and drifting powder smoke; hits throw splinters and smoke, misses a water spout and foam ring (dust on land). The transport fires one bow flash. The deck Gatling is drawn on the after deck. A listing ship leans, sits lower and churns foam with wreckage. Sounds: a rolling four-gun broadside, a single boom for the bow cannon. No new controls.
- [x] S5 Cannon tower: building, cap by tier, target order, morale weight, mender cap 4, general build lists.
- S5 built 2026-11-23 (cannon tower in `sim/frontier/structures.js`; test_cannon_tower):
  - A military building for all clans, in towns and war camps, inland too; cannon battery art. Cost 120 timber, 160 stone. A town needs the town hall war upgrade, then may have 1, 2 or 4 by hall tier (Camp, Village, Town); a war camp needs no upgrade: 1, and 2 after the camp hall upgrade.
  - Health 6000 in a town, 3000 in a camp. On the morale bar (weight 5). At most 4 workers mend one at a time; other buildings have no cap.
  - Fire: one ball every 5 s at the nearest enemy within 32; ships and siege guns first, even with troops nearer. A ball does 40: a hull takes it x4 (one tower sinks a warship in about 60 s), a siege gun whole, a troop half. No fire under a ceasefire. Shot uses the field cannon's flash and boom without the camera kick.
  - The general builds it in each strategy's town list after the war upgrade and in the build tail after its lists (towns and camps); a camp puts it on the town side; an army counts it as a tower target. No new controls.
- [x] S6 Landing helpers and effects: repair effect, pale shore line, anchor cursor, damage look, drowning and wash-up effects.
  - S6a (effects) built 2026-11-23; S6b below. Repair at the yard shows hammer blows with sparks along the deck, plank and nail taps, and a light running along the health bar. A sunk ship goes under over about 6 s (lurch, down by the stern, hull hidden from the waterline up, steam, foam, drifting wreckage); a listing ship also sits in the water. Troops in its hold drown round the wreck, going under one by one. Hero and crew come ashore on a wave about 2 s after; when your hero was aboard the camera holds on the wreck, then pans to where he washes ashore, otherwise the alert and minimap ping. No new controls.
  - S6b (landing helpers) built 2026-11-23 (`src/landing_shore.js`, `render/shore_line.js`, `world_coast.js` coastSamples): while anyone of yours is aboard a ship, the shore it can land on inside its war circle shows as a soft pale line at the water's edge (fades in and out, breathes, tapers where the beach ends; none on cliff and mountain coast), and as a dotted line on the minimap and the World map. When your ships take a right-click (hero aboard with nothing selected, or a ship selected) the cursor shows an anchor over landable shore and a struck-through anchor over blocked coast; a click there still goes to the nearest landable shore. No new controls.
  - S6 follow-up (2026-11-23): ship cannonballs are smaller than land cannon and cannon tower balls, with a smaller smoke trail (`render/crewfx.js`). The wash-ashore wave is about 2.5 times wider and runs in slowly: broken stretches of foam at different sizes and paces over soft, lumpy shallow-water patches, all partly see-through, leaving wet sand and a broken foam line (`render/ship_fx.js`). Effects rule: every visual effect stays somewhat see-through, so it reads as animation and not flat 2D art.
- [x] S7 War end: ships land hero and crew, sail off and fade.
- S7 built 2026-11-23, before S6 (`sim/frontier/ships.js` leave, `war_end.js`, `war.js`; test_ship_war_end):
  - When a war ends its warships and transports stop firing, sail away from the town and fade, then leave the map; troops in a hold go with the ship. When only one side gives up, only its ships leave.
  - A ship with the hero or crew aboard first lands them (only they step off): the defender at its town's harbour (a river town: the shore nearest the hall), the attacker at the shore by its slipway, else nearest its camp hall. If it cannot reach the landing or has not landed them within 90 s, it leaves anyway and anyone still aboard is set ashore at the nearest landable shore.
  - Captured ships (S8) and fishing boats (S10) come later. No new controls.
- [x] S8 Boarding.
- S8 built 2026-11-23 (`sim/frontier/boarding.js`, `render/board_fx.js`, `sim/frontier/ships.js`, `special_cast.js`; test_ship_boarding):
  - Boarding is the warship's special: select ships, press the special key (Shift+Q by default), click an enemy ship. One press sends the nearest selected warship with troops aboard. Manual only, no auto toggle. A transport cannot board but can be boarded. An empty hold, a ship unloading or a ship leaving cannot board.
  - The boarder sails alongside (a free side of the target) and must stay within reach for the grapple (4 s) before the fight starts. If it cannot catch the target within 45 s it gives up. Ships of one kind sail at the same speed, so only a slowed, stopped, unloading or docked ship can be caught.
  - While they fight, both ships stop moving and firing. A bar over the ships shows both holds' strength (your side on the left) and "weakened" under the boarded ship when it is under half health.
  - Strength of a fighter is his ryo cost (hero 400, crew 200). Each second each side takes 10% of its own current strength off the other; the weakest fighter falls first, damage carries over. Defenders on a ship under half health fight at 0.6. A defending warship's deck Gatling cuts 20% of the boarders before the fight.
  - Fighters really die. The winner keeps its survivors and takes the ship with the damage it has; its sails and pennant turn to the new owner's clan colour. A hero or crew on the losing side wash ashore downed. A tie goes to the defender. Boarding an empty hold captures the ship at once.
  - Break off: the same slot becomes Break off while boarding. Only the boarder can break off, after 3 s of fighting; it keeps who is left and cannot board again for 15 s. Before the fight starts it just stops.
  - Others may shoot the locked ships, or join from the free side with their own hold.
  - Hover label: with Board armed, hovering an enemy ship shows both holds' strength, "weakened" when it is under half health, a line when its deck Gatling will cut the boarders, and "No room alongside" when both sides are taken.
  - A general boards only with 1.5 times the strength against a ship under half health (S9 wires the AI).
  - Look: black grappling lines with small hooks, sparks, shots and smoke across the gap, small fighters (real unit sprites) on the boarded deck with a thin clan-colour outline, the bar. Clan-coloured sails and a pennant on every ship, muted painted tones.
  - Broadside: the gun barrels run out of the painted gun ports first, then the broadside fires (runOutTicks 10, half a second) with a fiery, see-through flash and smoke at each port; the barrels kick back and haul in.
  - Data: frontier.json war.ships.boarding (hero, crew, lossShare, grappleSeconds, reach, alongside, gatlingCut, weakDefender, breakOffSeconds, cooldownSeconds, generalEdge, chaseSeconds), war.ships.guns.broadside.runOutTicks. All placeholders, to tune in play.
  - No new keybind: Board and Break off use the existing special ability key on the ship button.
- S8 play fixes (2026-11-23; `cursors.js`, `special_cast.js`, `ships.js`, `shipyard.js`, `ability_rows.js`, `crew_input.js`, `station_clock.js`, `landing_shore.js`, `render/shore_line.js`, `render/ship_fx.js`, `render/shading.js`; test_ship_guns, test_shipyard):
  - Ship gun slots: a selected warship shows Board, Broadside and Deck Gatling on its special row; a transport shows Bow cannon. Keys Shift+Q, E, R in that order. The rows use the painted ability icons, broadside and bow_cannon included (assets/ui/abilities, ui_art.json).
  - Each gun fires by itself at the nearest enemy in range while its Auto is on (right-click the slot to toggle, on by default), enemy buildings in range included. Pressing the key and clicking aims that gun: it fires its next shot at the enemy unit or ship nearest the click, or at the enemy building clicked. With Auto off a gun fires only when aimed.
  - Deck Gatling aimed at a spot (as the land Gatling's Unload): it sweeps that spot for the whole burst, enemies there or not. Aimed at an enemy ship, the hull takes the burst at the hull table's gatling share. Auto deck Gatling still fires at troops only.
  - Hull damage table (war.ships.hullDamage), one rule for every ship: siege 4, bomb 1 (2026-11-25, fire-bombs burn wood; was 0.25), gatling 0.2 (was 0), melee 0.25, ranged 0.25 (2026-11-25, were 0.02 and 0.01; hero hits count as melee or ranged). Bow cannon reloads in 7.5 s (reloadTicks 150); broadside unchanged at 15 s.
  - Ships stay on drawn water: a ship's step must end on drawn sea or river (within 2 units); along the shore it slides, a way point it cannot reach is passed after a second. A new ship from a yard always comes out on drawn water. The slipway and the town shipyard stand at the water's edge: drawn water within shoreEdge (18) of the building's middle, besides big-ship water within shoreReach (30).
  - All aboard ring at the pier for your war ship shows its count and "Space boards now", like trains and the ferry. The landable shore line is quieter: no bright glow, slower shimmer.
  - Ships sit in the water: the hull below the waterline fades into the sea with a broken foam lip along the line (warship line follows its gun port row); ships facing up or down the screen keep their whole hull above the fade. The painted deck gun on the warship is no longer drawn; its flash and tracer stay.
- S8 play fixes, rounds 3 to 8 (2026-11-23/24; `ships.js`, `ship_fx.js`, `special_cast.js`, `ability_rows.js`, `selection_panel.js`, `crew_input.js`, `grouped_crew.js`, `keybinds.js`, `command_ui.css`, `index.html`, `render/view.js`; test_ship_guns, test_ships):
  - Landing: a ship sailing to land creeps in from its last way point until its bow would leave drawn water, then stops (about 3.5 units off the shore). A ship centre never stands on land. A ship's middle keeps 2.5 units (HULL_GAP) of drawn water on every side, read from the shore as drawn (rounded corners beside harbours and fords included); rivers keep the 2 unit rule. A new ship (yard, slipway, dev save) is put on the nearest clear water. A ship lying nearer than that may sail off, never deeper in; one still turning with the shore ahead turns where it lies.
  - Deck Gatling: range 24 (war.ships.guns.deckGatling.range); an aimed burst covers a circle of spotRadius 5 round the clicked spot, the gun turns to face it every tick (also while the ship moves) and hits only what is inside; the burst winds down if the ship moves farther than range + spotRadius away. Aimed, an enemy building in the circle takes buildingShot (2) a shot as melee damage, about 50 a burst. Auto fire still troops only.
  - Deck Gatling look: the land Gatling sprite at size 0.8 with a 20% grey wash, standing on the after deck nearer the middle (HULL.warship.gun -1.3, gunUp 0.2), shown only while it fires and turned from the nearest of its 8 facings to the aim; a small gold flash at its barrel with each shot; its shots are a spray of small burning pellets landing across the circle with small sparks. The ship's own sail pixels are drawn over it, so a sail in front hides it.
  - Transport bow cannon: the brass field gun sprite (cannon_field) at size 0.62 with a 30% grey wash, always on the bow, turned to its target for a moment when it fires. Transport waterline lowered (FLOAT.transport.rise 0.3, was 0.45).
  - Loading and unloading work as the omnibus; war ships have no All aboard ring and no Space (the ferry and trains keep theirs). Load: right-click your ship with crew or troops selected; a ship lying off, or at a shore more than 60 units (boardWalk) from them, sails in to the landable shore nearest them; they walk to it and step aboard one a second; the hero steps aboard within 20 units of the landing. Unload: Q lets everyone off the selected ships (and any omnibuses or rickshaws selected with them); there is no exception for the ship the hero is in, so aboard with no ship selected Q does nothing (select the ship, or use Unload all on its card). A ship out on the water sails in to the nearest landable shore first. The ship and those going on or off flash a 1 px gold outline about twice a second (own clan only). No hint banner while the hero is aboard.
  - Crew panel: each loaded ship of yours is a card under Frontier crew with a seat per place in its hold (warship 6, transport 12) and its status. Click selects the ship; its Unload all button (on hover) lets everyone off; a right-click on the card does nothing; a right-click on one seat lets only that rider off (sailing in to shore first if needed). Omnibus and rickshaw cards work the same way (2026-11-24, replacing the 2026-11-10 rule that a right-click on a vehicle card lets everyone out); mount cards and the Frontier crew header are unchanged.
  - Attack order (ship order kind engage): right-click an enemy unit, ship or building with ships selected. A ship with the target inside its main gun range (broadside or bow cannon, less 1.5) stays where it lies, turns in place (broadside ships side-on, bow gun ships bow-on) and fires each ready gun at it; the deck Gatling joins inside its own range. Out of range it sails only as far as the nearest water its guns reach from. When the target is gone the ship stays. A right-click on open ground or water stays a sail order.
  - Selection: left-click your ship selects that ship alone; with only ships selected it adds or drops the ship. A drag box picks a ship when any part of its hull is in the box. Ship card status: Boarding fight, Firing, Under fire, Repairing, Loading, Unloading, Sailing to shore, Attacking, Closing to gun range, Attack-sailing, Sailing, Holding fire, Idle. A ship gun's slot flashes red while that gun fires. Special ability slots keep their normal size (88 x 80) on a bar resized in Edit layout.
- S8 play fixes, rounds 10 to 13 (2026-11-24; `ships.js`, `ship_fx.js`, `special_cast.js`, `selection_panel.js`, `ability_rows.js`, `war_general_ships.js`, `index.html`; test_ships):
  - Deck guns (rounds 14 to 18, 2026-11-24, `render/ship_fx.js`): the real sprites, small and lightly faded toward the hull's browns. The warship's Gatling stands in the aft gun tub on the centre line and turns to its aim (shown only in a fight); the transport's brass cannon stands near the bow and turns to its aim. The ship's own ropes and sails are drawn over the gun. Both ride the hull's rocking, stand on the drawn hull's facing (one of 8), and stay pointed at their last aim between shots while the ship is fighting. Each has a sailor gunner at its breech, a little to one side, facing where it aims: he works the Gatling while it fires and flinches for a moment after each bow cannon shot.
  - Warship and transport sail at 7.5 (was 5, units.json), about horse pace; half speed when badly damaged is unchanged.
  - Board needs at least one rider (troops, crew or hero) aboard the warship; one is enough; transports cannot board. When Board is grey because no selected warship has anyone aboard, its hover says "Hold: Empty: load troops first" (round 19, `ability_rows.js`).
  - Health up by half (round 20, units.json, frontier.json): warship 3000 (was 2000), transport 4500 (was 3000), cannon tower town 9000 (was 6000), camp 4500 (was 3000). Ship against tower is unchanged; ship against ship lasts about half again as long (a warship duel about a minute). One tower sinks a warship in about 95 s (test_cannon_tower).
  - A ship told to hold fire (Z) keeps holding fire when it comes in to shore to load or unload. s.fighting is set while a gun on auto has a target in reach (loaded or not), the Gatling is working, or the ship has an attack order; while it is set the ship card status is Attacking (replaces Firing; Closing to gun range unchanged) and each gun slot that has fired flashes red until the fight ends.
  - Ship abilities keep a fixed unit ability key whatever is selected: Board is unit ability 1 (Shift+Q by default), Broadside 2 (Shift+E), Bow cannon 3 (Shift+R), Deck Gatling 4 (Shift+F). Other specials in the same selection take the keys left over, in order.
  - A ship sent to the shore (right-click on land) sails to the nearest landable shore and waits there with everyone aboard (order stay, remembering its landing). Nobody steps off until told: Q with the ship selected, Unload all on its card, or a right-click on one seat. A land order unloads on arrival only when it carries unload: true: the unload commands for a ship out on the water, the war-end landing, and the general's landings.
- [x] S9 AI general with ships.
- S9 built 2026-11-23 (`sim/war_general_ships.js`, `war_general_brain.js`; test_general_ships):
  - A general (a rival's side always, the player's side while his hero is outside the war circle) uses ships only while they have work in that war, looked at every 30 s: an enemy target within gun range of water its ships can reach in the circle (attacker: town hall, military buildings, shipyard; defender: camp hall, camp buildings, slipway), enemy ships in the war, or (attacker) a landing past the town's walls or much nearer the hall than the camp is.
  - Yards: the camp puts a slipway in its plan once a barracks stands, on the shore nearest the camp hall, and saves for it. A rival's town at war builds a shipyard by its harbour. A player's town at war builds nothing new (the rule of 2026-11-22), so his general only uses a shipyard he already has.
  - Ships trained by strategy, one at a time at the yard, once the land army has 6 troops: attack Rush 1 warship + 1 transport, Siege 2 + 1, Raider 1 + 2; defence Rush 1 warship, Siege 2, Raider 1. Transports only when a landing is worth it.
  - Warships: under half hull they go home to their yard and lie there until mended to 90%. Else they board an enemy ship under half health when their hold is 1.5 times stronger; else go at enemy ships (the guns fire on their own); else shell the nearest target from water in range; else lie by their yard. While the enemy has ships a warship takes 3 troops aboard at its yard as a boarding party.
  - Transports (attacker): take up to 8 troops aboard at the camp shore (while the army gathers it keeps 6 back; during a push only the reserve gathering at the camp goes), sail when the army pushes or after 2 minutes, land on the shore nearest the town away from the camp, and the party attacks from there. The next landing waits a minute after that party is gone. Troops that have not reached the ship in 60 s are left behind.
  - Data: frontier.json war.general.ships (lookSeconds, shellMargin, landShorter, landReach, after, mendBelow, mendTo, boardParty, landParty, landLeast, landWaitSeconds, landRestSeconds, loadSeconds, byStrategy). All placeholders, to tune in play. No new controls.
- [ ] S10 Fishing boats and Boathouse.
- [ ] S11 Harbour travel.
- [ ] S12 Settler ship and goal card rows (optional after: rivals found by sea).


---

## Art backlog for the frontier (2026-11-01)

Gathered here so art can be made ahead of the code that needs it. Characters and animals use the
per-model sprite flow; static things use image prompts and the cutout tool.

| Art | Needed by | Kind |
|---|---|---|
| Mountains, rock outcrops, pass gateway, ford, lake edges (per biome) | W3.4b | static cutouts |
| Settler | E2 (reuse a civilian sheet first) | animated character |
| Ox and cart, hand cart, pack horse | F3 (shipments drawn near the camera) | animated animal + vehicle |
| Farm animals: oxen, chickens, pigs, goats, rice-paddy water buffalo | F5 (town life, cosmetic) | animated animals |
| Frontier buildings: stockade, barracks, farm plots, lumber camp, quarry, workshop, storehouse | F5.5 | static cutouts |
| Horses to ride, horse-drawn carriage | Later: mounts (faster travel) | animated animal + rider |
| Boats: fishing boat, cargo junk, a boat the hero pilots, warships | Later: sea travel and warfare | static or lightly animated |
| Native village buildings and people | W4 | cutouts + characters |

Note on animals: the sprite exporter renders rigged 3D models with animations. Mixamo only rigs
humans, so each animated animal needs a model that already comes with walk, idle and run clips, with
a licence that allows selling on Steam. Finding those (or a rigging route) is a STRONG research step
before the first animal, and image generation alone isn't enough for moving animals. Static cutouts
(carts parked, boats moored, penned animals with a simple bob) are a cheap fallback. Routes to weigh in that step: buying rigged, animated animal
packs with a commercial licence (fastest); or modelling and rigging in Blender (free; Rigify has
quadruped rigs; Blender can run scripted and headless, so threads can write the export scripts, but
walk cycles still need hand animation or a bought clip library). Hunyuan3D models are not
commercial-OK, so they can't be the source for the Steam build.

### A1. Animal and vehicle pipeline test  [STRONG + TIM]
Needs: Blender installed on the laptop. Do before F3's first cart (2026-11-01: make sure this
works; crude models are the fallback).
Do: make one ox and cart two ways. (a) A Blender Python script builds the cart from shapes, with
turning wheels. (b) A commercial-OK rigged, animated ox base model (CC0 such as Quaternius, or CC-BY
with credit) is cleaned up, given the painted-look material and exported by script. Both go through
`tools/export_sprites.mjs` into 8-direction sheets with the per-model `--pack` flow.
Check (pass/fail): both produce sheets that load in game (Node `test_packed_catalog.mjs` passes);
licences are noted.
In game: compare them beside the city characters and pick the route for the rest of the
backlog. If neither looks right, crude static cutouts ship first and get replaced later.

## Later: needs design before steps

These parts of the campaign plan are not stepped yet because their open choices decide the code.
Each becomes its own phase after a short design session:

- **Classic / Campaign select in the main menu** (2026-11-04): a proper mode select button on the start screen. Not part of Loop 3.
- **Forts and conquest** (plan step 6; core now in F6 war): further center tiers, siege stages, garrison buildings, damage and
  repair. Needs: stage gates, control duration, garrison capacity.
- **Exploration rewards** (plan step 5a, frontier part; now Phase W5): ruins and caches with first-clear claim
  records so reloads cannot reroll. The capital gear, shop and item slot are already built.
- **Campaign rules** (plan step 7): expulsion, return, victory, season conversion, multiplayer
  authority. Victory is now designed (Phase Z).
- **Armies at the capital city** (2026-11-02: not possible at first; maybe much later; 2026-11-19: the port city is never besieged, castles are the siege targets): attackers pitch a siege camp outside the
  city edge (F6 war). The city map is hand-made, so defenders don't build freely: `port_town.json`
  gets a few marked empty lots where defenders can drop quick structures (barricade, rifle nest,
  field barracks tent), and the HQ and owned businesses act as recruit points. Same commands as
  frontier building, so it adds lots and structures, not a new system.
- **Railways**: current plan in `frontier_campaign_plan.md`, [Railways](frontier_campaign_plan.md#railways-plan-2026-11-07-not-built) (2026-11-07; replaces the note below). Earlier note (2026-11-02): built only on W1 rail corridors, with a permit
  unlocked by Influence and a large stone, timber and ryo cost. A train carries several carts'
  worth about 4× as fast, so far towns pay like near ones. Runs station to station only; a cut
  track stops the whole line until repaired, and train robbery is its own raid. Same shipment
  records with `mode: 'rail'` (F3.1), so it adds links and a train, not a rewrite.
- Current design: Phase S (2026-11-22). The cargo-by-sea text below was replaced 2026-11-19.
- **Sea travel** (2026-11-01: planned now, built later; now outlined as Phase S, kept here as
  background): harbors as town buildings on the W1
  harbor spots, ships carrying shipments along sea lanes (same shipment records, `mode: 'sea'`), the
  hero and expeditions sailing between harbors, and pirates or naval interception. **Piloting:** the hero and his crew board a boat at a harbor or
landing spot and steer it freely around the island with the normal movement keys (a boat entity
using the `water` movement layer from W3.1, crew carried aboard), then land at any landing spot. **Sea warfare** (later, RTS style): ships are army units on the `water`
layer, selected and ordered like F6 armies (move, attack, escort, blockade a harbor), fighting with
the same combat rules (ranged broadsides as ranged attacks). Ship battles use the F6 war
approach on water, so they also run when nobody is watching. Because the
  transport graph already has a `mode` per link (F3.1) and W1 stores harbors and lanes, this adds
  links and a ship unit, not a rewrite.
- **Unrest events** (later, optional): very unhappy towns could have trouble (a local gang skimming
  stock, a small riot damaging a building). chosen the quiet version for now (2026-11-02).
- **Life on the roads** (proposed): cosmetic travelers (peddlers, pilgrims, carts) drawn near the
  camera along corridors, so the world doesn't feel empty; no gameplay effect at first.
- **Clan specialties in towns** (2026-11-02): basic shared version first; clan-flavoured
  buildings or income (gambling halls, drill yards, spy networks) come later.
- **Seasons and weather** (2026-11-02): visual effects only for now (snow, rain, falling
  leaves), no gameplay effect.
- **Blood** (2026-11-01, later): a basic blood system (hit spatter, pools under the downed,
  fading over time), drawn by the renderer from existing hit events, with a Settings toggle. Check
  how it affects Steam's mature-content questionnaire before release.
- **Scale** (plan step 8): more regions only after F6 war and Firefox profiles show room.
- **Combat AI variety** (roadmap item 13): ranged units backing off, spreading out, flanking. This is
  judgement and feel work for the default model plus the playtests, not small-model work.

**Lieutenant raids (2026-11-08):** standing order Raid (on by default; not for the Shinobi). The lieutenant buys a War Lantern from the treasury only while at least raidReserve (1000) ryo stays after it; it is not booked against his budget. At night he picks a rival business (the season leader's first, then the one with fewest defenders; never an HQ), calls a Rally of the HQ and sector groups (purpose raid), takes the crew and the city captain to its door, and the captain plants the lantern when raidMinCrew (3) crew are there or after 60 s. In the hold phase the crew go in and hold the back room. A raid not started within 120 s is dropped. Job squads stay out while their clan has a raid or contract going. Log lines: "Bought a War Lantern", "Called a Rally to raid", "Raiding the <business>". Code: `sim/lieutenant.js`, `lieutenant_panel.js` (Raid row), `sim/deployment.js`; test `tools/test_lieutenant_raid.mjs`.

**Rail shipments S1-S6 (2026-11-09):** `sim/frontier/shipments.js`; state in `state.frontier.shipping`; data in the `railways.json` `ship` block.
- Orders are filled first from the nearest linked town with spare stock; the rest is bought from the capital. Towns can also sell to the capital.
- Keep amounts reserve stock in each town; the goods keep is the market hold-back. Storage is per resource. Default keep = keepShare (0.5) × storage cap per resource (`sim/frontier/storage.js` defaultKeep; goods: market hold-back too); a keep the player sets wins.
- Order cap: queueTrips (3) trainloads per line at the town, Sell orders included.
- Rail clerk: auto orders, and sells goods above 70% of storage; runs only with governor Initiative On.
- Robbery gameplay is not built; `shipments.rob()` exists for it to call.
- Town card: the Projects tab is now the Building plans section of the Governor tab (suggestions first); the tab label shows a badge for waiting suggestions. New Shipments tab (`src/shipments_tab.js`): Simple mode = Order 50/100 per resource; Advanced = Order / Sell / Keep / Open, typed amounts with ±10/±100 buttons, cost estimate and order cap readout; it opens the Rail ledger.
- Rail ledger (`src/rail_ledger.js`), from the world map: Open / Delivered / Losses; picking an order highlights its train. 2026-11-23: the town Open tab is merged into the Ledger tab. Every open row shows TRAIN n with an exact countdown, WAITING about X as an estimate (train wait plus ride, one trainload a trip), or NO SOURCE with no ETA and the clerk's next look. Read-only helper `sim/frontier/ship_eta.js`.
- Governor: with Initiative On he starts any project waiting for an OK. With no player budget he may start one project dearer than initiativeBudget at the start of a fresh window.
- Settings: two columns, 880px wide, Pause music button, listed in the layout-mode windows.
Tests: `tools/test_shipments.mjs`, `test_shipments_clerk.mjs`, `test_shipments_tab.mjs`, `test_shipments_trains.mjs`, `test_rail_ledger.mjs`.

## Governor workers keep to their camps (2026-11-22)

- Once a town has a built work camp of a kind (lumber camp: timber, quarry: stone, food camp: food), governor workers take that resource only at spots beside such a camp: within `workers.campNear` (150) of it, or the camp's one nearest spot inside `campReach` when none is that close. A kind with no built camp is not held; war camps are not held.
- A governor worker already working away from the camps keeps going. The governor moves him to a camp spot of the same resource only once one has room, at most `workers.campMovesPerReview` (2) per review. The player's own picks are never moved, and the player may send a worker to any spot in reach.
- The governor puts a worker on a spot only if the spot still keeps all its workers busy with him there. A worker handing in his load before a spot he was already given is not given it again.
- Rebalance and the Grow focus food hands use the same camp-side spots, only ones with room.
- Waiting: a governor worker with no camp-side spot waits inside the town hall (`worker.wait`, `shelter.wait`); when the hall is full he waits outside and tries again every `workers.waitRetryTicks` (1200). The governor trains no worker while one waits. Roster: "Waiting in the hall for a spot beside a camp". Waiting workers stay in during peace and are not let out when a war ends; one waiting may still mend for the general.
- Town hall card: the Workers inside section shows in peace too, with "Send all N workers in" / "Send the other N in" and Back to work (command `hallShelter`). After Back to work the governor leaves them alone for `workers.waitGraceTicks` (1200); a job or order by hand ends the wait and makes the worker the player's.
- Another camp: while a worker waits, the governor (Initiative on, bots too) builds another camp beside a spot with none: scarcest resource first, a rich deposit before an ordinary spot, then nearest the hall; within the tier camp limit, one project at a time. Otherwise the status line says why (no camp slot at this hall tier, saving for a quarry, no free ground, stores full, after the current project).
- Placeholders, to tune. Code: `sim/frontier/workers.js`, `governor.js`, `structures.js`, `worker_panel.js`, `frontier_build_ui.js`. Test: `game/tools/test_camp_side.mjs`.

## Camp card Move extras and tired camps (2026-11-22)

- Camp card Workers section: "Workers at this camp N" (workers on the camp's kind of spots within campReach). Under the bar: "X over the max of M", "Room for X more (max M)" or "At the max of M". The max counts only trips to this camp, so a worker carrying on to a far hall while the camp is full does not drag it down.
- Move extras button (shows when over the max): hands the workers past each spot's max back to the governor (by 'g'), the governor's own first, then those with no load; one carrying hands his load in first (`w.offSpot`). The governor puts them on a camp spot with room or they wait in the town hall; with Initiative off they stand idle. Command frontier `campExtras {town, building}`, `workers.campExtras`.
- Tired camp alert: once when a town's work camp goes over the max ("<Town> food camp: 14 workers over the max"), listed in the all-towns needs ("work camp over its max", weight 5). `workers` econTick sets `s.tiredCamps` [{id, type, extra, n, max}].
- Map marker: a small painted plate over a tired camp (red diamond "!", worker icon, "14 too many") with a soft red glow that pulses; clicks pass through to the camp; hover gives the full sentence (`town_hover.js`, `.hallpill.camptired`).
- The full-camp rule (2026-11-06) is unchanged: a full camp sends workers on to the hall or a storehouse.
- Workers view (2026-11-22, follow-up): in the town panel (O), the Workers button shows a red count of the town's work camps over their max. On the Workers tab (not Groups, Spots or Log) a "Camps over their max" box sits above the worker cards: one row per camp (at most 2, the rest counted in the header) with a numbered red diamond, camp name, "N working, max M", red "+X", Move extras (same as the camp card) and Go to (camera to the camp). The cards show one row fewer while the box is there, so the panel keeps its size.
- Minimap: each of your work camps over its max gets the same numbered red diamond with a pulsing glow; hover names the camp and the numbers. Numbers run across all your towns (`src/tired_camps.js`).
- Test: `game/tools/test_camp_extras.mjs`.

- One max per spot (2026-11-22, round 3): a spot's max is its fixed worker number (`resource_spots.json` `stages.supports`: 6 ordinary, 12 rich, 14 rich forest), used by the spot card, camp card, Workers view box, map marker, alert and governor. This replaces the 2026-11-06 trip-based Tired rule (max = supports x campTripSeconds / trip seconds); `resource_spots.js` `overwork()` best = `supportsWorkers()`, the tripSeconds argument is unused.
- Spot card: "Workers N, max M"; status "Tired: X over the max, they add little", "At the max" or "Room for more workers"; "Tired when: more workers than its max".
- Each spot counts for its nearest camp of that kind only (ties: lower building id). A worker told off his spot who is still handing in his load no longer counts. Shared by sim and UI: `src/sim/frontier/camp_load.js` `campLoad(s, b, {R, index, stages, count, known})` returns {n, max, extra, spots}; `spotCounts(sites)`.
- Move extras confirmation: a news line (kind `campMoved`, a callout for 6 seconds): "<Town> <camp>: N workers moved off. A to another spot, B wait in the town hall, C hand in their load first, D stand idle". The button reads "Moving" (disabled) for 2.5 seconds after the press, on the camp card and in the Workers view.
- Town panel press hold (2026-11-22, round 4): the town panel (O) and the build mini bar hold their redraw while the mouse button is down on them (`frontier_panel.js` pressedAt / held(), at most 2 seconds, redraw on mouse up), so the once-a-second redraw no longer swaps a button out from under a press (lost clicks, seen on Move extras in the Workers view). The camp card already had this guard (inspectionPressed).
- Trap check speed (no rule change, see F5.2): `placement.check` keeps one flood of the town grid per tick and skips the second flood when the flooded cells round the footprint still join each other (`building_safety.js` `coverKeepsFlood`); a road or gate on free ground never floods again. `buildingSafety` keeps the built-town flood per grid while walls and built buildings stay the same. Same answers as the old code on 33,600 placement and 19,200 safety checks; the generals' room check on a late save went from about 4 s to about 0.3 s every 30 s. Test: `game/tools/test_cover_flood.mjs`.

## General, governor and lieutenant logs; full quarter after the list (2026-11-22)

- After his list the general goes on with supply tents to their max in peace too, and saves and grows the quarter for them. When a building of his list needs the hall war upgrade and the list has none (Siege), he saves for the upgrade first ("saving for the town hall war upgrade"). In a war on his own town he adds no new buildings (it would use up timber and stone); he only rebuilds ruins (2026-11-22).
- General's log: at the bottom of a town's General tab and of the war camp's General tab, a row with the newest line, the time and the count. Click it to open the log in the tab: Back, day headers, ten lines a page, newest first, Newer and Older buttons with Page N of M, and a tag per line (Built, Land, Saving, Stuck, War). Point at a line for more in the box under the list. He logs buildings he places, the hall war upgrade, ruins he rebuilds, what he starts saving for, the red line when he is stuck, the quarter he marks out or grows, fund money put in the war chest when attacked, pushes and probes, beaten pushes, sorties; at a camp also camp buildings, the camp hall upgrade and the palisade line.
- Governor's log: the same row at the bottom of the Governor tab. He logs buildings he places, streets he lays, cells he zones and workers he starts training (tags Built, Land, Workers).
- Lieutenant's log: the same row on the While I'm away page (replaces the old scrolling list). Lines: raids, Rallies, ambushes, War Lanterns, Shakedowns and Sweeps (War), hires, bails, the clinic and crew let go (Crew), the captain falling (Stuck), the rest (Order); each notes day or night. It keeps settings `lieutenant.logEntries` (20) lines.
- Each town and war camp log keeps `logs.keep` (30) lines, saved with the game. A line that comes again within `logs.sameSeconds` (120) of its last time moves to the top and counts up ("Started training a worker (3 times)"). Placeholders.
- Wording: "No room for supply tents" / "Placed supply tents" (no "a" before a plural name).
- Code: `sim/frontier/action_log.js` (logAct, generalLine), `src/action_log_ui.js` (row and paged view for the four windows), `sim/frontier/frontier.js` (logs a general's command that went through). Test: `game/tools/test_action_log.mjs`. No control changes.
