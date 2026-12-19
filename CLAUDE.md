# Christmas Cocktails: notes for Claude

A family home-bar app: cocktails we can make, recipes, what's in the bar, a shared shopping list.
Live at https://dansquid.github.io/christmas-cocktails/ (GitHub Pages, public repo
`dansquid/christmas-cocktails`). Read `README.md` (what it does, data files) and
`firebase/README.md` (shared state) first. Private, local-only notes are in `notes/` (git-ignored):
read `notes/session-notes.md` at the start of a session.

## How it's built

- Static site in `site/`, no build step: plain HTML, CSS and ES modules. Hash routing
  (`#/`, `#/drink/<id>`, `#/shopping`, `#/shopping/next`, `#/bar`, `#/credits`). Vendored `site/vendor/js-yaml.mjs`
  and the Fraunces font. PWA manifest and a network-first service worker (`site/sw.js`).
- `site/app.js`: all the screens and event handling. `site/add.js`: the "Add something" form
  (add to the bar or the list, edit, Got it). `site/logic.js`: pure functions (stock,
  availability, filters, likes, shopping list, data validation): the testable part.
  `site/art.js`: drawn glasses (rocks, martini, coupe, highball, flute, wine, mug, shot), bottles,
  jars and fruit for anything without a photo. `site/live.js`: Firebase (see `firebase/README.md`).
- Data: `site/data/{recipes,ingredients,inventory,credits}.yaml`. Live overrides in Firebase:
  levels, likes (stored as `stars`), shopping list (`extra`), ticks, things added in the app (`items`),
  changes to the file's bottles (`edits`), and photos (`/photos`, outside `/public`).
- Deploy: `.github/workflows/deploy.yml` runs `npm run check && npm test`, then deploys `site/` to
  Pages. Build and deploy are separate jobs (see history). A data mistake fails the check and
  doesn't go live.

## Rules of thumb

- After changing data: `npm run check` and `npm test`. Bump `CACHE` in `site/sw.js` when changing
  app files, so phones pick up the new version.
- YAML flow maps: quote any `label:` or `text:` containing a comma. Unquoted, the comma silently
  splits the value into a stray key. `npm run check` now catches this.
- Every new ingredient ID needs an entry in `ingredients.yaml` with `name`, `shop: buy|cupboard`,
  and `alcohol: true` if alcoholic (drives the two ingredient filters). `proper: true` keeps the
  capital mid-sentence.
- Recipes need a `collection` (see `COLLECTIONS` in `site/logic.js`; `iba` and `ours` are the core)
  and a real `source` URL. IBA drinks use their `iba-world.com/iba-cocktail/<slug>/` page.
  Two alcohol-free drinks (Rhubarb & Ginger Fizz, Passion Fruit Cooler) are our own, untested.
- Bottle pictures: `site/img/bottles/<name>.webp`, about 480px tall, no EXIF. The owner prefers a
  real picture for every bottle: online product shots of the exact same bottle first, own photos
  if none exists. No credits needed. The service worker caches every `image:` named in the stock
  file for offline use.
- Read bottle levels pessimistically. A low bottle of something a drink needs should be topped up
  so we can serve three or four.
- Commit messages in British English, ending with the Co-Authored-By line the session gives.
  Customer-style US-English rules from other projects don't apply here.
- Testing: unit tests in `scripts/logic.test.mjs`. Browser tests were run with `playwright-core`
  driving `/usr/bin/google-chrome` at 390×844. The scripts are in `notes/test-scripts/`. Signing in
  can't be automated; the signed-in screens were checked by setting `live.user` from the page.

## History: what happened and why

- **Stage 1:** stock taken from photos of the bar, then bottle-by-bottle photos with a finger at the
  level. Recipes picked; the Toronto and Rhubarb Negroni measures were corrected against Difford's
  after earlier search-summary figures were wrong.
- **First deploy failed:** `node --test scripts/` isn't accepted by newer Node; the test file is now
  named explicitly.
