// "Add something": one form for adding anything to the bar or the shopping list, editing what
// was added, and "Got it" (moving something from the list into the bar).
import { CUPBOARD_SECTION, LEVELS, OTHER_SECTION, alcoholicSection, cleanItem, currentSection, extraName, extraNote, freshSection as fresh, itemId, ownId } from './logic.js';
import { addExtra, live, photoNow, removeExtra, removeItem, saveEdit, saveItem, savePhoto, setLevel } from './live.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const random = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => (b % 36).toString(36)).join('');

let dialog;
let state; // { where, edit, from, file, photoUrl, photoChanged, alcoholTouched, ctx }

// Shrink a photo on the phone: about 360px tall, WebP (JPEG where the browser can't), no EXIF.
async function shrink(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const scale = Math.min(1, 360 / bitmap.height, 480 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const webp = canvas.toDataURL('image/webp', 0.8);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.8);
}

// What's already in the bar for a shopping-list key: an ingredient's bottles, or the bottle itself.
function bottlesFor(key, inventory) {
  const all = inventory.flatMap((c) => c.items.map((i) => ({ ...i, category: c.category })));
  if (key.startsWith('bottle-')) return all.filter((i) => `bottle-${itemId(i)}` === key);
  return all.filter((i) => i.use === key);
}

// Bought more: a new bottle is unopened; fruit and the like are just full.
const refillLevel = (b) => (fresh(b.category) ? 'full' : 'unopened');

// Where something probably goes in the bar: with other bottles of the same ingredient, if any.
function guessSection(use, alcohol, inventory) {
  const same = use && inventory.find((c) => c.items.some((i) => i.use === use));
  if (same) return same.category;
  return alcohol ? 'Spirits' : OTHER_SECTION;
}

// opts: { where: 'bar' | 'list', edit: an item ID (added in the app or from the stock file) or list key,
//   from: a list key ("Got it") }
// ctx: () => ({ data, inventory })
export async function openAdd(opts, ctx) {
  const { data, inventory } = ctx();
  const ingredient = (id) => data.ingredients[id];
  let v = {};
  let photoFrom = null; // where the current photo is stored
  let file = false; // editing a bottle from the stock file, not one added in the app
  if (opts.edit && opts.where === 'bar' && live.items[opts.edit]) {
    v = { ...live.items[opts.edit], section: currentSection(live.items[opts.edit].section) };
    photoFrom = opts.edit;
  } else if (opts.edit && opts.where === 'bar') {
    const c = inventory.find((s) => s.items.some((i) => itemId(i) === opts.edit));
    const i = c?.items.find((x) => itemId(x) === opts.edit);
    if (!i) return;
    file = true;
    v = { name: i.name, section: c.category, use: i.use, note: i.note, abv: i.abv, size_ml: i.size_ml, photo: live.edits[opts.edit]?.photo,
      alcohol: i.alcohol ?? (i.use && ingredient(i.use) ? !!ingredient(i.use).alcohol : alcoholicSection(c.category)) };
    photoFrom = opts.edit;
  } else if (opts.edit || opts.from) {
    const key = opts.edit ?? opts.from;
    const entry = live.extra[key];
    v = { name: extraName(entry), note: extraNote(entry), photo: entry?.photo,
      alcohol: entry?.alcohol ?? !!ingredient(key)?.alcohol, use: entry?.use ?? (ingredient(key) ? key : undefined) };
    photoFrom = key;
  }
  if (opts.from) {
    const b = bottlesFor(opts.from, inventory)[0];
    v.section = b?.category ?? guessSection(v.use, v.alcohol, inventory);
  }
  state = { ...opts, file, photoUrl: null, photoChanged: false, alcoholTouched: !!(opts.edit || opts.from), ctx, photoFrom, old: v };

  dialog ??= Object.assign(document.body.appendChild(document.createElement('dialog')), { className: 'add-dialog' });
  dialog.innerHTML = form(v, data, inventory);
  wire(data);
  showWhere();
  dialog.showModal();
  dialog.querySelector('[name=name]').focus();
  if (v.photo && photoFrom) {
    const url = await photoNow(photoFrom, v.photo);
    if (url && state.photoFrom === photoFrom && !state.photoChanged) { state.photoUrl = url; showPhoto(); }
  }
}

