import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, filterRecipes, itemId, measure, shoppingList, starCount, stockByIngredient, validate, withLevels } from '../site/logic.js';

const ingredients = { gin: { name: 'Gin', shop: 'buy' }, lime: { name: 'Limes', shop: 'buy' }, sugar: { name: 'Sugar', shop: 'cupboard' }, maple: { name: 'Maple', shop: 'cupboard' } };
const bar = (levels) => stockByIngredient([{ category: 'x', items: Object.entries(levels).map(([use, level]) => ({ name: use, use, level })) }]);
const r = { id: 'a', name: 'A', tagline: 't', glass: 'rocks', steps: ['x'], garnish: { use: 'lime', text: 'l' },
  ingredients: [{ use: 'gin', amount: 50, unit: 'ml' }, { use: ['sugar', 'maple'], amount: 1, unit: 'dash' }] };

test('a missing garnish does not stop a drink, but is on the shopping list', () => {
  const stock = bar({ gin: 'unknown', maple: 'full' });
  assert.equal(assess(r, stock).canMake, true);
  assert.deepEqual(shoppingList([r], stock, ingredients).map((i) => [i.id, i.essential]), [['lime', false]]);
});
test('out means missing, and only the first alternative goes on the list', () => {
  const stock = bar({ gin: 'out', lime: 'full' });
  assert.equal(assess(r, stock).missing.length, 2);
  assert.deepEqual(shoppingList([r], stock, ingredients).map((i) => i.id).sort(), ['gin', 'sugar']);
});
test('low only when every bottle is low', () => {
  assert.equal(assess(r, bar({ gin: 'low' })).ingredients[0].low, true);
  assert.equal(assess(r, bar({ gin: 'half' })).ingredients[0].low, false);
});
test('a drink we can make still goes on the list when every bottle is running low', () => {
  const stock = bar({ gin: 'nearly_empty', maple: 'full', lime: 'half' });
  assert.equal(assess(r, stock).canMake, true);
  assert.deepEqual(shoppingList([r], stock, ingredients).map((i) => [i.id, i.low]), [['gin', ['gin']]]);
});
test('measures scale and pluralise', () => {
  assert.equal(measure(7.5, 'ml', 4), '30ml');
  assert.equal(measure(1, 'dash'), '1 dash');
  assert.equal(measure(1, 'dash', 2), '2 dashes');
});
test('validate reports typos', () => {
  const inventory = [{ category: 'x', items: [{ name: 'Gin', use: 'ginn', level: 'ful' }] }];
  assert.equal(validate({ ingredients, inventory, recipes: [r], credits: [] }, ['rocks']).length, 2);
});
test('levels changed in the app win over the stock file', () => {
  const inventory = [{ category: 'x', items: [{ name: 'Kahlúa', use: 'coffee', level: 'full' }, { name: "Tarquin's Gin", level: 'low' }] }];
  assert.equal(itemId(inventory[0].items[1]), 'tarquin-s-gin');
  const merged = withLevels(inventory, { kahlua: 'half', 'tarquin-s-gin': 'nonsense' });
  assert.deepEqual(merged[0].items.map((i) => i.level), ['half', 'low']);
});
test('stars: a house favourite starts on one, each person adds one, five at most', () => {
  assert.equal(starCount({ id: 'a', favourite: true }, {}), 1);
  assert.equal(starCount({ id: 'a', favourite: true }, { a: { p1: true, p2: true } }), 3);
  assert.equal(starCount({ id: 'a' }, { a: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true } }), 5);
});
test('filters: stars, what we can make, name, and every chosen ingredient', () => {
  const g = { ...r, id: 'g', name: 'Gin Fizz', favourite: true, garnish: { use: 'lime', text: 'l' } };
  const v = { ...r, id: 'v', name: 'Vodka thing', ingredients: [{ use: 'vodka', amount: 1, unit: 'ml' }] };
  const stock = bar({ gin: 'full', sugar: 'full' });
  const ids = (f) => filterRecipes([g, v], stock, {}, f).map((x) => x.id);
  assert.deepEqual(ids({ stars: 1 }), ['g']);
  assert.deepEqual(ids({ stars: 0, avail: new Set(['can']) }), ['g']);
  assert.deepEqual(ids({ stars: 0, avail: new Set(['one']) }), ['v']);
  assert.deepEqual(ids({ stars: 0, text: 'fizz' }), ['g']);
  assert.deepEqual(ids({ stars: 0, ingredients: ['gin', 'lime'] }), ['g']);
  assert.deepEqual(ids({ stars: 0, ingredients: ['gin', 'vodka'] }), []);
});
