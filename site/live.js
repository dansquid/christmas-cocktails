// Shared state in Firebase: stock levels and shopping ticks, the same on every phone.
// Anyone can read. Changing anything needs a Google sign-in on the list in database.rules.json.
// Reading uses the database's REST streaming API, so the Firebase SDK is only loaded to sign in.
const CONFIG = {
  apiKey: 'AIzaSyDc6FPPEJpxs31WXcWz8ITIV1dNN7R0-EM',
  authDomain: 'christmas-cocktails-b4dc1.firebaseapp.com',
  databaseURL: 'https://christmas-cocktails-b4dc1-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'christmas-cocktails-b4dc1',
  appId: '1:1027524237265:web:e3e5839a0ef5770ba5b2f0',
};
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const CACHE_KEY = 'cocktails.live';
const SIGNED_IN_KEY = 'cocktails.signedIn';

// levels: bottle -> level. ticks: shopping item -> true. stars: drink -> person -> true (likes; the old name is kept).
// extra: shopping items added by hand -> what to call them (or { name, note, alcohol, use, photo }).
// items: things added to the bar in the app -> { name, section, use, alcohol, note, abv, size_ml, photo }.
// edits: a bottle from the stock file, changed in the app -> the same details as items, or { removed: true }.
// Photos are kept outside /public, at /photos/<id>, so the stream everyone opens stays small.
const PARTS = ['levels', 'ticks', 'stars', 'extra', 'items', 'edits'];
export const live = {
  levels: {}, ticks: {}, stars: {}, extra: {}, items: {}, edits: {},
  user: null, // { email, uid } once signed in
  error: '',
};
const snapshot = () => Object.fromEntries(PARTS.map((k) => [k, live[k]]));
const restore = (from) => { for (const k of PARTS) live[k] = from?.[k] ?? {}; };
let onChange = () => {};
const changed = () => onChange();

function remember() {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot())); } catch { /* private browsing */ }
}
try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY));
  if (saved) restore(saved);
} catch { /* nothing saved */ }

// Apply a 'put' (replace) or 'patch' (merge) from the stream at a path like /levels/gin.
function apply(path, value, merge) {
  let root = snapshot();
  const keys = path.split('/').filter(Boolean);
  if (!keys.length) {
    if (merge) for (const [k, v] of Object.entries(value ?? {})) root[k] = v ?? {};
    else root = value ?? {};
  } else {
    let node = root;
    for (const k of keys.slice(0, -1)) node = node[k] ??= {};
    const last = keys.at(-1);
    if (merge) {
      node[last] ??= {};
      for (const [k, v] of Object.entries(value ?? {})) {
        if (v === null) delete node[last][k]; else node[last][k] = v;
      }
    } else if (value === null) delete node[last];
    else node[last] = value;
  }
  restore(root);
  remember();
  changed();
}

function listen() {
  const stream = new EventSource(`${CONFIG.databaseURL}/public.json`);
  stream.addEventListener('put', (e) => { const { path, data } = JSON.parse(e.data); apply(path, data, false); });
  stream.addEventListener('patch', (e) => { const { path, data } = JSON.parse(e.data); apply(path, data, true); });
  // The browser retries dropped connections itself, but gives up on an error reply.
  stream.addEventListener('error', () => { if (stream.readyState === EventSource.CLOSED) setTimeout(listen, 30000); });
}

export function connect(callback) {
  onChange = callback;
  listen();
  if (localStorage.getItem(SIGNED_IN_KEY)) firebase().catch(console.error);
}

