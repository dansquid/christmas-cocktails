// Pure functions: what's in stock, what can be made, what to buy.
export const LEVELS = {
  unopened: { text: 'Unopened', fill: 1 },
  full: { text: 'Full', fill: 0.95 },
  most: { text: 'Plenty left', fill: 0.72 },
  half: { text: 'About half', fill: 0.5 },
  low: { text: 'Running low', fill: 0.24 },
  nearly_empty: { text: 'Nearly empty', fill: 0.08 },
  unknown: { text: 'In stock', fill: 0.8 },
  out: { text: 'None', fill: 0 },
};
const LOW = new Set(['low', 'nearly_empty']);
const UNITS = { dash: 'dashes', shot: 'shots', 'bar spoon': 'bar spoons', teaspoon: 'teaspoons', tablespoon: 'tablespoons',
  drop: 'drops', leaf: 'leaves', wedge: 'wedges', slice: 'slices', piece: 'pieces', cube: 'cubes', sprig: 'sprigs' };

export const uses = (entry) => [entry?.use ?? []].flat();

export const slug = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// A stock item's key in the shared database: its own ID if added in the app, otherwise its
// name, lower-case and hyphenated.
export const itemId = (item) => item.id ?? slug(item.name);

// Things added in the app (to the bar or the list) get an ID that can't clash with the stock file.
export const ownId = (name, random) => `own-${slug(name).slice(0, 40) || 'item'}-${random}`;

// Sections that are alcoholic unless you say otherwise, when adding something by hand.
export const OTHER_SECTION = 'Other things';
export const CUPBOARD_SECTION = 'Kitchen cupboard';
const ALCOHOLIC_SECTIONS = /spirit|liqueur|aperitiv|amari|vermouth|bitters|sangria|wine|beer/i;
export const alcoholicSection = (section) => ALCOHOLIC_SECTIONS.test(section) && !/alcohol-free/i.test(section);
// Bought more of it: fruit, jars and cupboard things are just full, not unopened.
export const freshSection = (section) => /fresh|fruit|garnish|cupboard/i.test(section ?? '');

// Sections things were saved under before the bar was rearranged (19 December 2026).
const OLD_SECTIONS = {
  'Fresh, fizz and basics': 'Fresh fruit and veg', 'Liqueurs and amari': 'Liqueurs', Sangria: 'Wine, fizz and sangria',
  'Alcohol-free': 'Alcohol-free spirits and wine', Mixers: 'Mixers and soft drinks',
};
export const currentSection = (section) => OLD_SECTIONS[section] ?? section;

// The bar as shown: the stock file with changes made in the app on top (edits: a bottle's ID ->
// its new details, or { removed: true }), then things added in the app (items). Each goes at the
// end of its section. Anything in a section we don't know goes in Other things, just above the cupboard.
export function arrangeBar(inventory, edits = {}, items = {}) {
  const placed = new Map(inventory.map((c) => [c.category, []]));
  const put = (section, item) => {
    const s = placed.has(currentSection(section)) ? currentSection(section) : OTHER_SECTION;
    if (!placed.has(s)) placed.set(s, []);
    placed.get(s).push(item);
  };
  for (const c of inventory) {
    for (const i of c.items) {
      const id = itemId(i);
      const e = edits?.[id];
      if (e?.removed) continue;
      if (!e?.name) { put(c.category, i); continue; }
      const { section, ...changes } = e;
      const { use, note, abv, size_ml, ...kept } = i;
      put(section ?? c.category, { ...kept, ...changes, id, edited: true });
    }
  }
  for (const [id, i] of Object.entries(items ?? {})) {
    if (!i?.name) continue;
    put(i.section, { ...i, id, own: true, level: i.level ?? 'unknown', colour: i.colour ?? (i.alcohol ? '#c98a3c' : '#9cc7d6') });
  }
  const order = [...placed.keys()].filter((k) => k !== OTHER_SECTION && k !== CUPBOARD_SECTION);
  if (placed.has(OTHER_SECTION)) order.push(OTHER_SECTION);
  if (placed.has(CUPBOARD_SECTION)) order.push(CUPBOARD_SECTION);
  return order.map((category) => ({ category, items: placed.get(category) })).filter((c) => c.items.length);
}
// Bottles from the stock file taken out of the bar in the app, so they can be put back.
export const removedBottles = (inventory, edits = {}) =>
  inventory.flatMap((c) => c.items).filter((i) => edits?.[itemId(i)]?.removed).map((i) => ({ id: itemId(i), name: i.name }));

