import { load } from './vendor/js-yaml.mjs';
import { LEVELS, assess, availability, extraName, extraNote, filterRecipes, ingredientIds, itemId, measure, shoppingList, likeCount, stockByIngredient, uses, validate, whatToBuyNext, withLevels, arrangeBar, COLLECTIONS, removedBottles, listAlcoholic } from './logic.js';
import { GLASS_IDS, glass, glassName, stockPicture } from './art.js';
import { addExtra, clearTicked, connect, live, photo, removeExtra, saveEdit, setLevel, setTick, signIn, signOut, toggleLike } from './live.js';
import { openAdd } from './add.js';

const main = document.querySelector('main');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const join = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

let data, stock, inventory;
let servings = 1;

// Home page filters, remembered for this visit. Default: liked core drinks we can make now.
const FILTER_KEY = 'cocktails.filters';
const DEFAULT_FILTERS = { collection: 'core', likes: 1, avail: ['can'], text: '', ingredients: [] };
let filters = (() => {
  try { const { stars, ...saved } = JSON.parse(sessionStorage.getItem(FILTER_KEY)) ?? {}; return { ...DEFAULT_FILTERS, ...saved }; } catch { return { ...DEFAULT_FILTERS }; }
})();
const isDefault = () => filters.collection === 'core' && filters.likes === 1 && filters.avail.join() === 'can' && !filters.text && !filters.ingredients.length;
const saveFilters = () => { try { sessionStorage.setItem(FILTER_KEY, JSON.stringify(filters)); } catch { /* fine */ } };
const likes = (recipe) => likeCount(recipe, live.stars);
const likeText = (n) => (n ? `<span class="likes" aria-label="${n} like${n === 1 ? '' : 's'}">👍 ${n}</span>` : '');

// Name for use mid-sentence: lower-case first letter, unless it's a brand or place.
const inSentence = (entry) => uses(entry).map((id) => {
  const { name, proper } = data.ingredients[id];
  return proper ? name : name[0].toLowerCase() + name.slice(1);
}).join(' or ');
// What a drink is missing, each thing once: the Zombie's three rums are all "dark rum or gold rum".
const missingText = (missing) => {
  const seen = new Map(missing.map((e) => [[...uses(e)].sort().join(), e]));
  return join([...seen.values()].map(inSentence));
};
// Who likes a drink, said in words, so a count can't be read as a rating.
const likedBy = (n, mine) => {
  if (!n) return 'No likes yet';
  if (!mine) return `${n === 1 ? '1 person likes' : `${n} people like`} this`;
  return n === 1 ? 'You like this' : `You and ${n - 1} other${n === 2 ? '' : 's'} like this`;
};
const ingredientName = (entry) => entry.label ?? data.ingredients[uses(entry)[0]].name;

function card(recipe) {
  const { canMake, missing } = assess(recipe, stock);
  return `<li><a class="card" href="#/drink/${recipe.id}">
    <span class="card-art">${glass(recipe)}</span>
    <span class="card-text">
      <span class="card-name">${esc(recipe.name)} ${likeText(likes(recipe))}</span>
      <span class="muted">${esc(recipe.tagline)}</span>
      ${recipe.alcohol_free ? '<span class="tag">Alcohol-free</span>' : ''}
      ${canMake ? '' : `<span class="needs">Needs ${esc(missingText(missing))}</span>`}
    </span></a></li>`;
}

