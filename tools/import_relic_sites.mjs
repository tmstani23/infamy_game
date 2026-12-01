// Import the cut relic site centrepieces (2026-11-30) into the runtime art catalog: one painted piece for each of the
// 7 relic places (game/data/world_paint.json dress centre). Cut from assets/environment/relicsheet1.jpg and relicsheet2.jpg
// by tools/finds/cut_relics.py (magenta keyed out) into game/art/props; this writes their entries into game/data/art.json
// and game/art/cutouts.json from assets/environment/relic_sites_manifest.json.
//   node tools/import_relic_sites.mjs   (from the folder root)
import fs from 'node:fs';
const manifest = JSON.parse(fs.readFileSync('assets/environment/relic_sites_manifest.json', 'utf8'));
const catalogFile = 'game/data/art.json', cutsFile = 'game/art/cutouts.json';
const catalogText = fs.readFileSync(catalogFile, 'utf8'), cutsText = fs.readFileSync(cutsFile, 'utf8');
const catalog = JSON.parse(catalogText);
function closeObject(text, start) {
  let depth = 0, quoted = false, escape = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  throw new Error('Invalid JSON object');
}

function upsert(text, values, nested) {
  for (const [key, value] of Object.entries(values)) {
    const rootStart = nested ? text.indexOf('{', text.indexOf('"items"')) : text.indexOf('{');
    const rootEnd = closeObject(text, rootStart);
    const found = text.indexOf(JSON.stringify(key) + ':', rootStart);
    if (found >= 0 && found < rootEnd) {
      const start = text.indexOf('{', found), end = closeObject(text, start);
      text = text.slice(0, start) + JSON.stringify(value) + text.slice(end + 1);
    } else {
      text = text.slice(0, rootEnd).trimEnd() + ',\n' + (nested ? '    ' : ' ') +
        JSON.stringify(key) + ': ' + JSON.stringify(value) + '\n' + (nested ? '  ' : '') + text.slice(rootEnd);
    }
  }
  return text;
}

const items = {}, cuts = {};
for (const [name, m] of Object.entries(manifest)) {
  if (!fs.existsSync(`game/art/props/${name}.png`)) throw new Error(`Missing cutout: game/art/props/${name}.png`);
  if (catalog.items[name] && catalog.items[name].kind !== 'props') throw new Error(`Catalog name collision: ${name}`);
  items[name] = { kind: 'props', scale: m.scale, foot: m.foot, solid: 0, artAnchor: m.anchor, _note: 'Relic site centrepiece (world variety, 2026-11-30); foot = its solid part, the walk blockers are world_paint.json dress solid.' };
  cuts[`props/${name}`] = { w: m.w, h: m.h, left: 0, right: m.w - 1, bottomX: m.anchor[0], bottomY: m.anchor[1], glows: [] };
}
fs.writeFileSync(catalogFile, upsert(catalogText, items, true));
fs.writeFileSync(cutsFile, upsert(cutsText, cuts, false));
console.log(`Imported ${Object.keys(items).length} relic site pieces into the runtime art catalog.`);