// Is something on the shopping list alcoholic? What it was saved as, else its ingredient, else
// the bottle it is, else no.
export function listAlcoholic(key, value, ingredients, inventory) {
  if (typeof value === 'object' && value && typeof value.alcohol === 'boolean') return value.alcohol;
  const use = (typeof value === 'object' && value?.use) || key;
  if (ingredients[use]) return !!ingredients[use].alcohol;
  for (const c of inventory) {
    const b = c.items.find((i) => `bottle-${itemId(i)}` === key);
    if (b) return b.use && ingredients[b.use] ? !!ingredients[b.use].alcohol : (b.alcohol ?? alcoholicSection(c.category));
  }
  return false;
}

// A shopping-list entry is a name, or { name, note, alcohol, use, photo } when added by hand.
export const extraName = (value) => (typeof value === 'string' ? value : value?.name ?? '');
export const extraNote = (value) => (typeof value === 'string' ? '' : value?.note ?? '');

// What the add form typed, tidied up for saving; problems is empty when it can be saved.
export function cleanItem(form, ingredients) {
  const problems = [];
  const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
  const number = (v, label, min, max) => {
    if (String(v ?? '').trim() === '') return undefined;
    const n = Number(String(v).replace(',', '.'));
    if (!(n >= min && n <= max)) { problems.push(`${label} should be a number from ${min} to ${max}.`); return undefined; }
    return Math.round(n * 10) / 10;
  };
  const name = text(form.name, 80);
  if (!name) problems.push('Give it a name.');
  const typed = text(form.use, 80).toLowerCase();
  const use = typed ? Object.keys(ingredients).find((id) => id === typed || ingredients[id].name.toLowerCase() === typed) : undefined;
  if (typed && !use) problems.push(`"${text(form.use, 80)}" isn't one of our ingredients. Pick one from the list, or leave it empty.`);
  const item = { name, alcohol: !!form.alcohol };
  if (use) item.use = use;
  const note = text(form.note, 200);
  if (note) item.note = note;
  if (form.section !== undefined) item.section = text(form.section, 40) || OTHER_SECTION;
  if (item.alcohol) {
    const abv = number(form.abv, 'ABV', 0, 100);
    if (abv !== undefined) item.abv = abv;
  }
  const size = number(form.size_ml, 'Size', 1, 10000);
  if (size !== undefined) item.size_ml = size;
  return { item, problems };
}

// The stock file, with any levels changed in the app on top.
export const withLevels = (inventory, levels) => inventory.map((c) => ({
  ...c, items: c.items.map((i) => (levels[itemId(i)] in LEVELS ? { ...i, level: levels[itemId(i)] } : i)),
}));

// Always in the house, so never on the shopping list.
const ON_TAP = { water: 'From the tap', 'hot-water': 'From the kettle' };
export function stockByIngredient(inventory) {
  const stock = new Map(Object.entries(ON_TAP).map(([use, name]) => [use, [{ name, use, level: 'full' }]]));
  for (const item of inventory.flatMap((c) => c.items)) {
    if (!item.use || item.level === 'out') continue;
    stock.set(item.use, [...(stock.get(item.use) ?? []), item]);
  }
  return stock;
}

const bottlesFor = (entry, stock) => uses(entry).flatMap((id) => stock.get(id) ?? []);

