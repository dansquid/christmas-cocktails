// Catches typos in the data files before they go live.
import { existsSync, readFileSync } from 'node:fs';
import { load } from '../site/vendor/js-yaml.mjs';
import { validate } from '../site/logic.js';
import { GLASS_IDS } from '../site/art.js';

const site = new URL('../site/', import.meta.url);
const read = (path) => readFileSync(new URL(path, site), 'utf8');
const data = {};
const problems = [];
for (const name of ['ingredients', 'inventory', 'recipes', 'credits']) {
  try { data[name] = load(read(`data/${name}.yaml`)); } catch (e) { problems.push(`${name}.yaml: ${e.message}`); }
}
if (!problems.length) {
  problems.push(...validate(data, GLASS_IDS));
  const sw = read('sw.js');
  for (const { image } of data.credits) {
    if (!existsSync(new URL(`img/bottles/${image}.webp`, site))) problems.push(`missing photo: ${image}.webp`);
    if (!sw.includes(`'${image}'`)) problems.push(`sw.js doesn't save ${image} for offline use`);
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`OK: ${data.recipes.length} drinks, ${data.inventory.flatMap((c) => c.items).length} stock items`);
