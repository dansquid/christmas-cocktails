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

export const live = {
  levels: {},
  ticks: {},
  user: null, // { email } once signed in
  error: '',
};
let onChange = () => {};
const changed = () => onChange();

function remember() {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ levels: live.levels, ticks: live.ticks })); } catch { /* private browsing */ }
}
try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY));
  if (saved) Object.assign(live, { levels: saved.levels ?? {}, ticks: saved.ticks ?? {} });
} catch { /* nothing saved */ }

// Apply a 'put' (replace) or 'patch' (merge) from the stream at a path like /levels/gin.
function apply(path, value, merge) {
  const root = { levels: live.levels, ticks: live.ticks };
  const keys = path.split('/').filter(Boolean);
  if (!keys.length) {
    if (merge) for (const [k, v] of Object.entries(value ?? {})) root[k] = v ?? {};
    else Object.assign(root, { levels: {}, ticks: {} }, value ?? {});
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
  live.levels = root.levels ?? {};
  live.ticks = root.ticks ?? {};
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
      live.user = user ? { email: user.email } : null;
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
async function save(path, value, undo) {
  live.error = '';
  try {
    const { a } = await firebase();
    if (!a.currentUser) throw new Error('signed-out');
    const token = await a.currentUser.getIdToken();
    const res = await fetch(`${CONFIG.databaseURL}/public/${path}.json?auth=${token}`, {
      method: value === null ? 'DELETE' : 'PUT',
      body: value === null ? undefined : JSON.stringify(value),
    });
    if (res.status === 401 || res.status === 403) throw new Error('not-allowed');
    if (!res.ok) throw new Error(`status ${res.status}`);
  } catch (err) {
    undo();
    live.error = err.message === 'not-allowed'
      ? `${live.user?.email ?? 'That account'} isn't on the list of people who can make changes. Ask Dan to add it.`
      : err.message === 'signed-out' ? 'Sign in to make changes.' : "Couldn't save that. Check your connection and try again.";
    remember();
    changed();
  }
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