export function assess(recipe, stock) {
  const ingredients = recipe.ingredients.map((entry) => {
    const bottles = bottlesFor(entry, stock);
    return {
      ...entry,
      bottles,
      have: bottles.length > 0,
      low: bottles.length > 0 && bottles.every((b) => LOW.has(b.level)),
    };
  });
  const missing = ingredients.filter((i) => !i.have);
  const haveGarnish = !recipe.garnish || bottlesFor(recipe.garnish, stock).length > 0;
  return { ingredients, missing, haveGarnish, canMake: missing.length === 0 };
}

// Ingredients the recipes need that we don't have, with the drinks each one is for.
// Running low counts too: we want enough for three or four of each drink.
export function shoppingList(recipes, stock, ingredients) {
  const list = new Map();
  const add = (entry, recipe, essential) => {
    if (!entry) return;
    const bottles = bottlesFor(entry, stock);
    if (bottles.length && !bottles.every((b) => LOW.has(b.level))) return;
    const id = uses(entry)[0];
    const row = list.get(id) ?? { id, ...ingredients[id], drinks: [], essential: false,
      low: bottles.map((b) => b.name) };
    if (!row.drinks.includes(recipe.name)) row.drinks.push(recipe.name);
    row.essential ||= essential;
    list.set(id, row);
  };
  for (const r of recipes) {
    r.ingredients.forEach((i) => add(i, r, true));
    add(r.garnish, r, false);
  }
  return [...list.values()].sort(
    (a, b) => b.essential - a.essential || b.drinks.length - a.drinks.length || a.name.localeCompare(b.name),
  );
}

