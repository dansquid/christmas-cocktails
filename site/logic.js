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

// A stock item's key in the shared database: its name, lower-case and hyphenated.
export const itemId = (item) => item.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The stock file, with any levels changed in the app on top.
export const withLevels = (inventory, levels) => inventory.map((c) => ({
  ...c, items: c.items.map((i) => (levels[itemId(i)] in LEVELS ? { ...i, level: levels[itemId(i)] } : i)),
}));

export function stockByIngredient(inventory) {
  const stock = new Map();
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

// Stars: one from the recipes file for a house favourite, plus one per person who starred it. Five at most.
export const starCount = (recipe, stars) => Math.min(5, (recipe.favourite ? 1 : 0) + Object.keys(stars?.[recipe.id] ?? {}).length);

// How many essential ingredients a drink is missing: 0, 1 or more.
export const availability = (missing) => (missing === 0 ? 'can' : missing === 1 ? 'one' : 'more');

// Ingredient IDs a drink uses, garnish included, for the ingredient filters.
export const ingredientIds = (recipe) => new Set([...recipe.ingredients, recipe.garnish].flatMap(uses));

// filters: { stars: minimum stars, avail: Set of 'can' | 'one' | 'more', text, ingredients: [ids] }
export function filterRecipes(recipes, stock, stars, filters) {
  const text = filters.text?.trim().toLowerCase() ?? '';
  return recipes.filter((r) => {
    if (starCount(r, stars) < (filters.stars ?? 0)) return false;
    if (filters.avail?.size && !filters.avail.has(availability(assess(r, stock).missing.length))) return false;
    if (text && !r.name.toLowerCase().includes(text)) return false;
    const has = ingredientIds(r);
    return (filters.ingredients ?? []).every((id) => has.has(id));
  });
}

export function measure(amount, unit, servings = 1) {
  const n = Math.round(amount * servings * 10) / 10;
  return unit === 'ml' ? `${n}ml` : `${n} ${n === 1 ? unit : (UNITS[unit] ?? unit)}`;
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