- **Pages deploy kept failing with "No artifacts named github-pages":** upgrading the actions
  (checkout v7, upload-pages-artifact v5, deploy-pages v5) didn't fix it; splitting build and deploy
  into two jobs did.
- **Pictures:** Wikimedia photos first, then crops of our own photos, then (owner's preference)
  online product shots of the same bottles. The pastis has no match online, so it keeps our photo.
  The Luxardo cherries are our own photo.
- **Levels:** `unopened` added for sealed bottles. Ten-bar gauge beside each picture.
- **Sharing:** moved from per-phone ticks to Firebase (chosen over DynamoDB plus Lambda, and over
  committing to GitHub). Google sign-in; first limited to listed emails, then opened to any Google
  account (owner's call: low stakes).
- **GitHub secret-scanning alert** for the Firebase `apiKey`: expected and harmless; see
  `firebase/README.md`.
- **131 drinks:** the IBA list (Unforgettables, Contemporary Classics, New Era) plus 25 for our
  bar, written by helper agents against `notes/test-scripts/recipe-spec.md` and merged by
  `notes/test-scripts/merge.py`. Some IBA ingredients are mapped to what we'd buy (brandy →
  armagnac, curaçao → triple sec, Pernod → pastis), with the
  label saying what IBA asks for.
- **Stars and shopping list:** stars are per person (no built-in house stars), so all can be
  undone. The shopping list holds only what someone added; what liked drinks need is shown as
  suggestions.
- **Stars became likes** (19 December 2026): people read the stars as a rating. Now a 👍 with a
  count, and "You and 2 others like this" on a drink's page. The database path is still `stars`,
  so no likes were lost and the rules didn't change.
- **Save errors** show on the page where they happened and clear when you move to another page.
- **Add something** (17 December 2026): one form for adding anything to the bar or the list, with a
  photo shrunk on the phone and stored as a data URL in the database (Firebase Storage needs a paid
  plan). Anyone signed in can edit or remove. Kept out on purpose: a script copying hand-added
  things into `inventory.yaml`. Browser test with Firebase faked: `notes/test-scripts/add-test.mjs`.
- **Bar rearranged** (19 December 2026): "Fresh, fizz and basics" mixed Prosecco with salt, so the bar
  now runs Spirits → Liqueurs → Aperitivi and amari → Vermouth → Wine, fizz and sangria → Bitters →
  Alcohol-free → Mixers → Fresh fruit and veg → Garnishes → Kitchen cupboard (always last, with
  Other things just above). Old section names saved in Firebase are mapped (`currentSection`).
  Every bottle is now editable in the app, the file's ones through `edits` overrides (owner asked:
  this reverses the earlier "kept out"). Section buttons at the top of Our bar. The shopping list
  and suggestions are split alcoholic / non-alcoholic, cupboard things last.
- **Rums** (19 December 2026): five overlapping kinds confused people (plain "Rum" meant gold; gold and
  aged are the same shelf). Now white, gold (aged and amber included), dark, spiced, plus coconut and
  agricole. Where it hardly matters (Zombie, Mai Tai, tiki drinks) a line takes gold or dark rum;
  Dark 'n' Stormy stays dark only, and spiced rum never stands in. "We still need" lists each thing once.
- **Collections, 353 drinks** (19 December 2026): owner asked for many more drinks, sorted by origin or
  source rather than spirit. Core = `iba` (102) and `ours` (29, picked for our bar). Added 222 by eight
  helper agents against `notes/test-scripts/recipe-spec-2.md`, merged by `merge2.py`: golden-age 36,
  prohibition 38, tiki 25, modern 35, christmas 23, aperitivo 25, party 25, mocktails 15. 211 cite
  Difford's. A few mocktails cite weaker sites (a calorie site, a drinks blog, Wikipedia): worth
  replacing if better ones turn up. Batch drinks are scaled to one serving. Water and hot water count
  as always in stock. The home filter "Which drinks" opens on Core.