function form(v, data, inventory) {
  const s = state;
  const named = data.inventory.map((c) => c.category).filter((c) => c !== CUPBOARD_SECTION);
  const sections = [...new Set([...named, OTHER_SECTION, ...(named.length < data.inventory.length ? [CUPBOARD_SECTION] : [])])];
  const section = v.section ?? (s.where === 'bar' ? OTHER_SECTION : undefined);
  const title = s.edit ? `Change ${esc(v.name)}` : s.from ? `Got ${esc(v.name)}` : 'Add something';
  const usedFor = v.use ? data.ingredients[v.use].name : '';
  const got = s.from ? bottlesFor(s.from, inventory) : [];
  return `<form method="dialog" class="add-form" novalidate>
    <h2>${title}</h2>
    ${got.length ? `<p class="muted">More of something we already have?</p>
      <div class="refills">${got.slice(0, 3).map((b) => `<button type="button" class="add wide" data-refill="${esc(itemId(b))}" data-level="${refillLevel(b)}">${esc(b.name)}: ${LEVELS[refillLevel(b)].text.toLowerCase()} again</button>`).join('')}</div>
      <p class="muted">Or add it as something new:</p>` : ''}
    ${s.edit || s.from ? '' : `<fieldset class="where"><legend>Where does it go?</legend><div class="chips">
      <label class="chip"><input type="radio" name="where" value="bar" ${s.where === 'bar' ? 'checked' : ''}><span>We've got it</span></label>
      <label class="chip"><input type="radio" name="where" value="list" ${s.where === 'list' ? 'checked' : ''}><span>We need it</span></label>
    </div></fieldset>`}
    <label class="field">Name <input name="name" value="${esc(v.name ?? '')}" maxlength="80" autocomplete="off" required></label>
    <p class="hint" data-hint aria-live="polite"></p>
    <div class="field photo-field"><span>Photo</span>
      <div class="photo-row"><img data-preview alt="The photo" hidden>
        <label class="button">Take or choose a photo<input type="file" name="photo" accept="image/*"></label>
        <button type="button" class="link" data-unphoto hidden>Take the photo off</button></div></div>
    <label class="field" data-only="bar">Which part of the bar
      <select name="section">${sections.map((c) => `<option ${c === section ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="alcohol" ${v.alcohol ? 'checked' : ''}> Alcoholic</label>
    <label class="field" ${s.edit && s.where === 'list' ? 'hidden' : ''}>Counts as (optional)
      <input name="use" list="add-ingredients" value="${esc(usedFor)}" placeholder="For example, gin" autocomplete="off">
      <small data-only="bar">So the drinks that need it know we have it.</small>
      <small data-only="list">Joins it up with what the drinks need.</small></label>
    <datalist id="add-ingredients">${Object.values(data.ingredients).map((i) => i.name).sort((a, b) => a.localeCompare(b)).map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    ${s.edit ? '' : `<label class="field" data-only="bar">How much is there?
      <select name="level">${Object.entries(LEVELS).filter(([k]) => k !== 'out').map(([k, l]) => `<option value="${k}" ${k === (fresh(section) ? 'full' : 'unopened') ? 'selected' : ''}>${l.text}</option>`).join('')}</select></label>`}
    <div class="pair" data-only="bar">
      <label class="field" data-only="alcohol">ABV % <input name="abv" inputmode="decimal" value="${v.abv ?? ''}" autocomplete="off"></label>
      <label class="field">Size (ml) <input name="size_ml" inputmode="numeric" value="${v.size_ml ?? ''}" autocomplete="off"></label>
    </div>
    <label class="field">Note (optional) <input name="note" value="${esc(v.note ?? '')}" maxlength="200" placeholder="${s.where === 'list' ? 'For example, two bags, or which shop' : 'For example, the one in the blue bottle'}" autocomplete="off"></label>
    <div class="error" role="alert" data-problems hidden></div>
    <div class="actions">
      <button type="submit" class="primary" data-save>${s.edit ? 'Save' : s.from ? 'Put it in the bar' : 'Add it'}</button>
      <button type="button" class="link" data-cancel>Cancel</button>
      ${s.edit ? `<button type="button" class="link danger" data-delete>${s.where === 'bar' ? 'Remove it from the bar' : 'Take it off the list'}</button>` : ''}
    </div></form>`;
}

const field = (name) => dialog.querySelector(`[name=${name}]`);

function showWhere() {
  const alcohol = field('alcohol').checked;
  for (const el of dialog.querySelectorAll('[data-only]')) {
    el.hidden = el.dataset.only === 'alcohol' ? !alcohol : el.dataset.only !== state.where;
  }
  dialog.querySelector('[data-save]').textContent = state.edit ? 'Save' : state.from ? 'Put it in the bar'
    : state.where === 'bar' ? 'Add it to the bar' : 'Add it to the list';
  hint();
}

function showPhoto() {
  const img = dialog.querySelector('[data-preview]');
  img.hidden = !state.photoUrl;
  if (state.photoUrl) img.src = state.photoUrl; else img.removeAttribute('src');
  dialog.querySelector('[data-unphoto]').hidden = !state.photoUrl;
  dialog.querySelector('.photo-row .button').firstChild.textContent = state.photoUrl ? 'Change the photo' : 'Take or choose a photo';
}

// Say if it's already on the list or in the bar, so we don't add it twice.
function hint() {
  const { data, inventory } = state.ctx();
  const name = field('name').value.trim().toLowerCase();
  let text = '';
  if (name && !state.edit && !state.from) {
    const ing = Object.entries(data.ingredients).find(([, i]) => i.name.toLowerCase() === name);
    const bottle = inventory.flatMap((c) => c.items).find((i) => i.name.toLowerCase() === name);
    const listed = Object.entries(live.extra).find(([k, e]) => extraName(e).toLowerCase() === name || (ing && k === ing[0]));
    if (state.where === 'list' && listed) text = `${extraName(listed[1])} is already on the shopping list.`;
    else if (state.where === 'bar' && bottle && bottle.level !== 'out') text = `${bottle.name} is already in the bar. You can change its level there instead.`;
    else if (state.where === 'bar' && bottle) text = `${bottle.name} is in the bar as "None". You can change its level there instead.`;
  }
  dialog.querySelector('[data-hint]').textContent = text;
}

function wire(data) {
  const f = dialog.querySelector('form');
  f.addEventListener('change', async (e) => {
    const { name } = e.target;
    if (name === 'where') { state.where = e.target.value; showWhere(); }
    if (name === 'alcohol') { state.alcoholTouched = true; showWhere(); }
    if (name === 'level') state.levelTouched = true;
    if (name === 'section' && !state.levelTouched && field('level')) field('level').value = fresh(e.target.value) ? 'full' : 'unopened';
    if (name === 'section' && !state.alcoholTouched) { field('alcohol').checked = alcoholicSection(e.target.value); showWhere(); }
    if (name === 'photo' && e.target.files[0]) {
      try {
        state.photoUrl = await shrink(e.target.files[0]);
        state.photoChanged = true;
        showPhoto();
      } catch { problems(["Couldn't read that photo. Try another."]); }
      e.target.value = '';
    }
  });
  f.addEventListener('input', (e) => {
    if (e.target.name === 'name' && !state.edit) {
      // A name that is one of our ingredients counts as that ingredient.
      const typed = e.target.value.trim().toLowerCase();
      const id = Object.keys(data.ingredients).find((k) => data.ingredients[k].name.toLowerCase() === typed);
      const use = field('use');
      if (id && !use.value) { use.value = data.ingredients[id].name; use.dataset.auto = '1'; }
      else if (!id && use.dataset.auto) { use.value = ''; delete use.dataset.auto; }
      hint();
    }
    if (e.target.name === 'use') delete e.target.dataset.auto;
    if (e.target.name === 'use' && !state.alcoholTouched) {
      const typed = e.target.value.trim().toLowerCase();
      const ing = Object.values(data.ingredients).find((i) => i.name.toLowerCase() === typed);
      if (ing) { field('alcohol').checked = !!ing.alcohol; showWhere(); }
    }
  });
  f.addEventListener('click', (e) => {
    const d = e.target.closest('button')?.dataset ?? {};
    if ('cancel' in d) dialog.close();
    if ('unphoto' in d) { state.photoUrl = null; state.photoChanged = true; showPhoto(); }
    if (d.refill) { setLevel(d.refill, d.level); removeExtra(state.from); dialog.close(); }
    if ('delete' in d) {
      const b = e.target.closest('button');
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to remove it'; return; }
      if (state.file) saveEdit(state.edit, { removed: true });
      else if (state.where === 'bar') removeItem(state.edit); else removeExtra(state.edit);
      dialog.close();
    }
  });
  f.addEventListener('submit', (e) => { e.preventDefault(); save(data); });
}

function problems(list) {
  const box = dialog.querySelector('[data-problems]');
  box.hidden = !list.length;
  box.innerHTML = list.map((p) => `<p>${esc(p)}</p>`).join('');
  if (list.length) box.scrollIntoView({ block: 'nearest' });
}

// Save the photo under id if it changed or came from somewhere else; returns its version, or none.
async function keepPhoto(id) {
  const { photoUrl, photoChanged, photoFrom, old } = state;
  if (!photoChanged && photoFrom === id) return old.photo;
  if (!photoUrl) {
    if (photoFrom === id && old.photo) await savePhoto(id, null);
    return undefined;
  }
  return (await savePhoto(id, photoUrl)) ?? undefined;
}

async function save(data) {
  if (!live.user) { problems(['Sign in to add things.']); return; }
  const raw = Object.fromEntries(['name', 'use', 'note', 'abv', 'size_ml'].map((k) => [k, field(k).value]));
  raw.alcohol = field('alcohol').checked;
  if (state.where === 'bar') raw.section = field('section').value;
  const { item, problems: found } = cleanItem(raw, data.ingredients);
  problems(found);
  if (found.length) return;
  const button = dialog.querySelector('[data-save]');
  button.disabled = true;
  button.textContent = 'Saving…';
  try {
    if (state.where === 'bar') {
      const reuse = state.from?.startsWith('own-') && !live.items[state.from];
      const id = state.edit ?? (reuse ? state.from : ownId(item.name, random()));
      const photo = await keepPhoto(id);
      if (photo) item.photo = photo;
      if (state.file) saveEdit(id, item); else saveItem(id, item);
      if (!state.edit) setLevel(id, field('level').value);
      if (state.from) removeExtra(state.from);
    } else {
      const bottle = state.ctx().inventory.flatMap((c) => c.items).find((i) => i.name.toLowerCase() === item.name.toLowerCase());
      // It joins up with the ingredient or bottle it matches, unless that's already on the list as something else.
      let key = state.edit ?? item.use ?? (bottle ? (bottle.use ?? `bottle-${itemId(bottle)}`) : null);
      const there = !state.edit && key && live.extra[key];
      if (!key || (there && extraName(there).toLowerCase() !== item.name.toLowerCase())) key = ownId(item.name, random());
      const entry = { name: item.name, alcohol: item.alcohol };
      if (item.use && item.use !== key) entry.use = item.use;
      if (item.note) entry.note = item.note;
      const photo = await keepPhoto(key);
      if (photo) entry.photo = photo;
      addExtra(key, entry);
    }
    dialog.close();
  } finally {
    button.disabled = false;
  }
}
