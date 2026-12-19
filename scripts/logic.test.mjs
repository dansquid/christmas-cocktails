import test from 'node:test';
import assert from 'node:assert/strict';
import { alcoholicSection, assess, whatToBuyNext, cleanItem, extraName, extraNote, filterRecipes, itemId, measure, ownId, shoppingList, likeCount, inCollection, stockByIngredient, validate, withLevels, arrangeBar, removedBottles, listAlcoholic, freshSection } from '../site/logic.js';

const ingredients = { gin: { name: 'Gin', shop: 'buy' }, lime: { name: 'Limes', shop: 'buy' }, sugar: { name: 'Sugar', shop: 'cupboard' }, maple: { name: 'Maple', shop: 'cupboard' } };
const bar = (levels) => stockByIngredient([{ category: 'x', items: Object.entries(levels).map(([use, level]) => ({ name: use, use, level })) }]);
const r = { id: 'a', name: 'A', tagline: 't', collection: 'iba', glass: 'rocks', steps: ['x'], garnish: { use: 'lime', text: 'l' },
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
  assert.deepEqual([measure(0.25, 'teaspoon'), measure(0.5, 'piece', 2), measure(1.5, 'tablespoon'), measure(0.25, 'teaspoon', 4), measure(22.5, 'ml')], ['¼ teaspoon', '1 piece', '1½ tablespoons', '1 teaspoon', '22.5ml']);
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
test('likes: one per person, no cap', () => {
  assert.equal(likeCount({ id: 'a' }, {}), 0);
  assert.equal(likeCount({ id: 'a' }, { a: { p1: true, p2: true } }), 2);
  assert.equal(likeCount({ id: 'a' }, { a: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true } }), 6);
});
test('filters: likes, what we can make, name, and every chosen ingredient', () => {
  const g = { ...r, id: 'g', name: 'Gin Fizz', garnish: { use: 'lime', text: 'l' } };
  const v = { ...r, id: 'v', name: 'Vodka thing', ingredients: [{ use: 'vodka', amount: 1, unit: 'ml' }] };
  const stock = bar({ gin: 'full', sugar: 'full' });
  const ids = (f) => filterRecipes([g, v], stock, { g: { p1: true } }, f).map((x) => x.id);
  assert.deepEqual(ids({ likes: 1 }), ['g']);
  assert.deepEqual(ids({ likes: 0, avail: new Set(['can']) }), ['g']);
  assert.deepEqual(ids({ likes: 0, avail: new Set(['one']) }), ['v']);
  assert.deepEqual(ids({ likes: 0, text: 'fizz' }), ['g']);
  assert.deepEqual(ids({ likes: 0, ingredients: ['gin', 'lime'] }), ['g']);
  assert.deepEqual(ids({ likes: 0, ingredients: ['gin', 'vodka'] }), []);
});

