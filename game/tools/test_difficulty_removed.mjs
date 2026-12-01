// Difficulty was removed 2026-12-01: one rival profile (data/bots.json rules / shinobiRules, the old medium).
// An old save made on easy or hard loads with that profile; a medium save keeps its stored rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { matchOptions } from '../src/sim/match_options.js';
import { makeBots, makeSave, loadSave, encode, decode } from '../src/sim/save.js';

const data = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const options = () => ({ district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'),
  police: data('data/police.json'), settings: data('data/settings.json') });
const bots = data('data/bots.json');
// what an old save carried: that level's own knob values (a few are enough here)
const old = { levels: { easy: { thinkSeconds: 5, hideoutGuards: 1 }, medium: { thinkSeconds: 2, hideoutGuards: 2 }, hard: { thinkSeconds: 1, hideoutGuards: 2 } },
  shinobiLevels: { easy: { thinkSeconds: 4 }, medium: { thinkSeconds: 2 }, hard: { thinkSeconds: 1 } } };

assert.deepEqual(matchOptions({ clan: 'kuroda', difficulty: 'hard' }), { clan: 'kuroda', mode: 'classic' }, 'a difficulty passed in is ignored');

const game = createGame(options()), m = setupMatch(game, { clan: 'yakuza', bots, test: {} });
assert.equal('difficulty' in game.state.match, false, 'a new match stores no difficulty');
const fresh = JSON.stringify(makeSave(game, { bots: makeBots(game, m.rivals) }));
// an old save: its match names the level and its bots carry that level's rules
function oldSave(level) {
  const save = JSON.parse(fresh), state = decode(save.state), priv = decode(save.private);
  state.match.difficulty = level;
  for (const b of priv.bots) if (b.config?.rules) b.config.rules = { ...(b.config.kind === 'ninja' ? old.shinobiLevels : old.levels)[level], marker: level };
  save.state = encode(state); save.private = encode(priv);
  return save;
}
const guards = g => Object.values(g.state.clans).filter(c => c.bot && c.kind !== 'ninja').map(c => c.hideoutGuards);
for (const level of ['easy', 'hard']) {
  const g = createGame(options()), loaded = loadSave(g, oldSave(level), { bots }).filter(b => b.config?.rules);
  assert.equal(loaded.length, 2);
  for (const b of loaded) assert.deepEqual(b.config.rules, b.config.kind === 'ninja' ? bots.shinobiRules : bots.rules, `${level} save gets the one profile`);
  assert.equal('difficulty' in g.state.match, false, `${level} save: difficulty dropped from the match`);
  assert.ok(guards(g).every(n => n === bots.rules.hideoutGuards), `${level} save: hideout guards follow the one profile`);
}
{
  const g = createGame(options()), loaded = loadSave(g, oldSave('medium'), { bots }).filter(b => b.config?.rules);
  assert.ok(loaded.every(b => b.config.rules.marker === 'medium'), 'a medium save keeps its stored rules');
  assert.equal('difficulty' in g.state.match, false);
}
console.log('Difficulty removed: one profile, old easy/hard saves load as medium, medium saves unchanged: ok');
