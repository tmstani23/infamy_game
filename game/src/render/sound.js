// Combat sounds (Kenney packs, CC0; list in assets/sounds/CREDITS.md), played from the
// sim's per-tick hits and casts and from swings starting. Quieter with distance from the
// camera, a little random pitch so repeats don't sound the same. K mutes. Purely output.
import {normalizeAudioSettings,readAudioSettings,saveAudioSettings} from '../audio_settings.js';
import { pointAt } from '../sim/frontier/rail_route.js';
const SWORDS = new Set(['ronin', 'swordsman', 'ninja_leader', 'ninja_grunt', 'ninja_tanto', 'koruda_enforcer']);
const SPEARS = new Set(['rival_yakuza', 'kuroda_spearman']);
const CLUBS = new Set(['thug', 'brute', 'enforcer', 'demolitions', 'lookout','shinobi_enforcer']);
const SOFT = [0, 1, 2, 3, 4].map(i => `Audio/impactSoft_medium_00${i}`);
const FILES = ['Audio/impactBell_heavy_002', 'Audio/impactBell_heavy_004', 'sword_slash_1', 'sword_slash_2', 'sword_chop_1', 'katana_hit_metal_1', 'katana_hit_metal_2', 'katana_clash_1',
  'katana_draw_1', 'katana_draw_2', 'club_hit_1', 'club_hit_2', 'club_hit_3', 'crit_hit_1', 'crit_hit_2',
  'death_thud_1', 'death_thud_2', 'knockdown_thud_1', ...SOFT,
  'Audio/handleCoins', 'Audio/handleCoins2', 'Audio/doorOpen_1', 'Audio/doorOpen_2', 'Audio/bookOpen', 'Audio/impactMetal_light_000', 'Audio/impactMetal_light_001', 'Audio/impactMetal_light_002', 'punch_hit_1', 'punch_hit_2', 'punch_hit_heavy_1',
  'Audio/impactPlank_medium_000', 'Audio/impactPlank_medium_001', 'Audio/impactPlank_medium_002', 'Audio/creak1', 'Audio/creak2', 'Audio/creak3', 'Audio/impactWood_heavy_000', 'Audio/impactWood_heavy_001', 'Audio/impactSoft_heavy_000', 'Audio/impactSoft_heavy_001'];   // ships S6
// Punch fallback for models without a dedicated weapon route; heavy impacts use a lower pitch.
const FISTS = new Set(['thug', 'brute', 'enforcer', 'demolitions', 'lookout', 'police']), HEAVY_FISTS = new Set(['brute', 'enforcer', 'demolitions']);
// the own clips (Suno), any of .ogg/.mp3/.wav in assets/sounds; until one is there its Kenney fallback plays
const CUSTOM = { fire_ignite_1: [], fire_building_loop_1: [], fire_building_collapse_1: [], fire_campfire_loop_1: [], ability_war_shout_1: [],   // fire and war shout clips (2026-11-28, ElevenLabs)
  gatling_loop_1: [], gatling_end_1: [], arrow_whoosh_1: [], arrow_whoosh_2: [], arrow_hit_1: [], arrow_hit_2: [], punch_main: ['punch_hit_1', 'punch_hit_2'], punch_main_heavy: ['punch_hit_heavy_1'], punch_main_2: [], punch_main_3: [], rifle_shot_1: [], dynamite_1: [], dynamite_2: [], dynamite_3: [], use_1: ['Audio/doorOpen_1', 'Audio/doorOpen_2'], use_2: [], use_3: [], loot_coins_1: ['Audio/handleCoins', 'Audio/handleCoins2'], ability_dash_1: [], ability_buff_1: [], ability_cast_1: [], ability_finisher_1: [], hoof_walk_1: [], hoof_walk_2: [], hoof_gallop_1: [], hoof_gallop_2: [], horse_whistle_1: [], horse_whistle_2: [], omnibus_roll_1: [], omnibus_roll_2: [], omnibus_roll_3: [], rickshaw_roll_1: [], rickshaw_roll_2: [], gate_open_1: [], cannon_fire_1: [], cannon_fire_2: [], cannon_fire_3: [], train_run_1: [], train_approach_1: [], train_brake_1: [], train_whistle_1: [], crow_caw_1: [], crow_caw_2: [], crow_scatter_1: [], crow_scatter_2: [], crow_scatter_3: [], deer_alarm_1: [], deer_alarm_2: [], boar_grunt_1: [], boar_charge_1: [], wolf_pack_howl_1: [], wolf_pack_howl_2: [], wolf_attack_1: [], wolf_attack_2: [], bear_roar_1: [], bear_roar_2: [], horse_whinny_1: [], horse_whinny_2: [],
  bridge_winch_1: [], bridge_swing_1: [], bridge_swing_2: [], bridge_lock_1: [] };   // P7 swing bridges (2026-12-02, ElevenLabs, originals in new_sounds/bridge)
// hero ability activation cues (the clips 2026-10-30), layered over each ability's own sounds; [clip, pitch].
// Each clip used once per hero so skills don't sound alike; abilities not listed keep only their old sounds
const ABILITY_CUE = { shadowstep: ['ability_dash_1', 1], assassinate: ['ability_finisher_1', 1],   // Shinobi
  lantern: ['ability_buff_1', 1],   // Yakuza ronin (Iaido Dash, Intimidate, Rally keep their katana/impact sounds)
  threefold: ['ability_finisher_1', 1.2] };   // Kuroda boss: storm
