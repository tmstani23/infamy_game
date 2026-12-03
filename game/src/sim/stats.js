import { gearMultiplier, gearSources, gearFlat } from './inventory.js';
// One stat evaluator for gameplay and read-only presentation, including equipment.
export const DEFAULT_MOVEMENT = {
  hero: { radius: .35, walk: 1.7, run: 6 },
  civilian: { radius: .3, walk: 1.1, run: 2.6 },
};
export const KURODA_FIELD_RECOVERY = 2;

export function baseStats(units, entity, roamers = {}) {
  if (typeof entity !== 'object' || !entity) return { ...units?.types[entity], ...DEFAULT_MOVEMENT[entity] };
  return { ...units?.types[entity.type], ...DEFAULT_MOVEMENT[entity.type], ...units?.models?.[entity.model],
    ...(entity.wild && !entity.camp ? roamers[entity.type]?.roamerStats : {}) };
}

export function createStats({ state, units, roamers, territory, atHome, formationMultiplier = () => 1, stealthRules = () => ({}) }) {
  const base = e => baseStats(units, e, roamers);
  const buff = (e, id) => { const b = e?.buffs?.[id]; return b && (b.until == null || b.until > state.tick) ? b : null; };
  const clamp = n => Math.max(0, Math.min(1, n));
  const frontierDamage = e => e?.place === 'world' && e.type === 'hero' ? base(e).frontierDamage || 1 : 1;   // Frontier effect (2026-11-24): heroes hit harder on the island
  function damageMultiplier(e) { return (buff(e, 'bossRage')?.damage || 1) * (buff(e, 'lantern')?.damage || 1) * (buff(e, 'intimidated')?.damage || 1) * (buff(e, 'ambush')?.damage || 1) * (e.warDamage || 1) * (e.warUp?.damage || 1) * frontierDamage(e); }   // warDamage: war clan bonus (frontier.json war.clanBonus); warUp: armory upgrades (8e-9)
  function damage(e) { return (base(e).damage || 0) * gearMultiplier(e, 'damage') * damageMultiplier(e); }
  function attackInterval(e) { return (base(e).attackSpeed || 1) * gearMultiplier(e, 'attackInterval') / (buff(e, 'rally')?.boost || 1); }
  function criticalChance(e) {
    const bonus = Object.values(e.buffs || {}).reduce((n, b) => n + (b.until > state.tick ? b.critChance || 0 : 0), 0);
    return clamp((base(e).critChance || 0) + bonus);
  }
  const dodgeChance = e => clamp((base(e).dodgeChance || 0)+gearFlat(e,'dodgeChanceFlat'));
  const missChance = e => clamp(buff(e, 'dusted')?.miss || 0);   // a boss's dust cloud (sim/boss_abilities.js): this share of normal hits miss
  const evade = (a, t) => 1 - (1 - dodgeChance(t)) * (1 - missChance(a));
  const damageTaken = e => gearMultiplier(e, 'damageTaken') * Math.min(formationMultiplier(e), buff(e, 'sweep')?.taken || 1) * (buff(e, 'bulwark')?.taken || 1) * (e.warUp?.taken || 1);
  const lifesteal = e => buff(e, 'lantern')?.lifesteal || 0;
  function movement(e, gait) {
    // riding (the omnibus, a horse; 2026-11-06): run speed times the ride's factor, whatever the gait
    if (e.ride) return (base(e).run || 0) * (e.ride.speed || 1) * Math.min(buff(e, 'snared')?.speed ?? 1, buff(e, 'charmSnare')?.speed ?? 1);
    const b = base(e), turf = e.type !== 'hero' && state.clans[e.owner] && territory.inOwn(e) ? territory.rules.crewSpeed : 1;
    const pursuit = e.type === 'hero' && gait === 'run' ? buff(e, 'pursuit')?.runSpeed || 1 : 1;
    return (b[gait] || 0) * gearMultiplier(e, gait) * turf * pursuit * (e.wm?.pace ?? 1) * (buff(e, 'bossRage')?.speed ?? 1) * Math.min(buff(e, 'snared')?.speed ?? 1,buff(e, 'charmSnare')?.speed ?? 1);   // wm.pace: a tired or hurt deer or boar (sim/wild_animals.js)
  }
  function regeneration(e) {
    const rules = units?.rules || {}, rate = rules.regenPerSecond || 0, wait = (rules.regenAfterSeconds || 0) * 20;
    const turf = territory.inOwn(e) ? territory.rules.healFactor : 1;
    const fieldRest = e.place === 'street' && !e.swing && !e.execute && state.tick - (e.foughtAt ?? -Infinity) >= wait;
    const clan = state.clans[e.owner]?.faction === 'kuroda' && fieldRest ? KURODA_FIELD_RECOVERY : 1;
    const home = atHome(e) ? rules.hideout?.restPerSecond || 0 : 0;
    const maxHp = e.maxHp ?? base(e).hp ?? 0, eligible = !e.dead && !e.downed && (!!e.garrison || state.tick - (e.hitAt ?? -Infinity) >= wait);
    const shelter = Math.max(e.garrison?.heal || 1, e.infirmary || 1);   // stockade garrison, near an infirmary (2026-11-06)
    const camp = e.sitting || e.campRest ? rules.campfire?.healPerSecond || 0 : 0;   // seated at your own campfire, or your horse resting by it (sim/campfire.js, world variety P1)
    return { base: maxHp * rate, rate: maxHp * (rate * turf * clan * shelter + home + camp), current: eligible ? maxHp * (rate * turf * clan * shelter + home + camp) : 0, shelter,
      eligible, waitSeconds: Math.max(0, (wait - (state.tick - (e.hitAt ?? -Infinity))) / 20), turf, clan, home, camp };
  }
  function effective(e) {
    return { ...base(e), damage: damage(e), attackSpeed: attackInterval(e), critChance: criticalChance(e), dodgeChance: dodgeChance(e),
      walk: movement(e, 'walk'), run: movement(e, 'run'), lifesteal: lifesteal(e), damageTaken: damageTaken(e), regeneration: regeneration(e).current };
  }
  function passives(e) {
    const clan = state.clans[e.owner], result = [], regen = regeneration(e);
    if (clan?.faction === 'kuroda') result.push({ id: 'battle_hardened', name: 'Battle Hardened', icon: 'shield',
      description: `Street recovery is ${KURODA_FIELD_RECOVERY}× the normal rate while resting out of combat. Territory recovery bonuses still apply. HQ rest is separate.`,
      active: regen.clan > 1 && regen.eligible && e.hp < e.maxHp, status: regen.clan > 1 && regen.eligible ? e.hp < e.maxHp ? 'Recovering' : 'Ready' : 'Rest to activate',
      card: { big: `${KURODA_FIELD_RECOVERY}x street recovery`, lines: [regen.clan > 1 && regen.eligible ? e.hp < e.maxHp ? 'Recovering now.' : 'Ready.' : 'Rest out of combat to start.'] } });
    if (regen.camp) {   // resting at your own campfire (2026-12-01): shown only while seated, with the real rate
      const per = Math.round(regen.camp * 1000) / 10, full = Math.ceil(1 / (regen.camp + (units?.rules?.regenPerSecond || 0)));
      result.push({ id: 'campfire', name: 'Resting by the fire', icon: 'campfire', active: regen.eligible && e.hp < e.maxHp,
        description: `Seated at your own camp: +${per}% of max health a second on top of normal recovery, about ${full} s from empty to full. Your crew seated with you and your horses near the fire heal the same. Any hit breaks camp.`,
        status: e.hp < e.maxHp ? `Healing +${per}% health a second` : 'Full health',
        card: { big: `+${per}% health/s`, lines: [`Full in about ${full} s.`, 'Ends if you stand or are hit.'] } });
    }
    if (clan?.kind === 'ninja') {
      const rules = stealthRules();
      result.push({ id: 'shadowcraft', name: 'Shadowcraft', icon: 'eye', active: !!e.hidden,
        description: `Concealment depends on movement and light. Observers require line of sight and a ${rules.viewAngle || 90}° forward cone. Running increases detection range. Smoke and Vanish have their own concealment rules.`,
        status: e.hidden ? 'Concealed' : 'Revealed',
        card: { big: e.hidden ? 'Concealed' : 'Revealed', lines: ['Running and light make you easier to see.'] } });
    }
    return result;
  }
  function snapshot(e) {
    if (!e) return null;
    const b = base(e), v = effective(e), regen = regeneration(e), clan = state.clans[e.owner], rows = [];
    const add = (key, label, group, initial, value, unit, sources = [], note = '', lowerBetter = false) => {
      rows.push({ key, label, group, base: initial, value, modifier: value - initial, unit, sources, note, lowerBetter });
    };
    const damageSources = gearSources(e, 'damage');
    if (buff(e, 'lantern')?.damage) damageSources.push(`Red Lantern ×${buff(e, 'lantern').damage}`);
    if (buff(e, 'intimidated')?.damage) damageSources.push(`Intimidate ×${buff(e, 'intimidated').damage}`);
    if (frontierDamage(e) !== 1) damageSources.push(`Frontier ×${frontierDamage(e)}`);
    const hpSources = [...gearSources(e,'maxHpFlat'), ...(e.frontierHpK ? [`Frontier ×${e.frontierHpK}`] : [])];   // frontierHpK: sim/game.js frontierHp
    add('health', 'Maximum health', 'Vitality', b.hp || 0, e.maxHp ?? b.hp ?? 0, 'hp', hpSources.length ? hpSources : e.maxHp !== b.hp ? ['Unit health override'] : []);
    add('regen', 'Passive recovery', 'Vitality', regen.base, regen.current, 'hp/s', [
      ...(regen.turf !== 1 ? [`Home territory ×${regen.turf}`] : []), ...(regen.clan !== 1 ? [`Battle Hardened ×${regen.clan}`] : []),
      ...(regen.home ? ['HQ rest'] : []), ...(regen.camp ? [`By the campfire +${Math.round(regen.camp * 1000) / 10}% of max health a second`] : []), ...(!regen.eligible ? ['Recovery currently paused'] : [])],
      regen.waitSeconds > 0 ? `Resumes in ${Math.ceil(regen.waitSeconds)}s without another hit.` : 'Rate when injured. Full health caps further healing.');
    add('normalHit', 'Normal hit', 'Offence', Math.round(b.damage || 0), Math.round(v.damage), 'damage', damageSources,
      `Weapon power ${b.damage || 0}; modified power ${v.damage}. Rounded once on hit, before target protection. Critical hits round separately.`);
    add('attackInterval', 'Attack interval', 'Offence', b.attackSpeed || 1, v.attackSpeed, 's', [...gearSources(e, 'attackInterval'), ...(buff(e, 'rally') ? [`Rally ×${buff(e, 'rally').boost || 1} attack speed`] : [])], 'Cooldown between normal attacks; movement, range and windup still matter.', true);
    add('range', 'Attack reach', 'Offence', b.attackRange || 1, b.attackRange || 1, 'steps', [], 'Measured to target body; target radius is added by the combat rules.');
    add('critChance', 'Critical chance', 'Offence', clamp(b.critChance || 0), v.critChance, '%', v.critChance !== clamp(b.critChance || 0) ? ['Active critical-chance bonuses'] : []);
    add('critMultiplier', 'Critical damage', 'Offence', b.critMultiplier || 2, b.critMultiplier || 2, '×');
    add('dodge', 'Dodge chance', 'Defence', clamp(b.dodgeChance || 0), v.dodgeChance, '%', gearSources(e,'dodgeChanceFlat'), 'Normal-attack dodge. Abilities retain their own hit rules.');
    add('damageTaken', 'Damage received', 'Defence', 1, v.damageTaken, '%', [...gearSources(e, 'damageTaken'), formationMultiplier(e) < 1 && 'Iron Formation', buff(e, 'sweep') && 'Sweep formation', buff(e, 'bulwark') && 'Bulwark'].filter(Boolean), 'Incoming damage multiplier. Assassinate retains its explicit health rule.', true);
    add('lifesteal', 'Lifesteal', 'Defence', 0, v.lifesteal, '%', v.lifesteal ? ['Red Lantern'] : [], 'Healing from actual damage dealt, capped at maximum health.');
    for (const [key, label] of [['walk', 'Walk speed'], ['run', 'Run speed']]) {
      const sources = gearSources(e, key);
      if (buff(e, 'snared')) sources.push(`Slowed ×${buff(e, 'snared').speed}`);
      if (buff(e, 'charmSnare')) sources.push(`Charm snare ×${buff(e, 'charmSnare').speed}`);
      if (key === 'run' && e.type === 'hero' && buff(e, 'pursuit')) sources.push(`Reprisal escape ×${buff(e, 'pursuit').runSpeed}`);
      if (e.type !== 'hero' && territory.inOwn(e)) sources.push(`Home streets ×${territory.rules.crewSpeed}`);
      add(key, label, 'Movement', b[key] || 0, v[key], 'steps/s', sources);
    }
    return { id: e.id, type: e.type, model: e.model, name: b.name || `${clan?.name || 'Clan'} leader`, clan: clan?.name || e.owner,
      faction: clan?.faction, kind: clan?.kind, hp: e.hp, maxHp: e.maxHp, tick: state.tick, rows, passives: passives(e),
      abilities: Object.entries(b.abilities || {}).map(([key, a]) => ({ key, ...a, cooldown:a.cooldown*gearMultiplier(e,'cooldown'), remaining: Math.max(0, ((e.cooldowns?.[key] || 0) - state.tick) / 20) })) };
  }
  // the combat log's damage breakdown (2026-11-30, src/combat_log.js): the same factors as damage() and damageTaken(), named
  const f2 = n => Math.round(n * 100) / 100;
  const damageParts = e => ({ base: base(e).damage || 0, mods: [['Gear', f2(gearMultiplier(e, 'damage'))], ['Frontier hero', frontierDamage(e)], ['War bonus', e.warDamage || 1], ['Armory', e.warUp?.damage || 1],
    ['Buffs', f2((buff(e, 'bossRage')?.damage || 1) * (buff(e, 'lantern')?.damage || 1) * (buff(e, 'intimidated')?.damage || 1) * (buff(e, 'ambush')?.damage || 1))]] });
  const takenParts = e => [['Armor', f2(gearMultiplier(e, 'damageTaken'))], ['Formation', f2(Math.min(formationMultiplier(e), buff(e, 'sweep')?.taken || 1))], ['Bulwark', buff(e, 'bulwark')?.taken || 1], ['Armory', e.warUp?.taken || 1]];
  return { damageParts, takenParts, base, effective, damage, damageMultiplier, attackInterval, criticalChance, dodgeChance, missChance, evade, damageTaken, lifesteal, movement, regeneration, passives, snapshot };
}
