# Christmas Cocktails

A small phone app showing which cocktails we can make, how to make them, and what to buy.

**Live:** https://dansquid.github.io/christmas-cocktails/

## Updating it

Everything lives in `site/data/`. Edit a file on GitHub and commit. The site updates a minute or two later, and a file with a mistake in it won't go live.

- `inventory.yaml`: what we have. Stock levels are normally changed in the app instead: sign in with Google on Our bar (see `firebase/README.md`). Add new bottles here.
- `recipes.yaml`: the cocktails.
- `ingredients.yaml`: the list of ingredients that the other two refer to.

The shopping list is worked out from the recipes and the inventory, so there's nothing to edit. Anything a drink needs where every bottle is `low` or `nearly_empty` goes on it as a top-up, so there's enough for three or four drinks.

Bottle photos go in `site/img/bottles/` as `.webp`, about 480 pixels tall. Point at one with `image: name` (without `.webp`) in `inventory.yaml`. Remove the location data from your own photos before adding them.

## Running it locally

    npm start        # http://localhost:8321
    npm run check    # look for mistakes in the data
    npm test

There is no build step and nothing to install.

## Credits

Bottle pictures are mostly from shop websites; the pastis and the cherries are our own. Any photo that needs a credit goes in `site/data/credits.yaml`. Recipe sources are linked from each recipe.