function home() {
  const used = new Set(data.recipes.flatMap((r) => [...ingredientIds(r)]));
  const options = (alcohol) => Object.entries(data.ingredients)
    .filter(([id, i]) => used.has(id) && !!i.alcohol === alcohol)
    .map(([, i]) => i.name).sort((a, b) => a.localeCompare(b))
    .map((name) => `<option value="${esc(name)}"></option>`).join('');
  const chip = (type, name, value, label, on) =>
    `<label class="chip"><input type="${type}" name="${name}" value="${value}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
  const picked = filters.ingredients.filter((id) => data.ingredients[id]);
  return `<header class="hero"><h1>What are you having?</h1></header>
    <form class="filters" role="search">
      <label class="field">Which drinks <select name="collection">
        ${[['core', 'Core: IBA official and picked for our bar'], ['all', `All ${data.recipes.length} drinks`],
          ...Object.entries(COLLECTIONS).map(([id, c]) => [id, `${c.name} (${data.recipes.filter((r) => r.collection === id).length})`])]
          .map(([v, l]) => `<option value="${v}" ${filters.collection === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}
      </select></label>
      <fieldset><legend>Liked by</legend><div class="chips">
        ${[[0, 'Anyone'], [1, '1+'], [2, '2+'], [3, '3+']].map(([v, l]) => chip('radio', 'likes', v, l, filters.likes === v)).join('')}
      </div></fieldset>
      <fieldset><legend>Can we make it?</legend><div class="chips">
        ${[['can', 'Can make'], ['one', 'Missing 1'], ['more', 'Missing 2+']].map(([v, l]) => chip('checkbox', 'avail', v, l, filters.avail.includes(v))).join('')}
      </div></fieldset>
      <label class="field">Name <input type="search" name="text" value="${esc(filters.text)}" placeholder="Type part of a name" autocomplete="off"></label>
      <details ${picked.length ? 'open' : ''}><summary>Filter by ingredient</summary>
        <label class="field">Spirit, liqueur or wine <input name="alcohol" list="alcohol-list" placeholder="For example, gin" autocomplete="off"></label>
        <label class="field">Anything else <input name="other" list="other-list" placeholder="For example, lime" autocomplete="off"></label>
        <datalist id="alcohol-list">${options(true)}</datalist><datalist id="other-list">${options(false)}</datalist>
      </details>
      <div class="picked">${picked.map((id) => `<button type="button" class="chip on" data-unpick="${id}" aria-label="Remove ${esc(data.ingredients[id].name)}">${esc(data.ingredients[id].name)} ×</button>`).join('')}</div>
      <button type="button" class="link" data-reset ${isDefault() ? 'hidden' : ''}>Back to liked core drinks we can make</button>
    </form>
    <div id="results">${results()}</div>
    <p class="foot">Please drink responsibly. <a href="#/credits">Credits</a></p>`;
}

function results() {
  const found = filterRecipes(data.recipes, stock, live.stars, { ...filters, avail: new Set(filters.avail) })
    .map((r) => ({ r, s: likes(r), m: assess(r, stock).missing.length }))
    .sort((a, b) => b.s - a.s || a.m - b.m || a.r.name.localeCompare(b.r.name))
    .map(({ r }) => r);
  return `<p class="count" aria-live="polite">${found.length} drink${found.length === 1 ? '' : 's'}</p>
    ${found.length ? `<ul class="cards">${found.map(card).join('')}</ul>` : (filters.likes && !data.recipes.some((r) => likes(r)) ? '<p class="muted">No one has liked a drink yet. Pick Anyone, then open a drink and like it.</p>' : '<p class="muted">Nothing matches. Try taking off a filter.</p>')}`;
}

// Read the filter form after any change and redraw just the list.
function updateFilters(form, e) {
  const f = new FormData(form);
  filters.collection = f.get('collection');
  filters.likes = Number(f.get('likes'));
  filters.avail = f.getAll('avail');
  filters.text = f.get('text');
  if (e && ['alcohol', 'other'].includes(e.target.name)) {
    const typed = e.target.value.trim().toLowerCase();
    const id = Object.keys(data.ingredients).find((k) => data.ingredients[k].name.toLowerCase() === typed);
    if (id) {
      if (!filters.ingredients.includes(id)) filters.ingredients.push(id);
      saveFilters();
      render();
      main.querySelector(`[name="${e.target.name}"]`)?.focus();
      return;
    }
  }
  saveFilters();
  main.querySelector('#results').innerHTML = results();
  main.querySelector('[data-reset]').hidden = isDefault();
}

function drink(recipe) {
  const a = assess(recipe, stock);
  const onList = (i) => live.extra[uses(i)[0]] !== undefined;
  const addButton = (i) => (live.user ? (onList(i)
    ? '<span class="added">On the list</span>'
    : `<button type="button" class="add" data-add="${uses(i)[0]}" aria-label="Add ${esc(ingredientName(i))} to the shopping list">+ List</button>`) : '');
  const rows = a.ingredients.map((i) => `<li class="${i.have ? '' : 'missing'}">
      <span class="amount">${measure(i.amount, i.unit, servings)}</span>
      <span>${esc(ingredientName(i))}
        <small>${i.have ? `${esc(i.bottles.map((b) => b.name).join(', or '))}${i.low ? ' <b>(running low)</b>' : ''}` : 'We need to get this'}</small>
      </span>${addButton(i)}</li>`).join('');
  const needed = a.ingredients.filter((i) => (!i.have || i.low) && !onList(i));
  const n = likes(recipe);
  const mine = live.user && live.stars[recipe.id]?.[live.user.uid];
  return `<a class="back" href="#/">All cocktails</a>
    <header class="drink-head"><div class="drink-art">${glass(recipe)}</div>
      <div><h1>${esc(recipe.name)}</h1><p class="muted">${esc(recipe.tagline)}</p>
      ${recipe.alcohol_free ? '<span class="tag">Alcohol-free</span>' : ''}
      <p class="collection">${esc(COLLECTIONS[recipe.collection].name)}${COLLECTIONS[recipe.collection].about ? `: ${esc(COLLECTIONS[recipe.collection].about)}` : ''}</p>
      <p class="like-row"><span class="muted">${likedBy(n, mine)}</span>
        ${live.user ? `<button type="button" class="like" data-like="${recipe.id}" aria-pressed="${!!mine}">👍 ${mine ? 'Liked' : 'Like'}</button>` : ''}</p></div></header>
    ${live.user ? (live.error ? `<p class="error" role="alert">${esc(live.error)}</p>` : '') : account('like it or add things to the shopping list')}
    ${live.user && needed.length ? `<button type="button" class="primary" data-add-missing="${recipe.id}">Add what's missing to the shopping list</button>` : ''}
    <p class="status ${a.canMake ? 'ok' : 'no'}">${a.canMake ? 'We have everything for this' : `We still need ${esc(missingText(a.missing))}`}</p>
    <div class="servings" role="group" aria-label="Number of drinks"><span>How many?</span>
      ${[1, 2, 4].map((s) => `<button type="button" data-servings="${s}" aria-pressed="${s === servings}">${s}</button>`).join('')}</div>
    <h2>Ingredients</h2><ul class="ingredients">${rows}</ul>
    <dl class="facts"><div><dt>Glass</dt><dd>${esc(glassName(recipe.glass))}</dd></div>
      ${recipe.garnish ? `<div><dt>Garnish</dt><dd>${esc(recipe.garnish.text)}${a.haveGarnish ? '' : ' <small>(fine without)</small>'}</dd></div>` : ''}</dl>
    <h2>Method</h2><ol class="steps">${recipe.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    ${servings > 2 ? '<p class="note">Shake or stir two at a time, so the drinks get properly cold.</p>' : ''}
    ${recipe.note ? `<p class="note">${esc(recipe.note)}</p>` : ''}
    ${recipe.source ? `<p class="foot">Recipe from <a href="${esc(recipe.source.url)}" target="_blank" rel="noopener">${esc(recipe.source.name)}</a></p>` : ''}`;
}

// The list is only what someone has added, so everything on it can come off again.
// What the liked drinks need is suggested underneath.
function shopping() {
  const liked = data.recipes.filter((r) => likes(r) > 0);
  const needed = shoppingList(liked, stock, data.ingredients);
  const list = Object.entries(live.extra).map(([key, value]) => ({
    ...(needed.find((i) => i.id === key) ?? { drinks: [], low: [] }), id: key, name: extraName(value), note: extraNote(value) || data.ingredients[key]?.note,
    own: typeof value === 'object', photo: value?.photo && photo(key, value.photo), shop: data.ingredients[key]?.shop ?? 'buy',
    alcohol: listAlcoholic(key, value, data.ingredients, inventory),
  }));
  const suggestions = needed.filter((i) => live.extra[i.id] === undefined);
  const why = (i) => [
    i.low.length ? `Top up: ${esc(join(i.low))} running low.` : '',
    i.drinks.length ? `${i.essential ? 'For' : 'Garnish for'} ${esc(join(i.drinks))}.` : '',
    i.note ? esc(i.note) : '',
  ].filter(Boolean).join(' ');
  const row = (i) => `<li><label><input type="checkbox" data-tick="${i.id}" ${live.ticks[i.id] ? 'checked' : ''} ${live.user ? '' : 'disabled'}>
      ${i.photo ? `<img class="thumb" src="${i.photo}" alt="">` : ''}
      <span><span class="item">${esc(i.name)}</span>${i.shop === 'cupboard' ? ' <span class="tag">Check the cupboard first</span>' : ''}<small>${why(i)}</small></span></label>
      ${live.user ? `<span class="row-actions">${i.own ? `<button type="button" class="link" data-edit-extra="${i.id}" aria-label="Change ${esc(i.name)}">Edit</button>` : ''}
        <button type="button" class="add" data-got="${i.id}" aria-label="Got ${esc(i.name)}: put it in the bar">Got it</button>
        <button type="button" class="remove" data-remove="${i.id}" aria-label="Take ${esc(i.name)} off the list">×</button></span>` : ''}</li>`;
  const suggestion = (i) => `<li><span class="suggestion"><span class="item">${esc(i.name)}</span>${data.ingredients[i.id]?.shop === 'cupboard' ? ' <span class="tag">Check the cupboard first</span>' : ''}<small>${why(i)}</small></span>
      ${live.user ? `<button type="button" class="add" data-add="${i.id}" aria-label="Add ${esc(i.name)} to the list">+ Add</button>` : ''}</li>`;
  // Alcoholic, then not; cupboard things at the bottom of each, as they may be at home already.
  const cupboardLast = (items) => [...items].sort((a, b) => (a.shop === 'cupboard') - (b.shop === 'cupboard'));
  const group = (title, items, draw, tag = 'h2', cls = 'shopping') =>
    (items.length ? `<${tag}>${title}</${tag}><ul class="${cls}">${cupboardLast(items).map(draw).join('')}</ul>` : '');
  const alcoholic = (i) => !!data.ingredients[i.id]?.alcohol;
  const ticked = Object.keys(live.ticks).filter((k) => live.extra[k] !== undefined).length;
  return `<h1>Shopping</h1>
    ${account('change the list')}
    ${live.user ? '<button type="button" class="primary" data-add-new="list">+ Add something to the list</button>' : ''}
    ${list.length ? `${group('Alcoholic', list.filter((i) => i.alcohol), row)}${group('Non-alcoholic', list.filter((i) => !i.alcohol), row)}`
      : '<p class="muted">Nothing on the list. Add things from the suggestions below, from a drink, or from Our bar.</p>'}
    ${live.user && ticked ? `<p><button type="button" class="link" data-clear-ticked>Clear the ${ticked} ticked item${ticked === 1 ? '' : 's'}</button></p>` : ''}
    ${suggestions.length ? `<h2>Suggestions</h2>
      <p class="muted">What the liked drinks need, or are running low on.
        ${live.user && suggestions.length > 1 ? '<button type="button" class="link" data-add-all>Add all of them</button>' : ''}</p>
      ${group('Alcoholic', suggestions.filter(alcoholic), suggestion, 'h3', 'shopping suggestions')}${group('Non-alcoholic', suggestions.filter((i) => !alcoholic(i)), suggestion, 'h3', 'shopping suggestions')}`
      : liked.length ? '' : '<p class="muted">Like some drinks and what they need will be suggested here.</p>'}
    <p><a class="onward" href="#/shopping/next">What would one more thing let us make?</a></p>
    <p class="foot">Got it home? Tap Got it, or change its level on <a href="#/bar">Our bar</a>.</p>`;
}

// Everything we don't have, by how many more drinks it would let us make.
let nextKind = 'all';
function buyNext() {
  const all = whatToBuyNext(data.recipes, stock).filter((x) => data.ingredients[x.id]);
  const rows = all.filter((x) => nextKind === 'all' || !!data.ingredients[x.id].alcohol === (nextKind === 'alcohol'));
  const drinkLink = (d) => `<a href="#/drink/${d.id}">${esc(d.name)}</a>${likes(d) ? ` ${likeText(likes(d))}` : ''}`;
  const byLikes = (list) => [...list].sort((a, b) => likes(b) - likes(a) || a.name.localeCompare(b.name));
  const row = (x) => {
    const name = data.ingredients[x.id].name;
    const n = x.enables.length;
    return `<li><span class="next-count" aria-hidden="true">${n ? `+${n}` : '–'}</span>
      <span class="next-text"><span class="item">${esc(name)}</span>
        <small>${n ? `Lets us make ${n === 1 ? 'one more drink' : `${n} more drinks`}: ${byLikes(x.enables).map(drinkLink).join(', ')}.` : "Doesn't make anything on its own."}</small>
        ${x.partly.length ? `<details><summary>Also in ${x.partly.length} drink${x.partly.length === 1 ? '' : 's'} that need${x.partly.length === 1 ? 's' : ''} more</summary>
          <small>${byLikes(x.partly).map(drinkLink).join(', ')}.</small></details>` : ''}</span>
      ${live.user ? (live.extra[x.id] !== undefined ? '<span class="added">On the list</span>'
        : `<button type="button" class="add" data-add="${x.id}" aria-label="Add ${esc(name)} to the shopping list">+ List</button>`) : ''}</li>`;
  };
  const chip = (v, l) => `<label class="chip"><input type="radio" name="next-kind" value="${v}" ${nextKind === v ? 'checked' : ''}><span>${l}</span></label>`;
  return `<a class="back" href="#/shopping">Shopping</a><h1>What to buy next</h1>
    <p class="muted">Everything we don't have, by how many more drinks it would let us make on its own. Liked drinks come first.</p>
    ${live.error ? `<p class="error" role="alert">${esc(live.error)}</p>` : ''}
    <form class="next-filter"><fieldset><legend>Show</legend><div class="chips">
      ${chip('all', 'Everything')}${chip('alcohol', 'Alcoholic')}${chip('other', 'Not alcoholic')}</div></fieldset></form>
    <p class="count" aria-live="polite">${rows.length} ingredient${rows.length === 1 ? '' : 's'} we don't have</p>
    ${rows.length ? `<ul class="next">${rows.map(row).join('')}</ul>` : '<p class="muted">We have everything.</p>'}`;
}

// Sign in, or who's signed in, plus any problem saving.
function account(what) {
  const error = live.error ? `<p class="error" role="alert">${esc(live.error)}</p>` : '';
  if (!live.user) return `<p class="account"><button type="button" data-signin>Sign in with Google</button> to ${what}.</p>${error}`;
  return `<p class="account muted">Signed in as ${esc(live.user.email)}. <button type="button" class="link" data-signout>Sign out</button></p>${error}`;
}
const levelPicker = (item) => `<select data-level="${itemId(item)}" aria-label="How much ${esc(item.name)} is left">
  ${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}" ${k === item.level ? 'selected' : ''}>${l.text}</option>`).join('')}</select>`;

// A bottle goes on the list as its ingredient if it has one, so it joins up with what recipes need.
const shopKey = (item) => item.use ?? `bottle-${itemId(item)}`;

// Ten bars beside the picture, filled from the bottom.
const levelClass = (level) => ({ low: 'lvl-low', nearly_empty: 'lvl-low', unknown: 'lvl-unchecked', unopened: 'lvl-sealed' })[level] ?? '';
function levelBars(level) {
  const { fill } = LEVELS[level];
  const on = Math.max(Math.round(fill * 10), fill > 0 ? 1 : 0);
  return `<span class="bars" aria-hidden="true">${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((k) => `<b${k <= on ? ' class="on"' : ''}></b>`).join('')}</span>`;
}

// Short names for the contents at the top of Our bar.
const SHORT = { 'Aperitivi and amari': 'Aperitivi', 'Vermouth and fortified wine': 'Vermouth', 'Wine, fizz and sangria': 'Wine and fizz',
  'Alcohol-free spirits and wine': 'Alcohol-free', 'Mixers and soft drinks': 'Mixers', 'Fresh fruit and veg': 'Fresh',
  'Garnishes and jars': 'Garnishes', 'Kitchen cupboard': 'Cupboard', 'Other things': 'Other' };
const sectionId = (category) => `section-${itemId({ name: category })}`;

function bar() {
  const shown = inventory.map((c) => ({ ...c, items: live.user ? c.items : c.items.filter((i) => i.level !== 'out') })).filter((c) => c.items.length);
  const contents = shown.length > 1 ? `<div class="contents" role="navigation" aria-label="Jump to a section">${shown.map((c) =>
    `<button type="button" class="chip-link" data-jump="${sectionId(c.category)}">${esc(SHORT[c.category] ?? c.category)}</button>`).join('')}</div>` : '';
  const sections = shown.map((c) => `<div class="section-head" id="${sectionId(c.category)}"><h2>${esc(c.category)}</h2>
      <button type="button" class="link" data-jump="top" aria-label="Back to the top">↑ Top</button></div>
    <ul class="bottles">${c.items.map((i) => `<li class="${levelClass(i.level)}">
      <div class="bottle-art">${stockPicture({ ...i, photoUrl: i.photo && photo(itemId(i), i.photo) }, c.category)}${levelBars(i.level)}</div>
      <span class="item">${esc(i.name)}${i.quantity ? ` × ${i.quantity}` : ''}</span>
      ${live.user ? levelPicker(i) : `<small class="${['low', 'nearly_empty'].includes(i.level) ? 'low' : ''}">${LEVELS[i.level].text}</small>`}
      ${live.user ? (live.extra[shopKey(i)] !== undefined ? '<small class="added">On the shopping list</small>'
        : `<button type="button" class="add wide" data-add-bottle="${itemId(i)}">+ Shopping list</button>`) : ''}
      ${i.note ? `<small>${esc(i.note)}</small>` : ''}
      ${live.user ? `<button type="button" class="link edit" data-edit-item="${itemId(i)}" aria-label="Change ${esc(i.name)}">Edit</button>` : ''}</li>`).join('')}</ul>`).join('');
  const gone = live.user ? removedBottles(data.inventory, live.edits) : [];
  return `<h1 id="bar-top">Our bar</h1><p class="muted">Levels are rough, so check the bottle before you promise anyone a round.</p>
    ${account('change levels or add things')}
    ${live.user ? (live.error ? `<p class="error" role="alert">${esc(live.error)}</p>` : '') : ''}
    ${live.user ? '<button type="button" class="primary" data-add-new="bar">+ Add something to the bar</button>' : ''}
    ${contents}${sections}
    ${gone.length ? `<h2>Taken out of the bar</h2><ul class="removed">${gone.map((g) => `<li><span>${esc(g.name)}</span>
      <button type="button" class="link" data-restore="${g.id}">Put it back</button></li>`).join('')}</ul>` : ''}
    <p class="foot"><a href="#/credits">Photo credits</a></p>`;
}

function credits() {
  return `<a class="back" href="#/">All cocktails</a><h1>Credits</h1>
    <p>Recipes are adapted from the IBA and Difford's Guide, and each one links to its source.</p>
    <h2>Bottle photos</h2><p class="muted">Mostly product pictures from shop websites. The pastis and the cherries are our own.</p>
    ${data.credits.length ? `<ul class="credits">${data.credits.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a>
      by ${esc(c.author)}, ${c.licence_url ? `<a href="${esc(c.licence_url)}" target="_blank" rel="noopener">${esc(c.licence)}</a>` : esc(c.licence)}</li>`).join('')}</ul>` : ''}
    <h2>Software</h2><p>js-yaml (MIT licence) and the Fraunces typeface (SIL Open Font Licence).</p>`;
}

function route() {
  const [, page = '', id] = location.hash.split('/');
  const recipe = page === 'drink' && data.recipes.find((r) => r.id === id);
  if (recipe) return { tab: '', title: recipe.name, html: drink(recipe) };
  if (page === 'shopping' && id === 'next') return { tab: 'shopping', title: 'What to buy next', html: buyNext() };
  if (page === 'shopping') return { tab: 'shopping', title: 'Shopping', html: shopping() };
  if (page === 'bar') return { tab: 'bar', title: 'Our bar', html: bar() };
  if (page === 'credits') return { tab: '', title: 'Credits', html: credits() };
  return { tab: '', title: '', html: home() };
}

function render() {
  const { tab, title, html } = route();
  main.innerHTML = html;
  document.title = title ? `${title} · Christmas Cocktails` : 'Christmas Cocktails';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

main.addEventListener('click', (e) => {
  if (e.target.closest('[data-signin]')) {
    signIn().catch((err) => { if (!/popup-closed|cancelled-popup/.test(err.code)) { live.error = "Couldn't sign in. Try again in Chrome or Safari."; refresh(); } });
    return;
  }
  if (e.target.closest('[data-signout]')) { signOut(); return; }
  const t = e.target.closest('button');
  const d = t?.dataset ?? {};
  if (d.like) { toggleLike(d.like); return; }
  if (d.add) { addExtra(d.add, data.ingredients[d.add]?.name ?? d.add); return; }
  if (d.addMissing) {
    const a = assess(data.recipes.find((r) => r.id === d.addMissing), stock);
    for (const i of a.ingredients.filter((x) => !x.have || x.low)) addExtra(uses(i)[0], data.ingredients[uses(i)[0]].name);
    return;
  }
  if (d.addBottle) {
    const item = inventory.flatMap((c) => c.items).find((i) => itemId(i) === d.addBottle);
    if (item) addExtra(shopKey(item), item.name);
    return;
  }
  if (d.remove) { removeExtra(d.remove); return; }
  if (d.restore) { saveEdit(d.restore, null); return; }
  if (d.jump) {
    document.getElementById(d.jump === 'top' ? 'bar-top' : d.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (d.addNew) { openAdd({ where: d.addNew }, context); return; }
  if (d.editItem) { openAdd({ where: 'bar', edit: d.editItem }, context); return; }
  if (d.editExtra) { openAdd({ where: 'list', edit: d.editExtra }, context); return; }
  if (d.got) { openAdd({ where: 'bar', from: d.got }, context); return; }
  if ('addAll' in d) {
    const liked = data.recipes.filter((r) => likes(r) > 0);
    for (const i of shoppingList(liked, stock, data.ingredients)) if (live.extra[i.id] === undefined) addExtra(i.id, i.name);
    return;
  }
  if ('clearTicked' in d) { clearTicked(); return; }
  if (d.unpick) { filters.ingredients = filters.ingredients.filter((id) => id !== d.unpick); saveFilters(); render(); return; }
  if ('reset' in d) { filters = { ...DEFAULT_FILTERS, avail: [...DEFAULT_FILTERS.avail], ingredients: [] }; saveFilters(); render(); return; }
  const button = e.target.closest('[data-servings]');
  if (!button) return;
  servings = Number(button.dataset.servings);
  render();
  main.querySelector(`[data-servings="${servings}"]`).focus();
});
main.addEventListener('submit', (e) => e.preventDefault());
main.addEventListener('input', (e) => { if (e.target.name === 'text') updateFilters(e.target.form, e); });
main.addEventListener('change', (e) => {
  if (e.target.form?.classList.contains('filters')) { updateFilters(e.target.form, e); return; }
  if (e.target.name === 'next-kind') { nextKind = e.target.value; render(); main.querySelector(`[name="next-kind"][value="${nextKind}"]`)?.focus(); return; }
  const { tick, level } = e.target.dataset;
  if (tick) setTick(tick, e.target.checked);
  if (level) setLevel(level, e.target.value);
});
addEventListener('hashchange', () => { if (!data) return; servings = 1; live.error = ''; render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });

async function start() {
  const names = ['ingredients', 'inventory', 'recipes', 'credits'];
  const files = await Promise.all(names.map(async (name) => {
    const res = await fetch(`data/${name}.yaml`);
    if (!res.ok) throw new Error(`${name}.yaml: ${res.status}`);
    return load(await res.text());
  }));
  const loaded = Object.fromEntries(names.map((name, i) => [name, files[i]]));
  const problems = validate(loaded, GLASS_IDS);
  if (problems.length) throw new Error(problems.join('\n'));
  data = loaded;
  refresh();
}

// Work out stock again from the file plus the shared levels, and redraw.
function refresh() {
  if (!data) return;
  inventory = withLevels(arrangeBar(data.inventory, live.edits, live.items), live.levels);
  stock = stockByIngredient(inventory);
  if (main.querySelector('#results')) { main.querySelector('#results').innerHTML = results(); return; }
  const focused = document.activeElement?.dataset?.level ?? document.activeElement?.dataset?.tick;
  render();
  if (focused) main.querySelector(`[data-level="${focused}"], [data-tick="${focused}"]`)?.focus({ preventScroll: true });
}
const context = () => ({ data, inventory });
connect(refresh);

start().catch((err) => {
  console.error(err);
  main.innerHTML = '<h1>The bar is shut</h1><p>The recipes didn\'t load. Check your connection, then <a href="">try again</a>.</p>';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
