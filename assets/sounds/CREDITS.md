# Sound credits

All sounds are by Kenney (www.kenney.nl), license CC0 1.0 (public domain, no credit required).
Packs: Impact Sounds (kenney.nl/assets/impact-sounds), RPG Audio (kenney.nl/assets/rpg-audio).
Original pack files are kept in Audio/.

| File | Original file(s) | Pack |
|---|---|---|
| katana_draw_1.ogg | drawKnife1.ogg | RPG Audio |
| katana_draw_2.ogg | drawKnife2.ogg | RPG Audio |
| sword_slash_1.ogg | knifeSlice.ogg | RPG Audio |
| sword_slash_2.ogg | knifeSlice2.ogg | RPG Audio |
| sword_chop_1.ogg | chop.ogg | RPG Audio |
| katana_hit_metal_1.ogg | impactMetal_medium_000.ogg | Impact Sounds |
| katana_hit_metal_2.ogg | impactMetal_heavy_000.ogg | Impact Sounds |
| katana_clash_1.ogg | impactPlate_medium_000.ogg | Impact Sounds |
| club_hit_1.ogg | impactWood_heavy_000.ogg | Impact Sounds |
| club_hit_2.ogg | impactWood_heavy_001.ogg | Impact Sounds |
| club_hit_3.ogg | impactWood_heavy_002.ogg | Impact Sounds |
| punch_hit_1.ogg | impactPunch_medium_000.ogg | Impact Sounds |
| punch_hit_2.ogg | impactPunch_medium_001.ogg | Impact Sounds |
| punch_hit_heavy_1.ogg | impactPunch_heavy_000.ogg | Impact Sounds |
| crit_hit_1.ogg | impactPunch_heavy_002.ogg + impactMetal_heavy_001.ogg (layered) | Impact Sounds |
| crit_hit_2.ogg | impactPunch_heavy_003.ogg + impactWood_heavy_003.ogg (layered) | Impact Sounds |
| death_thud_1.ogg | impactSoft_heavy_000.ogg | Impact Sounds |
| death_thud_2.ogg | impactSoft_heavy_001.ogg | Impact Sounds |
| knockdown_thud_1.ogg | dropLeather.ogg | RPG Audio |

## ElevenLabs ability cues (2026-10-30)

Generated with ElevenLabs sound effects; source clips in `assets/sounds/new_sounds/`. Used in `render/sound.js` `ABILITY_CUE`.

| File | Used for |
|---|---|
| ability_dash_1.ogg | Shinobi Shadow Step |
| ability_finisher_1.ogg | Shinobi Assassinate; Kuroda Threefold (pitch 1.2) |
| ability_buff_1.ogg | Ronin Red Lantern |
| ability_cast_1.ogg | Loaded, not used by a cue yet |

## Gatling gun (2026-11-10)

Built from a clip, layered with rifle shots. There is no start clip.

| File | Used for |
|---|---|
| gatling_loop_1.ogg | Gatling firing loop |
| gatling_end_1.ogg | Gatling wind-down |
| horse_whistle_1.ogg | Horse whistle summon (, Stable Audio) |

## ElevenLabs arrow clips (2026-11-12)

Cut from the ElevenLabs clips arrowoosh1.wav and arrowoosh2.wav (each holds a flight and an impact). Used in `render/sound.js`.

| File | Used for |
|---|---|
| arrow_whoosh_1.ogg | Arrow in flight (from arrowoosh1, 0.50 to 1.045 s) |
| arrow_whoosh_2.ogg | Arrow in flight (from arrowoosh2, 0.80 to 1.235 s) |
| arrow_hit_1.ogg | Arrow hitting a unit (from arrowoosh1, 1.045 to 1.45 s) |
| arrow_hit_2.ogg | Arrow hitting a unit (from arrowoosh2, 1.235 to 1.65 s) |

## ElevenLabs wildlife clips (2026-11-24)

Cleaned from generated takes. Used in `render/sound.js` (wild) from `render/crow_fx.js`.

| File | Used for |
|---|---|
| crow_caw_1.ogg, crow_caw_2.ogg | Soft cawing from crow flocks near the camera |
| crow_scatter_1.ogg to crow_scatter_3.ogg | Wingbeats of a flock bursting up at gunfire, cannon, blasts or a charging rider |
| deer_alarm_1.ogg, deer_alarm_2.ogg | Deer startled and running (wildlife W3); softened 2026-11-24: lowpass-filtered, played at volume 0.22 and pitch 0.86 to 0.94 (render/sound.js) |
| boar_grunt_1.ogg, boar_charge_1.ogg | Boar grunting and charging (wildlife W3) |
| wolf_pack_howl_1.ogg, wolf_pack_howl_2.ogg | Wolf pack howling at night (wildlife W4) |
| wolf_attack_1.ogg, wolf_attack_2.ogg | Wolves snarling as they attack (wildlife W4) |
| bear_roar_1.ogg, bear_roar_2.ogg | Bear roaring as it attacks (wildlife W4) |
- Bridge winch, timber swing (2) and lock sounds (bridge_*.ogg): generated with ElevenLabs sound effects, trimmed and faded, 2026-12-02.