for (let i=1;i<=4;i++) CUSTOM[`katana_slash_${i}`]=['sword_slash_1','sword_slash_2'];
for (let i=1;i<=4;i++) {
  CUSTOM[`spear_thrust_${i}`]=['sword_slash_1','sword_slash_2'];
  CUSTOM[`club_thud_${i}`]=['club_hit_1','club_hit_2','club_hit_3'];
}
// the bear's paw rake (fix list 2026-11-30): a growl with a heavy whoosh on the swing, claws tearing on the hit;
// bear_swipe_1/2 and bear_claw_hit_1/2 in assets/sounds; until they are there the old club whoosh and hit play
for (let i=1;i<=3;i++) { CUSTOM[`bear_swipe_${i}`]=[]; CUSTOM[`bear_claw_hit_${i}`]=[]; }
const BEAR_RIP_TICKS = 70, bearRipAt = new Map();   // the claw rip at most every 3.5 s per bear (2026-12-01)
const HEAR = 24, MAX_VOICES = 14;

export function createSound({ base = '../assets/sounds/',storage } = {}) {
  let ctx = null, master = null, effects=null, voices = 0, settings=readAudioSettings(storage),ready=null;
  const lastVariants=new Map();
  const listeners=new Set();
  function apply(){if(master)master.gain.value=settings.muted?0:settings.master;if(effects)effects.gain.value=settings.effects*1.5;}
  function setSettings(patch){settings=normalizeAudioSettings({...settings,...patch});apply();saveAudioSettings(settings,storage);for(const fn of listeners)fn({...settings});return {...settings};}
  const buffers = {};
  // browsers only allow audio after a key press or click
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain();
    effects=ctx.createGain();effects.connect(master);
    const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-6;limiter.knee.value=12;limiter.ratio.value=6;limiter.attack.value=.003;limiter.release.value=.15;
    master.connect(limiter).connect(ctx.destination);apply();
    const load=(f,ext)=>fetch(`${base}${f}.${ext}`).then(r=>{if(!r.ok)throw Error('Sound unavailable');return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b)).then(b=>{buffers[f]=b;});
    // the rifleman's shot (2026-10-29: made with Suno, dropped in as assets/sounds/rifle_shot_1 .ogg, .mp3 or .wav; missing = silent)
    const custom=Object.keys(CUSTOM).map(f=>load(f,'ogg').catch(()=>load(f,'mp3')).catch(()=>load(f,'wav')).catch(()=>{}));
    ready=Promise.all([...custom,...FILES.map(f=>load(f,'ogg').catch(()=>{}))]);
  }
  addEventListener('keydown', unlock);
  addEventListener('mousedown', unlock);

  // the clips (name plus numbered variants, e.g. use_1/use_2/use_3 or punch_main/punch_main_2), else the fallback list
  const pickCustom = name => {
    const base = name.replace(/_\d+$/, ''), mine = Object.keys(CUSTOM).filter(k => buffers[k] && new RegExp(`^${base}(_\\d+)?$`).test(k));
    return mine.length ? mine : CUSTOM[name];
  };
  function variant(family, volume, pitch=1) {
    if (!ctx || settings.muted || voices >= MAX_VOICES || volume <= 0.01) return;
    const pool=pickCustom(family),choices=pool.length>1?pool.filter(name=>name!==lastVariants.get(family)):pool;
    const name=choices[Math.floor(Math.random()*choices.length)];
    lastVariants.set(family,name);play(name,volume,pitch);
  }
  const swordSlash=volume=>variant('katana_slash_1',volume);
  function play(names, volume, pitch = 1) {
    if (!ctx || settings.muted || voices >= MAX_VOICES || volume <= 0.01) return;
    const name = [].concat(names)[Math.floor(Math.random() * [].concat(names).length)], buf = buffers[name];
    if (!buf) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = pitch * (0.92 + Math.random() * 0.16);
    g.gain.value = volume;
    src.connect(g).connect(effects);
    voices++;
    src.onended = () => voices--;
    src.start();
  }
  // the Gatling gun (2026-11-10): the firing loop until it stops, then the wind-down (crank-up clip dropped: sounded janky); the loop starts with the first shot, after the silent spin
  const gatlings = new Map();   // gun id -> { g, parts }
  function gatling(c, v) {
    if (!ctx) return;
    const cur = gatlings.get(c.a);
    if (c.kind === 'gatlingStop') {
      if (cur) { const t = ctx.currentTime; cur.g.gain.setTargetAtTime(0, t, 0.03); for (const p of cur.parts) try { p.stop(t + 0.2); } catch {} gatlings.delete(c.a); }
      if (!settings.muted && v > 0.01) play('gatling_end_1', 0.8 * v, 1);
      return;
    }
    if (cur || settings.muted || v <= 0.01 || !buffers.gatling_loop_1) return;
    const g = ctx.createGain(); g.gain.value = 0.8 * v; g.connect(effects);
    const loop = ctx.createBufferSource(); loop.buffer = buffers.gatling_loop_1; loop.loop = true;
    loop.connect(g); loop.start();
    gatlings.set(c.a, { g, parts: [loop] });
  }
  // Wolves howling (wildlife W4, 2026-11-24): heard far past the camera's normal hearing, fading with distance
  // from the middle of the view and panned toward the pack's side of the screen (me.right: the screen's right on the ground)
  const HOWL_REACH = 900;
  function farPanned(family, c, me, volume, reach) {
    if (!ctx || settings.muted || !me || me.place !== (c.place ?? 'world') || voices >= MAX_VOICES) return;
    const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz), v = volume * Math.max(0, 1 - d / reach) ** 1.4;
    if (v <= 0.01) return;
    const pool = pickCustom(family), name = pool[Math.floor(Math.random() * pool.length)], buf = buffers[name];
    if (!buf) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = buf; src.playbackRate.value = 0.96 + Math.random() * 0.08;
    g.gain.value = v; pan.pan.value = d > 1 ? Math.max(-0.85, Math.min(0.85, (dx * (me.right?.[0] ?? 1) + dz * (me.right?.[1] ?? 0)) / d)) : 0;
    src.connect(g).connect(pan).connect(effects);
    voices++; src.onended = () => voices--; src.start();
  }
  // loudness for something at (x, z) heard at the camera (nothing from other places)
  // heard from the middle of the camera's view, as far as the view reaches (me.hear, render/view.js audioFocus); the hero's
  // own spot (me.hero) only keeps the short range
  const near = (me, x, z, place) => !me || place !== me.place ? 0 : Math.max(0, 1 - Math.hypot(x - me.x, z - me.z) / (me.hear ?? HEAR));

  // a temple bell, made on the spot (no file): a few soft partials that ring out (raid alarm)
  let lastTapTick = -1;
  function bell() {
    if (!ctx || settings.muted) return;
    const t0 = ctx.currentTime;
    for (const [f, v, len] of [[392, 0.35, 2.6], [784, 0.16, 1.8], [1046, 0.09, 1.2], [1568, 0.05, 0.8]]) {
      for (const at of [0, 0.55]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t0 + at);
        g.gain.exponentialRampToValueAtTime(v, t0 + at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
        o.connect(g).connect(effects);
        o.start(t0 + at); o.stop(t0 + at + len);
      }
    }
  }

  // Movement loops (2026-11-06): wheels under moving vehicles, hooves under horses and a riding hero.
  // One looping source per moving thing in earshot (nearest MAX_LOOPS), faded in and out, volume by distance.
  const MAX_LOOPS = 4, HORSES = new Set(['calico', 'mare', 'mare_saddled']), loops = new Map(), lastPos = new Map();
  const loopOf = (e, speed) => {
    const m = e.model || e.type;
    if (e.cavalry && speed > 1) return ['hoof_gallop_1', 0.5, 1];   // war cavalry always gallops when it moves (2026-11-12)
    if (e.mounted || (HORSES.has(m) && !e.rider)) return speed > 12 ? ['hoof_gallop_1', 0.5, 1] : ['hoof_walk_1', 0.45, 1];
    if (m === 'omnibus') return ['omnibus_roll_1', 0.5, 1];
    if (m === 'rickshaw' || m === 'rickshaw_horse') return ['rickshaw_roll_1', 0.45, 1];
    if (m === 'ox_cart') return ['omnibus_roll_1', 0.3, 0.72];   // no cart clip yet: the coach, slower and lower
    return null;
  };
  function startLoop(family, pitch) {
    const pool = pickCustom(family).filter(n => buffers[n]); if (!pool.length) return null;
    const buf = buffers[pool[Math.floor(Math.random() * pool.length)]], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; src.playbackRate.value = pitch * (0.95 + Math.random() * 0.1);
    g.gain.value = 0; src.connect(g).connect(effects); src.start(0, Math.random() * buf.duration);
    return { src, g, family };
  }
  function stopLoop(id) { const l = loops.get(id); if (!l) return; const t = ctx.currentTime; l.g.gain.setTargetAtTime(0, t, 0.08); l.src.stop(t + 0.5); loops.delete(id); }
  // Fire (2026-11-28, clips): a crackle loop at each lit camp fire and a bigger roar at each burning war
  // structure, the nearest few only, by distance; a whoosh when a structure catches and a crash when one falls.
  const fireLoops = new Map(), fireSeen = new Map(), MAX_FIRE_LOOPS = 3;
  function fireSounds(state, me) {
    if (!ctx) return;
    const want = [], world = me?.place === 'world', structs = world ? state.frontier?.structures || [] : [];
    for (const st of structs) {
      const was = fireSeen.get(st.key), v = near(me, st.x, st.z, 'world') ** 0.8;
      if (was && v > 0.02) {
        if (st.fire && !was.fire) variant('fire_ignite_1', 0.6 * v);
        if (st.hp <= 0 && was.hp > 0) variant('fire_building_collapse_1', 0.8 * v);
      }
      fireSeen.set(st.key, { fire: !!st.fire, hp: st.hp });
      if (st.fire && st.hp > 0 && v > 0.02) want.push({ id: 'st:' + st.key, k: 'fire_building_loop_1', g: 0.55 * v });
    }
    if (fireSeen.size > 400) fireSeen.clear();
    if (world) for (const f of Object.values(state.campfires || {})) {
      if (!f.lit || f.out) continue;
      const v = near(me, f.x, f.z, 'world');
      if (v > 0.02) want.push({ id: 'cf:' + f.id, k: 'fire_campfire_loop_1', g: 0.35 * v });
    }
    want.sort((a, b) => b.g - a.g);
    const keep = new Map(settings.muted ? [] : want.slice(0, MAX_FIRE_LOOPS).map(w => [w.id, w]));
    for (const [id, l] of [...fireLoops]) if (!keep.has(id)) { const t = ctx.currentTime; l.g.gain.setTargetAtTime(0, t, 0.25); l.src.stop(t + 1.2); fireLoops.delete(id); }
    for (const [id, w] of keep) {
      let l = fireLoops.get(id);
      if (!l) { l = startLoop(w.k, 1); if (!l) continue; fireLoops.set(id, l); }
      l.g.gain.setTargetAtTime(w.g, ctx.currentTime, 0.3);
    }
  }
  function movementLoops(state, me) {
    if (!ctx) return;
    // a Gatling whose crew went down or was taken away mid-burst sends no stop: end its loop here (2026-11-21)
    for (const [id, gl] of [...gatlings]) { const e = state.entities[id]; if (!e || e.dead || e.downed || !e.gat) { const t = ctx.currentTime; gl.g.gain.setTargetAtTime(0, t, 0.05); for (const p of gl.parts) try { p.stop(t + 0.3); } catch {} gatlings.delete(id); } }
    const want = [];
    for (const e of Object.values(state.entities)) {
      if (e.dead || e.aboard) continue;
      const m = e.model || e.type; if (!(e.mounted || HORSES.has(m) || m === 'omnibus' || m === 'rickshaw' || m === 'rickshaw_horse' || m === 'ox_cart')) continue;
      const p = lastPos.get(e.id); lastPos.set(e.id, [e.x, e.z, e.place]);
      if (!p || p[2] !== e.place) continue;
      const speed = Math.hypot(e.x - p[0], e.z - p[1]) * 20, v = near(me, e.x, e.z, e.place);
      if (speed < 0.6 || speed > 400 || v <= 0.02) continue;
      const k = loopOf(e, speed); if (k) want.push({ id: e.id, k, v });
    }
    want.sort((a, b) => b.v - a.v);
    const keep = new Map(want.slice(0, MAX_LOOPS).map(w => [w.id, w]));
    for (const id of [...loops.keys()]) { const w = keep.get(id); if (!w || w.k[0] !== loops.get(id).family || settings.muted) stopLoop(id); }
    if (settings.muted) return;
    for (const [id, w] of keep) {
      let l = loops.get(id);
      if (!l) { l = startLoop(w.k[0], w.k[2]); if (!l) continue; loops.set(id, l); }
      l.g.gain.setTargetAtTime(w.k[1] * w.v, ctx.currentTime, 0.12);
    }
    if (lastPos.size > 600) for (const id of lastPos.keys()) if (!state.entities[id]) lastPos.delete(id);
  }
  // Steam trains (2026-11-07, his clips in assets/sounds/new_sounds/train): a whistle when one leaves a station,
  // the running loop while it moves, the approach as it nears the next station (about the edge of town:
  // TRAIN.approach seconds out) and the brakes just before it stops. Heard further than other sounds; each clip
  // follows its train's volume by distance while it plays (the approach starts out of earshot and swells as it comes in).
  const TRAIN = { range: HEAR * 3.5, run: 0.55, approach: 0.7, brake: 0.65, whistle: 0.75, approachSec: 12, brakeSec: 2.5, maxLoops: 3 };
  const trainState = new Map();   // train id -> { d, tick, speed, moving, approach, brake, loop, clips: [] }
  const trainEar = (me, x, z) => !me || me.place !== 'world' ? 0 : Math.max(0, 1 - Math.hypot(x - me.x, z - me.z) / TRAIN.range) ** 1.5;
  function trainClip(name, base) {
    const buf = buffers[name]; if (!buf) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = 0;
    src.connect(g).connect(effects); src.start();
    const c = { src, g, base, done: false }; src.onended = () => { c.done = true; }; return c;
  }
  function trainSounds(state, me) {
    if (!ctx) return;
    const rail = state.frontier?.rail, trains = rail?.trains || {}, links = rail?.links || {}, now = state.tick ?? 0;
    for (const [id, s] of [...trainState]) if (!trains[id]) { if (s.loop) { s.loop.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2); s.loop.src.stop(ctx.currentTime + 1); } for (const c of s.clips) c.src.stop(); trainState.delete(id); }
    const loud = [];
    for (const t of Object.values(trains)) {
      const l = links[t.link]; if (!l?.done || !l.points?.length) continue;
      let s = trainState.get(t.id);
      if (!s) trainState.set(t.id, s = { d: t.d, tick: now, speed: 0, moving: t.wait <= 0, clips: [] });
      if (now !== s.tick) { const v = Math.abs(t.d - s.d) / Math.max(1, now - s.tick) * 20; s.speed = v > 0 ? s.speed * 0.6 + v * 0.4 : s.speed; s.d = t.d; s.tick = now; }
      const p = pointAt(l, t.d), v = settings.muted ? 0 : trainEar(me, p.x, p.z), moving = t.wait <= 0;
      if (moving && !s.moving && v > 0.01) s.clips.push(trainClip('train_whistle_1', TRAIN.whistle));   // pulls out of the station
      if (moving !== s.moving) { s.moving = moving; s.approach = false; s.brake = false; }
      const left = (t.dir > 0 ? l.length - t.d : t.d) / Math.max(4, s.speed || t.speed || 20);   // seconds to the next station
      if (moving && s.speed > 0) {
        if (!s.approach && left <= TRAIN.approachSec && left > TRAIN.brakeSec) { s.approach = true; if (me?.place === 'world' && !settings.muted) s.clips.push(trainClip('train_approach_1', TRAIN.approach)); }
        if (!s.brake && left <= TRAIN.brakeSec) { s.brake = true; if (me?.place === 'world' && !settings.muted) s.clips.push(trainClip('train_brake_1', TRAIN.brake)); }
      }
      s.clips = s.clips.filter(c => c && !c.done);
      for (const c of s.clips) c.g.gain.setTargetAtTime(c.base * v, ctx.currentTime, 0.1);
      if (moving && v > 0.01) loud.push({ s, v }); else if (s.loop) { s.loop.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); s.loop.src.stop(ctx.currentTime + 1.5); s.loop = null; }
    }
    loud.sort((a, b) => b.v - a.v);
    loud.forEach(({ s, v }, k) => {
      if (k >= TRAIN.maxLoops) { if (s.loop) { s.loop.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); s.loop.src.stop(ctx.currentTime + 1.5); s.loop = null; } return; }
      if (!s.loop) { const buf = buffers.train_run_1; if (!buf) return; const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.loop = true; g.gain.value = 0; src.connect(g).connect(effects); src.start(0, Math.random() * buf.duration); s.loop = { src, g }; }
      s.loop.src.playbackRate.value = Math.max(0.8, Math.min(1.15, 0.8 + (s.speed || 20) / 100));   // a slow train (in view) chuffs slower
      s.loop.g.gain.setTargetAtTime(TRAIN.run * v, ctx.currentTime, 0.25);
    });
  }
  // P7 swing bridges (2026-12-02): the winch cranking while someone works it (stopped when they walk off), the deck's
  // groan when it starts to turn, a knock and bolt when it comes to rest open or shut. Heard like any world sound.
  const BRIDGE = { winch: 0.45, swing: 0.6, lock: 0.55 };
  let bridgePlaces = {};
  const bridgeState = new Map();
  function bridgeSounds(state, me) {
    if (!ctx) return;
    for (const [id, r] of Object.entries(state.frontier?.bridges || {})) {
      const at = bridgePlaces[id]; if (!at) continue;
      let b = bridgeState.get(id); if (!b) { bridgeState.set(id, b = { turn: r.turn ?? 0, work: r.work ?? 0, winch: null }); continue; }
      const turn = r.turn ?? 0, work = r.work ?? 0, v = settings.muted ? 0 : near(me, at.x, at.z, 'world');
      if (work > b.work && !b.winch && v > 0.05) b.winch = trainClip(pickCustom('bridge_winch_1')[0], BRIDGE.winch);
      if (b.winch && (work === 0 || b.winch.done)) { if (!b.winch.done) { b.winch.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); b.winch.src.stop(ctx.currentTime + 0.4); } b.winch = null; }
      if (b.winch) b.winch.g.gain.setTargetAtTime(b.winch.base * v, ctx.currentTime, 0.1);
      // (the frontier snapshot comes a few times a second: a turn leaving a rest starts it, one reaching a rest ends it)
      const rest = t => t === 0 || t === 1;
      if (v > 0.05 && rest(b.turn) && turn !== b.turn) variant('bridge_swing_1', BRIDGE.swing * v, 0.95 + Math.random() * 0.08);
      if (v > 0.05 && rest(turn) && !rest(b.turn)) variant('bridge_lock_1', BRIDGE.lock * v);
      b.turn = turn; b.work = work;
    }
  }
  let heroPlace = null, gatesBusy = new Set();

  return {
    bell,
    setBridges(places) { bridgePlaces = places || {}; },   // P7: id -> { x, z } of each swing bridge (main.js, world.json fords)
    // a UI cue for the hero's own actions (Space use): the clip or its fallback
    cue(name, volume = 0.5) { play(pickCustom(name), volume); },
    clip(name, volume = 0.5, pitch = 1) { play(name, volume, pitch); },
    wild(name, volume, pitch = 1) { variant(name, volume, pitch); },   // wildlife (render/crow_fx.js): a clip family, volume already set by distance   // one named clip, no variants (Watch the city)
    toggleMute() { return setSettings({muted:!settings.muted}).muted; },
    setSettings,getSettings:()=>({...settings}),
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    async preview(){unlock();await ready;if(!buffers.katana_clash_1||settings.muted||!settings.master||!settings.effects)return false;play('katana_clash_1',.55);return true;},
    // after each tick: new swings, hits and casts
    // drawnWorkers: sleeping workers drawn near the camera from their trip records (worker_details.js withWorkerPresentations), so their taps are heard too
    update(state, focus, drawnWorkers = null) {
      const me = focus;
      movementLoops(state, me);
      fireSounds(state, me);
      trainSounds(state, me);
      bridgeSounds(state, me);
      // worker hammer taps (2026-11-08): quiet, only workers near the camera, at most 3 per tick, each worker about once a second
      // 2026-12-03: also sleeping workers drawn from their trip records (war camp gatherers far from your units were silent)
      if (me && state.tick !== lastTapTick) {
        lastTapTick = state.tick; let taps = 0;
        for (const e of drawnWorkers?.length ? [...Object.values(state.entities), ...drawnWorkers] : Object.values(state.entities)) {
          if (taps >= 3) break;
          if (e.ship && e.mending && !e.dead) {   // ships S6: a ship mending at its yard, a few blows a second, plank and nail
            let k = 0; for (const ch of String(e.id)) k = (k * 31 + ch.charCodeAt(0)) >>> 0;
            if ((state.tick + k) % 7 !== 0) continue;
            const v = near(me, e.x, e.z, e.place); if (v <= 0.05) continue;
            play((state.tick + k) % 3 ? `Audio/impactPlank_medium_00${(state.tick + k) % 3}` : 'Audio/impactMetal_light_001', 0.2 * v, 0.95 + (k % 5) * 0.03); taps++; continue;
          }
          if (!e.worker || e.anim !== 'hammer') continue;
          let k = 0; for (const ch of String(e.id)) k = (k * 31 + ch.charCodeAt(0)) >>> 0;
          if ((state.tick + k) % 20 !== 0) continue;
          const v = near(me, e.x, e.z, e.place); if (v <= 0.05) continue;
          play(['Audio/impactMetal_light_000', 'Audio/impactMetal_light_001', 'Audio/impactMetal_light_002'][(k + state.tick) % 3], 0.16 * v, 0.9 + (k % 7) * 0.04); taps++;
        }
      }
      // through the island gate (2026-11-06): the hero's place flips between street and world
      // (the camera's place: only a flip into or out of the island counts, not stepping into a room)
      if (me) { if (heroPlace && heroPlace !== me.place && (me.place === 'world' || heroPlace === 'world')) play(pickCustom('gate_open_1'), 0.6); heroPlace = me.place; }
      // a war camp gate creaks when somebody starts through it (2026-11-15): once per passing group
      if (state.tick % 5 === 0) {
        const busy = new Set();
        for (const w of Object.values(state.frontier?.wars?.list || {})) for (const b of w.camp?.buildings || []) {
          if (b.type !== 'gate' || b.stage !== 'built') continue;
          for (const e of Object.values(state.entities)) if (e.place === 'world' && !e.dead && !e.downed && Math.abs(e.x - b.x) < 3.5 && Math.abs(e.z - b.z) < 3.5) { busy.add(b.id); break; }
          if (busy.has(b.id) && !gatesBusy.has(b.id)) { const v = near(me, b.x, b.z, 'world'); if (v > 0.05) play(pickCustom('gate_open_1'), 0.5 * v, 0.95 + (state.tick % 7) * 0.02); }
        }
        gatesBusy = busy;
      }
      for (const e of Object.values(state.entities)) {
        if (!e.swing || e.swing.start !== state.tick - 1) continue;
        if (e.cannon) continue;   // the salute's cast plays the boom
        const v = near(me, e.x, e.z, e.place);
        if(e.model==='archer'||e.model==='mercenary'||e.type==='shinobi_geisha'||e.model==='cannon_field'||e.model==='cannon_wooden'||e.model==='fire_bomber')continue; // ranged cue is emitted at projectile release
        if (e.species === 'bear' && pickCustom('bear_swipe_1').length) variant('bear_swipe_1', .6*v, e.boss ? .85 : 1);   // Old Kuma a little deeper
        else if (SWORDS.has(e.model)) swordSlash(0.35*v);
        else if (SPEARS.has(e.model)) {
          // These clips contain the complete thrust. Special attacks have their
          // own cast events below, so their animation must not play it twice.
          if (!e.spearCombo && !e.spearSweep) variant('spear_thrust_1',.45*v);
        }
        else play(['sword_slash_1', 'sword_slash_2'], 0.2 * v, 0.7);   // heavier whoosh for clubs
      }
      for (const h of state.hits) {
        const t = state.entities[h.t], v = near(me, h.x, h.z, t?.place);
        if(h.kind==='dynamite'||h.kind==='fire'||h.kind==='train'){if(h.kill)play('knockdown_thud_1',.4*v);continue;}
        if(h.kind==='arrow'){ if(buffers.arrow_hit_1)variant('arrow_hit_1',.5*v,.95+Math.random()*.1); }   // the arrow clips 2026-11-12: a thud where it lands
        else if(h.kind==='geishabolt'||h.kind==='bullet'||h.kind==='pistolShot'){ /* flight and ability cues supply the ranged sound */ }
        else if (state.entities[h.a]?.species === 'bear' && pickCustom('bear_claw_hit_1').length) {   // the rip: not on every hit (2026-12-01), at most once in BEAR_RIP_TICKS per bear, always on a crit
          if (h.crit || state.tick - (bearRipAt.get(h.a) ?? -Infinity) >= BEAR_RIP_TICKS) { bearRipAt.set(h.a, state.tick); variant('bear_claw_hit_1', .6*v, state.entities[h.a].boss ? .85 : 1); }
          else play(['club_hit_1', 'club_hit_2', 'club_hit_3'], 0.3 * v, 0.8);   // a dull blow in between
        }
        else if (SPEARS.has(h.weapon)) { /* Complete spear clip already includes impact. Keep crit/KO layers below. */ }
        else if (SWORDS.has(h.weapon)) play(h.kind === 'dash' ? ['katana_hit_metal_1', 'katana_hit_metal_2'] : 'sword_chop_1', 0.55 * v);
        else if (CLUBS.has(h.weapon)) variant('club_thud_1',.6*v,HEAVY_FISTS.has(h.weapon)?.9:1);
        else if (FISTS.has(h.weapon)) play(pickCustom(HEAVY_FISTS.has(h.weapon) && (buffers.punch_main_heavy || !buffers.punch_main) ? 'punch_main_heavy' : 'punch_main'), 0.6 * v, HEAVY_FISTS.has(h.weapon) ? 0.9 : 1);
        else play(['club_hit_1', 'club_hit_2', 'club_hit_3'], 0.55 * v);
        if (h.crit) play(['crit_hit_1', 'crit_hit_2'], 0.6 * v);
        if (h.kill) play(t?.type === 'hero' ? 'knockdown_thud_1' : ['death_thud_1', 'death_thud_2'], 0.6 * v);
      }
      for (const c of state.casts) {
        // hidden places (world variety P3): your own only, heard wherever you are. A soft temple-bell tap when one flashes on the
        // minimap, a deeper one when it is found (stand-ins pitched up from the bell set; real chime in the ElevenLabs batch)
        if (c.kind === 'hiddenNear' || c.kind === 'hiddenFound') { if (me && c.clan === me.owner) play(c.kind === 'hiddenNear' ? 'Audio/impactBell_heavy_002' : 'Audio/impactBell_heavy_004', c.kind === 'hiddenNear' ? 0.22 : 0.3, c.kind === 'hiddenNear' ? 1.9 : 1.35); continue; }
        // a cache searched (world variety P5, sim/finds.js): the coin sound, your own only (search and unique-find sounds to come with the ElevenLabs batch)
        if (c.kind === 'findClaimed') { if (me && c.clan === me.owner) play(pickCustom('loot_coins_1'), 0.6); continue; }
        if (c.kind === 'findSearch' || c.kind === 'findStop') continue;
        if (c.kind === 'wolfHowl') { farPanned('wolf_pack_howl_1', c, me, 0.6, HOWL_REACH); continue; }
        if (c.kind === 'gatlingShot' || c.kind === 'gatlingStop') { const ear = p => p && c.place === p.place ? Math.max(0, 1 - Math.hypot(c.x - p.x, c.z - p.z) / ((p.hear ?? HEAR) * 1.5)) ** 2 : 0; gatling(c, Math.max(ear(me), ear(me?.hero))); continue; }
        if (c.kind === 'shipBroadside' || c.kind === 'shipCannon') {   // ships S4: a broadside rolls (four booms), the bow cannon one
          const ear = p => p && c.place === p.place ? Math.max(0, 1 - Math.hypot(c.x - p.x, c.z - p.z) / ((p.hear ?? HEAR) * 1.5)) ** 2 : 0, v = Math.max(ear(me), ear(me?.hero));
          if (v > 0.01) for (let k = 0; k < (c.kind === 'shipBroadside' ? 4 : 1); k++) setTimeout(() => variant('cannon_fire_1', (k ? 0.6 : 0.85) * v, 0.76 + Math.random() * 0.1), k * 110);
          continue; }
        if (c.kind === 'shipSunk') {   // ships S6: the hull groans and breaks, then the sea swallows it
          const ear = p => p && c.place === p.place ? Math.max(0, 1 - Math.hypot(c.x - p.x, c.z - p.z) / ((p.hear ?? HEAR) * 1.5)) ** 2 : 0, v = Math.max(ear(me), ear(me?.hero));
          if (v > 0.01) { play(['Audio/creak1', 'Audio/creak2', 'Audio/creak3'], 0.75 * v, 0.55); play(['Audio/impactWood_heavy_000', 'Audio/impactWood_heavy_001'], 0.6 * v, 0.6);
            setTimeout(() => play('Audio/creak2', 0.55 * v, 0.45), 1400); setTimeout(() => play(['Audio/impactSoft_heavy_000', 'Audio/impactSoft_heavy_001'], 0.7 * v, 0.5), 5300); }
          continue; }
        if (c.kind === 'cannonFire') { const ear = p => p && c.place === p.place ? Math.max(0, 1 - Math.hypot(c.x - p.x, c.z - p.z) / ((p.hear ?? HEAR) * 1.5)) ** 2 : 0, v = Math.max(ear(me), ear(me?.hero)); variant('cannon_fire_1', 0.85 * v, c.brass ? 1 : 0.88); continue; }   // 2026-11-07: only heard near the hero or the camera, fading fast
        const a = state.entities[c.a], v = near(me, c.x, c.z, c.place||a?.place);
        if(c.kind==='arrow'){ if(buffers.arrow_whoosh_1)variant('arrow_whoosh_1',.4*v,.94+Math.random()*.12); else swordSlash(.16*v); }   // the arrow flight clips (2026-11-12), the old quiet whoosh without them
        if(c.kind==='geishabolt')play('ability_finisher_1',.18*v,1.3);
        if(c.kind==='bullet')play('rifle_shot_1',.5*v,1.05);   // war army rifleman (units.json army_rifleman): the Teppo shot, a little lighter
        if(c.kind==='pistolShot')play('rifle_shot_1',.45*v,1.3);   // the Ferryman's revolver: higher and lighter than the rifle (2026-11-28)
        if(c.kind==='hamstringHit')play('ability_buff_1',.3*v,1.2);
        if(c.kind==='dynamiteBlast')play(pickCustom('dynamite_1'),.85*v);
        if(c.kind==='railBlast'){play(pickCustom('dynamite_1'),v,.8);play(pickCustom('dynamite_1'),.9*v,.55);}   // the rail charge (train robbery): the dynamite clip, lower, with a deep second layer
        if(c.kind==='dogsLoose')play(pickCustom('horse_whistle_1'),.45*v,1.2);   // he whistles them off
        if(c.kind==='dogsBite')variant('club_thud_1',.5*v,1.15);   // the dog handler's pack lands (sim/dogs.js); stand-in until a bark and bite clip is supplied
        if(c.kind==='firebombBurst')play(pickCustom('dynamite_1'),.3*v,1.5);
        // guarded place bosses (world variety P4, 2026-11-27, sim/boss_abilities.js): stand-ins from the clips we have
        // relics (P4, 2026-11-28): stand-ins until the conch, smoke and gourd sounds are made
        if (c.kind === 'relicSmoke') { variant('ability_cast_1', .55 * v, .7); variant('fire_ignite_1', .35 * v, .6); }
        if (c.kind === 'relicHeal') variant('ability_buff_1', .6 * v, .9);
        if (c.kind === 'relicClimb') { variant('katana_draw_1', .35 * v, .7); variant('club_thud_1', .4 * v, .8); }
        if (c.kind === 'relicConch') farPanned('ability_war_shout_1', c, me, .5, (me?.hear ?? HEAR) * 4);
        if (c.kind?.startsWith?.('boss')) switch (c.kind) {
          case 'bossChargeUp': variant('boar_charge_1', .8 * v, .7); break;   // the white boar: the stock boar's squeal, lower
          case 'bossChargeHit': play('knockdown_thud_1', .6 * v, .9); break;
          case 'bossKeg': variant('ability_cast_1', .45 * v, .8); break;   // the keg lit and thrown
          case 'bossKegBlast': variant('dynamite_1', v, .85); variant('dynamite_1', .8 * v, .55); break;
          case 'bossRear': farPanned('bear_roar_1', c, me, .85, (me?.hear ?? HEAR) * 3); break;
          case 'bossSlam': variant('dynamite_1', .75 * v, .45); play('knockdown_thud_1', .8 * v, .6); break;
          case 'bossHowl': farPanned('wolf_pack_howl_2', c, me, .75, HOWL_REACH); break;
          case 'bossNet': variant('ability_cast_1', .4 * v, 1.25); break;
          case 'bossShot': play('rifle_shot_1', .55 * v, 1.3); break;   // a pistol: higher and lighter than the rifle
          case 'bossFireArrow': variant('arrow_whoosh_1', .55 * v, .8); variant('ability_cast_1', .3 * v, .7); break;
          case 'bossStormMark': variant('ability_buff_1', .35 * v, .7); break;
          case 'bossStorm': for (let k = 0; k < 6; k++) setTimeout(() => variant(k % 2 ? 'arrow_whoosh_2' : 'arrow_hit_1', .35 * v, .9 + Math.random() * .2), k * 220); break;
          case 'bossFlicker': variant('ability_dash_1', .5 * v, 1.1); play(['crit_hit_1', 'crit_hit_2'], .55 * v); break;
          case 'bossRally': variant('ability_buff_1', .5 * v, .9); break;
          case 'bossDust': variant('ability_cast_1', .3 * v, .55); break;
        }   // fire-bomb thrower (war checkpoint 7-2): a smaller, sharper burst
        if (ABILITY_CUE[c.kind] && a?.type === 'hero') variant(ABILITY_CUE[c.kind][0], 0.55 * v, ABILITY_CUE[c.kind][1]);
        if(c.kind==='shakedownSuccess'||c.kind==='sweepSuccess')play(pickCustom('loot_coins_1'),.65*v);
        if (c.kind === 'dash' || c.kind === 'lantern') play(['katana_draw_1', 'katana_draw_2'], 0.6 * v, c.kind === 'lantern' ? 0.8 : 1);
        if (SWORDS.has(a?.model) && (c.kind==='dash'||c.kind==='assassinate'||(c.kind==='shadowstep'&&c.crit))) swordSlash(.4*v);
        if (c.kind === 'intimidate') { play(SOFT, 0.7 * v, 0.6); variant('ability_war_shout_1', 0.6 * v); }   // the shout (2026-11-28)
        if (c.kind === 'rifleshot') play('rifle_shot_1', v > 0 ? 0.8 * Math.max(v, 0.3) : 0, 1);   // gunfire carries: still heard at the edge of hearing range
        if (c.kind === 'taunt') play(SOFT, (c.style === 'shinobi_enforcer' ? 0.8 : 0.6) * v, c.style === 'shinobi_enforcer' ? 0.75 : 0.5);
        if (c.kind === 'loot' || c.kind === 'chestCashed' || c.kind === 'hidesSold') play(pickCustom('loot_coins_1'), 0.6 * v);   // a stolen chest cashed, hides sold (wildlife W5)
        if (c.kind === 'wildAlarm') (c.species === 'boar' ? variant('boar_grunt_1', 0.4 * v, 0.94 + Math.random() * 0.12) : variant('deer_alarm_1', 0.22 * v, 0.86 + Math.random() * 0.08));   // deer softer and lower (2026-11-25: was loud and shrill)   // wild animals (sim/wild_animals.js): a deer's bark or a boar's grunt as they bolt
        // wandering folk (sim/wandering_folk.js), stand-ins from the clips we have: the ronin draw and clash and the fall, a shove, the robbery's coins (bell and voices to come)
        if (c.kind === 'folkShout') play(['katana_draw_1', 'katana_draw_2'], 0.45 * v, 0.95);
        if (c.kind === 'folkClash') { play('katana_clash_1', 0.5 * v, 0.95 + Math.random() * 0.1); setTimeout(() => play(['katana_hit_metal_1', 'katana_hit_metal_2'], 0.4 * v), 420); }
        if (c.kind === 'folkFall') play(['death_thud_1', 'death_thud_2'], 0.5 * v);
        if (c.kind === 'folkBlow') {   // the duel's exchange: a parry rings, a cut slices, a dash or heavy cut hits hard
          if (c.parry) play(['katana_hit_metal_1', 'katana_hit_metal_2', 'katana_clash_1'], 0.32 * v, 0.92 + Math.random() * 0.16);
          else if (c.crit) { play(['sword_slash_1', 'sword_slash_2'], 0.45 * v, 0.95); play(['crit_hit_1', 'crit_hit_2'], 0.35 * v); }
          else play(['sword_slash_1', 'sword_slash_2', 'sword_chop_1'], 0.35 * v, 0.95 + Math.random() * 0.1);
        }
        if (c.kind === 'folkShove') variant('club_thud_1', 0.22 * v, 1.2);
        if (c.kind === 'folkPop') play(pickCustom('dynamite_1'), (c.big ? 0.3 : 0.18) * v, c.big ? 1.9 : 2.4);   // the hermit's brew: a small sharp pop (stand-in)
        if (c.kind === 'folkRobbed') play(pickCustom('loot_coins_1'), 0.35 * v, 0.9);
        if (c.kind === 'wildCharge') { if (c.species === 'horse') variant('horse_whinny_2', 0.5 * v, 1.05); else if (c.species === 'deer') variant('deer_alarm_2', 0.4 * v, 0.72); else variant('boar_charge_1', 0.6 * v); }   // a stallion screams, a stag bellows low, a boar charges (2026-12-02)
        if (c.kind === 'guardAmbush' && !c.species) variant('ability_war_shout_1', 0.45 * v, 1.1);   // the hoard's bandits come out of the trees (stand-in shout)   // a hit boar charges
        if (c.kind === 'wildHunt') { if (c.species === 'bear') farPanned('bear_roar_1', c, me, 0.75, (me?.hear ?? HEAR) * 3); else variant('wolf_attack_1', 0.55 * v); }   // W4: a bear roars as it comes for you (heard a little farther), wolves snarl as they close in
        if (c.kind === 'horseWhistle') play(pickCustom('horse_whistle_1'), 0.7 * v);
        if (c.kind === 'horseCaught') variant('horse_whinny_1', 0.6 * v);   // a caught wild horse settles (W6): one of two soft whinnies
        if (c.kind === 'rally') play('katana_clash_1', 0.5 * v);
        if (c.kind === 'sweep' || c.kind === 'thrust') {
          if (SPEARS.has(a?.model) && c.landed!==false) variant('spear_thrust_1',.45*v);
          else play('sword_slash_1',.4*v);
        }
        if (c.kind === 'counter') play('katana_clash_1', .6*v, .85);
        if (c.kind === 'formation') play('katana_draw_2', .45*v, .65);
        if (c.kind === 'execute') { play(['crit_hit_1', 'crit_hit_2'], 0.7 * v, 0.8); play(['death_thud_1', 'death_thud_2'], 0.6 * v); }
      }
    },
  };
}
