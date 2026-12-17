import { load } from './vendor/js-yaml.mjs';
import { LEVELS, assess, itemId, measure, shoppingList, stockByIngredient, uses, validate, withLevels } from './logic.js';
import { GLASS_IDS, glass, glassName, stockPicture } from './art.js';
import { connect, live, setLevel, setTick, signIn, signOut } from './live.js';

const main = document.querySelector('main');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const join = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

let data, stock, inventory;
let servings = 1;

// Name for use mid-sentence: lower-case first letter, unless it's a brand or place.
const inSentence = (entry) => {
  const { name, proper } = data.ingredients[uses(entry)[0]];
  return proper ? name : name[0].toLowerCase() + name.slice(1);
};
const ingredientName = (entry) => entry.label ?? data.ingredients[uses(entry)[0]].name;

function card(recipe) {
  const { canMake, missing } = assess(recipe, stock);
  return `<li><a class="card" href="#/drink/${recipe.id}">
    <span class="card-art">${glass(recipe)}</span>
    <span class="card-text">
      <span class="card-name">${esc(recipe.name)}</span>
      <span class="muted">${esc(recipe.tagline)}</span>
      ${recipe.alcohol_free ? '<span class="tag">Alcohol-free</span>' : ''}
      ${canMake ? '' : `<span class="needs">Needs ${esc(join(missing.map(inSentence)))}</span>`}
    </span></a></li>`;
}

function home() {
  const ready = data.recipes.filter((r) => assess(r, stock).canMake);
  const rest = data.recipes.filter((r) => !ready.includes(r))
    .sort((a, b) => assess(a, stock).missing.length - assess(b, stock).missing.length);
  return `<header class="hero"><h1>What are you having?</h1></header>
    <h2>Can make now</h2>
    ${ready.length ? `<ul class="cards">${ready.map(card).join('')}</ul>` : '<p class="muted">Nothing yet. Check the shopping list.</p>'}
    ${rest.length ? `<h2>Missing something</h2><ul class="cards">${rest.map(card).join('')}</ul>` : ''}
    <p class="foot">Please drink responsibly. <a href="#/credits">Credits</a></p>`;
}

function drink(recipe) {
  const a = assess(recipe, stock);
  const rows = a.ingredients.map((i) => `<li class="${i.have ? '' : 'missing'}">
      <span class="amount">${measure(i.amount, i.unit, servings)}</span>
      <span>${esc(ingredientName(i))}
        <small>${i.have ? `${esc(i.bottles.map((b) => b.name).join(', or '))}${i.low ? ' <b>(running low)</b>' : ''}` : 'We need to get this'}</small>
      </span></li>`).join('');
  return `<a class="back" href="#/">All cocktails</a>
    <header class="drink-head"><div class="drink-art">${glass(recipe)}</div>
      <div><h1>${esc(recipe.name)}</h1><p class="muted">${esc(recipe.tagline)}</p>
      ${recipe.alcohol_free ? '<span class="tag">Alcohol-free</span>' : ''}</div></header>
    <p class="status ${a.canMake ? 'ok' : 'no'}">${a.canMake ? 'We have everything for this' : `We still need ${esc(join(a.missing.map(inSentence)))}`}</p>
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

function shopping() {
  const list = shoppingList(data.recipes, stock, data.ingredients);
  const row = (i) => `<li><label><input type="checkbox" data-tick="${i.id}" ${live.ticks[i.id] ? 'checked' : ''} ${live.user ? '' : 'disabled'}>
      <span><span class="item">${esc(i.name)}</span>
      <small>${i.low.length ? `Top up: ${esc(join(i.low))} running low. ` : ''}${i.essential ? 'For' : 'Garnish for'} ${esc(join(i.drinks))}${i.note ? `. ${esc(i.note)}` : ''}</small></span></label></li>`;
  const group = (title, shop) => {
    const items = list.filter((i) => i.shop === shop);
    return items.length ? `<h2>${title}</h2><ul class="shopping">${items.map(row).join('')}</ul>` : '';
  };
  return `<h1>Shopping</h1>
    ${list.length ? '' : '<p>We have everything for every drink on the list.</p>'}
    ${account(list.length ? 'tick things off' : 'make changes')}
    ${group('Buy', 'buy')}${group('Check the cupboard', 'cupboard')}
    <p class="foot">Got it home? Change its level on <a href="#/bar">Our bar</a>.</p>`;
}

// Sign in, or who's signed in, plus any problem saving.
function account(what) {
  const error = live.error ? `<p class="error" role="alert">${esc(live.error)}</p>` : '';
  if (!live.user) return `<p class="account"><button type="button" data-signin>Sign in with Google</button> to ${what}.</p>${error}`;
  return `<p class="account muted">Signed in as ${esc(live.user.email)}. <button type="button" class="link" data-signout>Sign out</button></p>${error}`;
}
const levelPicker = (item) => `<select data-level="${itemId(item)}" aria-label="How much ${esc(item.name)} is left">
  ${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}" ${k === item.level ? 'selected' : ''}>${l.text}</option>`).join('')}</select>`;

// Ten bars beside the picture, filled from the bottom.
const levelClass = (level) => ({ low: 'lvl-low', nearly_empty: 'lvl-low', unknown: 'lvl-unchecked', unopened: 'lvl-sealed' })[level] ?? '';
function levelBars(level) {
  const { fill } = LEVELS[level];
  const on = Math.max(Math.round(fill * 10), fill > 0 ? 1 : 0);
  return `<span class="bars" aria-hidden="true">${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((k) => `<b${k <= on ? ' class="on"' : ''}></b>`).join('')}</span>`;
}

function bar() {
  const sections = inventory.map((c) => {
    const items = live.user ? c.items : c.items.filter((i) => i.level !== 'out');
    return items.length ? `<h2>${esc(c.category)}</h2><ul class="bottles">${items.map((i) => `<li class="${levelClass(i.level)}">
      <div class="bottle-art">${stockPicture(i, c.category)}${levelBars(i.level)}</div>
      <span class="item">${esc(i.name)}${i.quantity ? ` × ${i.quantity}` : ''}</span>
      ${live.user ? levelPicker(i) : `<small class="${['low', 'nearly_empty'].includes(i.level) ? 'low' : ''}">${LEVELS[i.level].text}</small>`}
      ${i.note ? `<small>${esc(i.note)}</small>` : ''}</li>`).join('')}</ul>` : '';
  }).join('');
  return `<h1>Our bar</h1><p class="muted">Levels are rough, so check the bottle before you promise anyone a round.</p>
    ${account('change levels')}${sections}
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
  const button = e.target.closest('[data-servings]');
  if (!button) return;
  servings = Number(button.dataset.servings);
  render();
  main.querySelector(`[data-servings="${servings}"]`).focus();
});
main.addEventListener('change', (e) => {
  const { tick, level } = e.target.dataset;
  if (tick) setTick(tick, e.target.checked);
  if (level) setLevel(level, e.target.value);
});
addEventListener('hashchange', () => { if (!data) return; servings = 1; render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });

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
  inventory = withLevels(data.inventory, live.levels);
  stock = stockByIngredient(inventory);
  const focused = document.activeElement?.dataset?.level ?? document.activeElement?.dataset?.tick;
  render();
  if (focused) main.querySelector(`[data-level="${focused}"], [data-tick="${focused}"]`)?.focus({ preventScroll: true });
}
connect(refresh);

start().catch((err) => {
  console.error(err);
  main.innerHTML = '<h1>The bar is shut</h1><p>The recipes didn\'t load. Check your connection, then <a href="">try again</a>.</p>';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
