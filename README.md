# Christmas Cocktails

A small phone app for the family: which cocktails we can make, how to make them, what's in the bar, and what to buy.

**Live:** https://dansquid.github.io/christmas-cocktails/

## What's in it

- **Cocktails:** 353 drinks in ten collections. The core is the IBA official list (102) and what we picked for our bar (29). The rest: Golden Age classics, Prohibition and Savoy era, Tiki and tropical, Modern classics, Christmas and winter warmers, Spritzes and aperitivo, 80s and 90s party drinks, and Mocktails. Filter by collection (core, all, or one), by likes, by whether we can make it (can make, missing 1, missing 2+), by name, and by ingredient (a drink must contain every ingredient picked). It opens on liked core drinks we can make.
- **A drink's page:** ingredients scaled for 1, 2 or 4 drinks, which bottle to use, the method, a 👍 Like button and who likes it, and buttons to add what's missing, or any single ingredient, to the shopping list.
- **Shopping:** what someone has added, split into alcoholic and non-alcoholic, with a tick box and a remove button for each. Cupboard things (sugar, salt) come last, tagged "Check the cupboard first". Below it, suggestions, split the same way: what the liked drinks need or are running low on. **Got it** on any item either marks the bottle we already have as full again, or puts it in the bar as something new, and takes it off the list.
- **What to buy next** (linked from the bottom of Shopping): every ingredient we don't have, by how many more drinks it would let us make on its own, with the drinks named (liked ones first) and how many others it's part of. Filter to alcoholic or not.
- **Our bar:** every bottle with a picture and a ten-bar level gauge, in sections from spirits down to the kitchen cupboard, with a row of section buttons at the top to jump to one. Signed in, you can change a level, add a bottle to the shopping list, or **Edit** anything: name, photo, which section it's in, what it counts as, and so on, or take it out of the bar. Bottles from the file that were taken out are listed at the bottom with "Put it back".
- **Add something:** signed in, add anything to the bar or the shopping list from the app: a name, a photo, where it goes in the bar, alcoholic or not, what it counts as for recipes (so a new bottle of sloe gin counts as gin), how much is left, ABV, size and a note. Anyone signed in can change or remove what's been added.

## Two kinds of data

**Shared and live (Firebase):** stock levels, likes, the shopping list and ticks, things added in the app (with their photos), and changes made in the app to the file's bottles. Anyone can view; changing anything needs a Google sign-in (any Google account). Changes show on every phone within a second or two. See `firebase/README.md`.

**In this repo (`site/data/`):** edit on GitHub and commit. The site updates a minute or two later, and a file with a mistake in it won't go live.

- `recipes.yaml`: the cocktails. Each has a `collection` (the list is `COLLECTIONS` in `site/logic.js`) and a `source` link.
- `ingredients.yaml`: every ingredient a recipe or bottle can refer to. `alcohol: true` puts it under the spirits filter; `shop: cupboard` puts it at the bottom of the shopping list, tagged "Check the cupboard first".
- `inventory.yaml`: the bottles we own, by section, with names, pictures and starting levels. Levels and edits made in the app win over what's here. Add new bottles here, or in the app. A bottle's level and edits in the app are keyed by its name in this file, so renaming a bottle here loses them (renaming it in the app is fine). "Kitchen cupboard" is always shown last, with "Other things" (anything in a section the file doesn't have) just above it.
- `credits.yaml`: credits for any picture that needs one (none at the moment).

Bottle pictures go in `site/img/bottles/` as `.webp`, about 480 pixels tall. Point at one with `image: name` (without `.webp`) in `inventory.yaml`. Remove the location data from your own photos first.

## Levels

`unopened | full | most | half | low | nearly_empty | unknown | out`. `unknown` means we have it but haven't checked. `out` hides it from Our bar (unless you're signed in) and counts as missing. Anything a liked drink needs where every bottle is `low` or `nearly_empty` is suggested as a top-up, so there's enough for three or four drinks.

## Running it locally

    npm start        # http://localhost:8321
    npm run check    # look for mistakes in the data
    npm test         # unit tests for the stock, filter and shopping logic

There is no build step and nothing to install. Sign-in works locally on `localhost`.

## Credits

Bottle pictures are mostly product pictures from shop websites; the pastis and the cherries are our own photos. Recipes link to their sources (mostly the IBA and Difford's Guide).