// Sign-in, loaded from Google only when needed.
let sdk;
function firebase() {
  sdk ??= (async () => {
    const [{ initializeApp }, auth] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`)]);
    const a = auth.getAuth(initializeApp(CONFIG));
    auth.onAuthStateChanged(a, (user) => {
      live.user = user ? { email: user.email, uid: user.uid } : null;
      try { if (user) localStorage.setItem(SIGNED_IN_KEY, '1'); else localStorage.removeItem(SIGNED_IN_KEY); } catch { /* fine */ }
      changed();
    });
    return { auth, a };
  })();
  return sdk;
}

export async function signIn() {
  const { auth, a } = await firebase();
  await auth.signInWithPopup(a, new auth.GoogleAuthProvider());
}
export async function signOut() {
  const { auth, a } = await firebase();
  await auth.signOut(a);
}

// Write straight away on this phone, then save; put it back if the save fails.
async function save(path, value, undo, root = 'public/') {
  live.error = '';
  try {
    const { a } = await firebase();
    if (!a.currentUser) throw new Error('signed-out');
    const token = await a.currentUser.getIdToken();
    const res = await fetch(`${CONFIG.databaseURL}/${root}${path}.json?auth=${token}`, {
      method: value === null ? 'DELETE' : 'PUT',
      body: value === null ? undefined : JSON.stringify(value),
    });
    if (res.status === 401 || res.status === 403) throw new Error('not-allowed');
    if (!res.ok) throw new Error(`status ${res.status}`);
  } catch (err) {
    undo();
    live.error = err.message === 'not-allowed'
      ? `${live.user?.email ?? 'That account'} can't make changes. Try signing in again.`
      : err.message === 'signed-out' ? 'Sign in to make changes.' : "Couldn't save that. Check your connection and try again.";
    remember();
    changed();
  }
}

// Change one value (null removes it) at a path like ['ticks', 'lime'], on this phone first.
function change(path, value) {
  const node = path.slice(0, -1).reduce((n, k) => (n[k] ??= {}), live);
  const key = path.at(-1);
  const before = node[key];
  if (value === null) delete node[key]; else node[key] = value;
  remember();
  changed();
  return save(path.join('/'), value, () => { if (before === undefined) delete node[key]; else node[key] = before; });
}

export const toggleLike = (drink) => {
  if (!live.user) { live.error = 'Sign in to like drinks.'; changed(); return; }
  return change(['stars', drink, live.user.uid], live.stars[drink]?.[live.user.uid] ? null : true);
};
export const addExtra = (key, value) => change(['extra', key], value);
// A photo goes with the list entry, unless something in the bar is using it too.
export const removeExtra = (key) => Promise.all([
  live.extra[key]?.photo && !live.items[key] ? savePhoto(key, null) : null,
  change(['extra', key], null), live.ticks[key] ? change(['ticks', key], null) : null]);
export const clearTicked = () => Promise.all(Object.keys(live.ticks).map((key) =>
  (live.extra[key] !== undefined ? removeExtra(key) : change(['ticks', key], null))));

// Things added to the bar in the app.
export const saveItem = (id, item) => change(['items', id], item);
export const removeItem = (id) => Promise.all([
  live.items[id]?.photo && !live.extra[id] ? savePhoto(id, null) : null,
  change(['items', id], null), live.levels[id] !== undefined ? change(['levels', id], null) : null]);

// Bottles from the stock file, changed or taken out in the app (null puts the file's version back).
export const saveEdit = (id, edit) => change(['edits', id], edit);

// Photos: a small data URL each, fetched when first shown and kept on this phone.
const PHOTO_KEY = 'cocktails.photo.';
const photos = new Map(); // id -> { version, url } (url null while loading or if missing)
export function photo(id, version) {
  const have = photos.get(id);
  if (have?.version === version) return have.url;
  try {
    const saved = JSON.parse(localStorage.getItem(PHOTO_KEY + id));
    if (saved?.version === version) { photos.set(id, saved); return saved.url; }
  } catch { /* nothing saved */ }
  photos.set(id, { version, url: null });
  fetch(`${CONFIG.databaseURL}/photos/${id}.json`).then((res) => (res.ok ? res.json() : null)).then((url) => {
    if (typeof url !== 'string' || photos.get(id)?.version !== version) return;
    photos.set(id, { version, url });
    try { localStorage.setItem(PHOTO_KEY + id, JSON.stringify({ version, url })); } catch { /* full: shown, not kept */ }
    changed();
  }).catch(() => photos.delete(id));
  return null;
}
// The same, but waits for it: for the add form.
export async function photoNow(id, version) {
  const url = photo(id, version);
  if (url) return url;
  try {
    const res = await fetch(`${CONFIG.databaseURL}/photos/${id}.json`);
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
export async function savePhoto(id, url) {
  const version = Date.now();
  if (url) {
    photos.set(id, { version, url });
    try { localStorage.setItem(PHOTO_KEY + id, JSON.stringify({ version, url })); } catch { /* fine */ }
  } else {
    photos.delete(id);
    try { localStorage.removeItem(PHOTO_KEY + id); } catch { /* fine */ }
  }
  let ok = true;
  await save(id, url, () => { ok = false; }, 'photos/');
  return ok ? version : null;
}

export function setLevel(id, level) {
  const before = live.levels[id];
  live.levels[id] = level;
  remember();
  changed();
  return save(`levels/${id}`, level, () => { if (before === undefined) delete live.levels[id]; else live.levels[id] = before; });
}

export function setTick(id, on) {
  const before = !!live.ticks[id];
  if (on) live.ticks[id] = true; else delete live.ticks[id];
  remember();
  changed();
  return save(`ticks/${id}`, on ? true : null, () => { if (before) live.ticks[id] = true; else delete live.ticks[id]; });
}