test('things added in the app join their section, count as stock and take app levels', () => {
  const inventory = [{ category: 'Spirits', items: [{ name: 'Gin', use: 'gin', level: 'out' }] }];
  const items = { 'own-sloe-gin-ab12': { name: 'Sloe gin', section: 'Spirits', use: 'gin', alcohol: true },
    'own-crisps-cd34': { name: 'Crisps', section: 'Snacks' } };
  const merged = withLevels(arrangeBar(inventory, {}, items), { 'own-sloe-gin-ab12': 'half' });
  assert.deepEqual(merged.map((c) => [c.category, c.items.map((i) => i.name)]), [['Spirits', ['Gin', 'Sloe gin']], ['Other things', ['Crisps']]]);
  assert.equal(merged[0].items[1].level, 'half');
  assert.equal(merged[1].items[0].level, 'unknown');
  assert.equal(itemId(merged[0].items[1]), 'own-sloe-gin-ab12');
  assert.equal(assess(r, stockByIngredient(merged)).ingredients[0].have, true);
});
test('own IDs and shopping entries', () => {
  assert.equal(ownId('Crème de Cassis!', 'x1'), 'own-creme-de-cassis-x1');
  assert.equal(ownId('!!!', 'x1'), 'own-item-x1');
  assert.equal(extraName('Gin'), 'Gin');
  assert.deepEqual([extraName({ name: 'Ice', note: 'two bags' }), extraNote({ name: 'Ice', note: 'two bags' }), extraNote('Gin')], ['Ice', 'two bags', '']);
  assert.equal(alcoholicSection('Liqueurs'), true);
  assert.equal(alcoholicSection('Aperitivi and amari'), true);
  assert.equal(alcoholicSection('Wine, fizz and sangria'), true);
  assert.equal(alcoholicSection('Alcohol-free spirits and wine'), false);
  assert.equal(alcoholicSection('Mixers and soft drinks'), false);
  assert.deepEqual(['Fresh fruit and veg', 'Garnishes and jars', 'Kitchen cupboard', 'Spirits'].map(freshSection), [true, true, true, false]);
});
test('the bar: edits to file bottles, things taken out, old section names, cupboard last', () => {
  const inventory = [
    { category: 'Spirits', items: [{ name: 'Gin', use: 'gin', level: 'half', image: 'gin' }, { name: 'Drambuie', level: 'full' }] },
    { category: 'Liqueurs', items: [{ name: 'Kahlua', use: 'coffee-liqueur', level: 'low' }] },
    { category: 'Kitchen cupboard', items: [{ name: 'Salt', use: 'salt', level: 'full' }] },
  ];
  const edits = { drambuie: { name: 'Drambuie 15', section: 'Liqueurs', alcohol: true, note: 'Top shelf' }, kahlua: { removed: true } };
  const items = { 'own-mure-ab12': { name: 'Creme de mure', section: 'Liqueurs and amari', alcohol: true },
    'own-pepper-cd34': { name: 'Pepper', section: 'Other things' } };
  const bar = withLevels(arrangeBar(inventory, edits, items), { drambuie: 'low' });
  assert.deepEqual(bar.map((c) => [c.category, c.items.map((i) => i.name)]),
    [['Spirits', ['Gin']], ['Liqueurs', ['Drambuie 15', 'Creme de mure']], ['Other things', ['Pepper']], ['Kitchen cupboard', ['Salt']]]);
  const d = bar[1].items[0];
  assert.deepEqual([itemId(d), d.level, d.note, d.edited], ['drambuie', 'low', 'Top shelf', true]);
  assert.deepEqual(removedBottles(inventory, edits), [{ id: 'kahlua', name: 'Kahlua' }]);
});
test('water and hot water are always there', () => {
  const toddy = { id: 't', ingredients: [{ use: 'hot-water', amount: 100, unit: 'ml' }, { use: 'water', amount: 10, unit: 'ml' }] };
  assert.equal(assess(toddy, bar({})).canMake, true);
});
test('collections: core is the IBA list and our picks', () => {
  const [a, b, c] = [{ collection: 'iba' }, { collection: 'ours' }, { collection: 'tiki' }];
  assert.deepEqual([a, b, c].map((x) => inCollection(x, 'core')), [true, true, false]);
  assert.deepEqual([a, b, c].map((x) => inCollection(x, 'all')), [true, true, true]);
  assert.deepEqual([a, b, c].map((x) => inCollection(x, 'tiki')), [false, false, true]);
});
test('rums: gold and dark stand in for each other where a recipe says so', () => {
  const zombie = { id: 'z', ingredients: [{ use: ['dark-rum', 'gold-rum'], amount: 45, unit: 'ml' }, { use: ['dark-rum', 'gold-rum'], amount: 30, unit: 'ml' }] };
  const stormy = { id: 's', ingredients: [{ use: 'dark-rum', amount: 60, unit: 'ml' }] };
  assert.equal(assess(zombie, bar({ 'gold-rum': 'full' })).canMake, true);
  assert.equal(assess(stormy, bar({ 'gold-rum': 'full' })).canMake, false);
  assert.equal(assess(zombie, bar({ 'spiced-rum': 'full' })).canMake, false);
});
test('shopping list: alcoholic or not', () => {
  const ingredients = { gin: { name: 'Gin', alcohol: true }, lime: { name: 'Limes' } };
  const inventory = [{ category: 'Liqueurs', items: [{ name: 'Canyero' }] }, { category: 'Mixers and soft drinks', items: [{ name: 'Tango' }] }];
  const is = (key, value) => listAlcoholic(key, value, ingredients, inventory);
  assert.deepEqual([is('gin', 'Gin'), is('lime', 'Limes'), is('bottle-canyero', 'Canyero'), is('bottle-tango', 'Tango')], [true, false, true, false]);
  assert.deepEqual([is('own-x-1', { name: 'Sloe gin', alcohol: true }), is('own-y-1', { name: 'Ice', alcohol: false }), is('own-z-1', { name: 'Thing', use: 'gin' })], [true, false, true]);
});
test('the add form is tidied and checked', () => {
  const ok = cleanItem({ name: '  Sloe   gin ', use: 'gin', alcohol: true, abv: '26', size_ml: '700', note: '', section: 'Spirits' }, ingredients);
  assert.deepEqual(ok, { item: { name: 'Sloe gin', alcohol: true, use: 'gin', section: 'Spirits', abv: 26, size_ml: 700 }, problems: [] });
  assert.equal(cleanItem({ name: 'X', use: 'limes' }, ingredients).item.use, 'lime');
  assert.equal(cleanItem({ name: 'Cola', abv: '5' }, ingredients).item.abv, undefined);
  assert.equal(cleanItem({ name: '', use: 'unicorn', alcohol: true, abv: '200' }, ingredients).problems.length, 3);
});
test('what to buy next: drinks each missing ingredient would let us make', () => {
  const g = { ...r, id: 'g', name: 'G', ingredients: [{ use: 'gin', amount: 1, unit: 'ml' }] };
  const gs = { ...r, id: 'gs', name: 'GS' }; // gin, and sugar or maple
  const rows = whatToBuyNext([g, gs], bar({ lime: 'full' }));
  const view = rows.map((x) => [x.id, x.enables.map((d) => d.id), x.partly.map((d) => d.id)]);
  assert.deepEqual(view, [['gin', ['g'], ['gs']], ['maple', [], ['gs']], ['sugar', [], ['gs']]]);
  assert.deepEqual(whatToBuyNext([gs], bar({ gin: 'full' })).map((x) => [x.id, x.enables.length]), [['maple', 1], ['sugar', 1]]);
});