// Every ingredient we don't have, with the drinks getting it would let us make (those missing
// nothing else) and the drinks that need it and something else too. Buying any one of a choice of
// ingredients will do, so each choice counts. Garnishes don't count: drinks are fine without.
export function whatToBuyNext(recipes, stock) {
  const rows = new Map();
  const row = (id) => rows.get(id) ?? rows.set(id, { id, enables: [], partly: [] }).get(id);
  for (const r of recipes) {
    const { missing } = assess(r, stock);
    for (const entry of missing) {
      for (const id of uses(entry)) {
        const list = row(id)[missing.length === 1 ? 'enables' : 'partly'];
        if (!list.includes(r)) list.push(r);
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.enables.length - a.enables.length
    || b.partly.length - a.partly.length || a.id.localeCompare(b.id));
}

// Likes: one per person who liked the drink. Stored under `stars` in the database, from before they were likes.
export const likeCount = (recipe, stars) => Object.keys(stars?.[recipe.id] ?? {}).length;

// How many essential ingredients a drink is missing: 0, 1 or more.
export const availability = (missing) => (missing === 0 ? 'can' : missing === 1 ? 'one' : 'more');

// Ingredient IDs a drink uses, garnish included, for the ingredient filters.
export const ingredientIds = (recipe) => new Set([...recipe.ingredients, recipe.garnish].flatMap(uses));

// Collections a drink can belong to. The first two are the core: the IBA list and what we picked for our bar.
export const COLLECTIONS = {
  iba: { name: 'IBA official', core: true },
  ours: { name: 'Picked for our bar', core: true },
  'golden-age': { name: 'Golden Age classics', about: '1860 to 1919, mostly American bars' },
  prohibition: { name: 'Prohibition and Savoy era', about: '1920s to 1950s: Paris, London and Havana' },
  tiki: { name: 'Tiki and tropical', about: '1934 to the 1970s' },
  modern: { name: 'Modern classics', about: 'the 1990s to 2010s revival in New York and London' },
  christmas: { name: 'Christmas and winter warmers', about: 'mostly British and European' },
  aperitivo: { name: 'Spritzes and aperitivo', about: 'European long drinks, easy and low in alcohol' },
  party: { name: '80s and 90s party drinks', about: 'the bar menus we grew up with' },
  mocktails: { name: 'Mocktails', about: 'alcohol-free' },
};
// 'core', 'all', or one collection's ID.
export const inCollection = (recipe, which) =>
  which === 'all' || (which === 'core' ? !!COLLECTIONS[recipe.collection]?.core : recipe.collection === which);

// filters: { collection: 'core' | 'all' | a collection, likes: minimum likes, avail: Set of 'can' | 'one' | 'more', text, ingredients: [ids] }
export function filterRecipes(recipes, stock, stars, filters) {
  const text = filters.text?.trim().toLowerCase() ?? '';
  return recipes.filter((r) => {
    if (!inCollection(r, filters.collection ?? 'all')) return false;
    if (likeCount(r, stars) < (filters.likes ?? 0)) return false;
    if (filters.avail?.size && !filters.avail.has(availability(assess(r, stock).missing.length))) return false;
    if (text && !r.name.toLowerCase().includes(text)) return false;
    const has = ingredientIds(r);
    return (filters.ingredients ?? []).every((id) => has.has(id));
  });
}

// Spoons, dashes and the like read better as fractions: ¼ teaspoon, 1½ tablespoons.
const QUARTERS = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
function quarters(n) {
  let whole = Math.floor(n);
  let part = Math.round((n - whole) * 4) / 4;
  if (part === 1) { whole += 1; part = 0; }
  if (!whole && !part) return '¼';
  return `${whole || ''}${QUARTERS[part] ?? ''}`;
}
export function measure(amount, unit, servings = 1) {
  const n = amount * servings;
  if (unit === 'ml') return `${Math.round(n * 10) / 10}ml`;
  return `${quarters(n)} ${n <= 1 ? unit : (UNITS[unit] ?? unit)}`;
}

// Returns a list of problems in the data files; empty means all good.
export function validate({ ingredients, inventory, recipes }, glasses) {
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  const known = (entry, where) =>
    uses(entry).forEach((id) => check(id in ingredients, `${where}: unknown ingredient "${id}"`));
  for (const [id, i] of Object.entries(ingredients)) {
    check(i?.name, `ingredients: "${id}" has no name`);
    check(['buy', 'cupboard'].includes(i?.shop), `ingredients: "${id}" needs shop: buy or cupboard`);
  }
  for (const c of inventory) {
    check(c.category && Array.isArray(c.items), `inventory: a category is missing its name or items`);
    for (const item of c.items ?? []) {
      const where = `inventory: ${item.name ?? 'an item with no name'}`;
      check(item.name, where);
      check(item.level in LEVELS, `${where}: unknown level "${item.level}"`);
      check(!item.image || /^[a-z0-9-]+$/.test(item.image), `${where}: image should be a file name like "goat-vodka"`);
      known(item, where);
    }
  }
  const ids = new Set();
  for (const r of recipes) {
    const where = `recipes: ${r.name ?? r.id}`;
    check(r.id && r.name && r.tagline, `${where}: needs id, name and tagline`);
    check(r.collection in COLLECTIONS, `${where}: unknown collection "${r.collection}"`);
    check(!ids.has(r.id), `${where}: duplicate id`);
    ids.add(r.id);
    check(glasses.includes(r.glass), `${where}: unknown glass "${r.glass}"`);
    check(r.steps?.length, `${where}: no steps`);
    check(r.ingredients?.length, `${where}: no ingredients`);
    for (const i of r.ingredients ?? []) {
      const extra = Object.keys(i).filter((k) => !['use', 'label', 'amount', 'unit'].includes(k));
      check(!extra.length, `${where}: unexpected "${extra.join(', ')}" in an ingredient (put quotes round text with a comma)`);
      check(uses(i).length, `${where}: an ingredient has no use`);
      check(typeof i.amount === 'number' && i.unit, `${where}: ${uses(i)[0]} needs a numeric amount and a unit`);
      known(i, where);
    }
    const gExtra = Object.keys(r.garnish ?? {}).filter((k) => !['use', 'text'].includes(k));
    check(!gExtra.length, `${where}: unexpected "${gExtra.join(', ')}" in the garnish (put quotes round text with a comma)`);
    known(r.garnish, where);
  }
  return problems;
}
