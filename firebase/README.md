# Firebase

Shared, live state lives in a Firebase Realtime Database: project `christmas-cocktails-b4dc1`,
database `https://christmas-cocktails-b4dc1-default-rtdb.europe-west1.firebasedatabase.app`
(Belgium), on the free Spark plan with no billing.

## What's stored

Everything is under `/public`:

| Path | Value | Meaning |
|---|---|---|
| `levels/<bottle>` | a level, e.g. `"half"` | Overrides the level in `site/data/inventory.yaml`. `<bottle>` is the bottle's name, lower-case and hyphenated (`itemId` in `site/logic.js`). |
| `stars/<drink>/<uid>` | `true` | A like: one per person per drink. Called `stars` because they were stars at first; the name was kept so no likes were lost. |
| `extra/<key>` | a name to show, or `{name, note, alcohol, use, photo}` | The shopping list. `<key>` is an ingredient ID, `bottle-<bottle>` for a bottle with no ingredient, or `own-<name>-<random>` for something added by hand. |
| `ticks/<key>` | `true` | Ticked on the shopping list. |
| `items/own-<name>-<random>` | `{name, section, use, alcohol, note, abv, size_ml, photo}` | Things added to the bar in the app. `section` is a category in `inventory.yaml` (or "Other things"); `use` an ingredient ID; `photo` the photo's version. Their level is in `levels/<id>` like any bottle. |
| `edits/<bottle>` | the same as `items`, or `{removed: true}` | A bottle from `inventory.yaml` changed in the app (its details replace the file's) or taken out of the bar. `<bottle>` is its name in the file, lower-case and hyphenated, so a rename in the app keeps its level. Deleting the entry puts the file's version back. |

Photos are at `/photos/<id>` (the same ID as the list entry or bar item), **outside** `/public`, so
the stream every visitor opens stays small. Each is a data URL, shrunk on the phone to about 360px
tall (WebP, or JPEG on Safari), with no EXIF; the rules cap them at 200,000 characters. The app
fetches one when it's first shown and keeps it in `localStorage`. There's no Firebase Storage: it
needs a paid plan.

## Who can do what

`database.rules.json`: anyone can read `/public` and `/photos`. Writing needs a signed-in Google
account with a verified email (any Google account), and each value is validated. A person can only
add or remove their own likes. Anyone signed in can change or remove anything in the bar, and anything added in the app.

The rules are not deployed automatically. To change them, paste `database.rules.json` into the
Firebase console → Realtime Database → Rules → Publish.

## How the app talks to it

`site/live.js`. Reading uses the database's REST streaming API (`EventSource` on `/public.json`),
so no Firebase code is loaded for people who only look. Sign-in loads the Firebase JS SDK
(v13.5.1) from `www.gstatic.com` on demand and uses Google sign-in in a popup. Writes go through
the REST API with the user's ID token. The last data seen is kept in `localStorage` for offline use.

The page's Content-Security-Policy (`site/index.html`) allows exactly these Google and Firebase
hosts. Adding another Firebase service means adding its host there too.

Authentication → Settings → Authorized domains must include `dansquid.github.io` (and `localhost`,
which is there by default).

## The API key

The `apiKey` in `site/live.js` is a public identifier, not a password: every visitor's browser
needs it. GitHub's secret scanning flags it; close that alert as "won't fix". To stop it being
used from other websites, restrict it in Google Cloud console → APIs & Services → Credentials →
"Browser key (auto created by Firebase)" → Websites: `https://dansquid.github.io/*`,
`https://christmas-cocktails-b4dc1.firebaseapp.com/*` and `http://localhost:8321/*`.
