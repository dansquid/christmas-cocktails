# Christmas Cocktails

A small phone app showing which cocktails we can make, how to make them, and what to buy.

**Live:** https://dansquid.github.io/christmas-cocktails/

## Updating it

Everything lives in `site/data/`. Edit a file on GitHub and commit. The site updates a minute or two later, and a file with a mistake in it won't go live.

- `inventory.yaml`: what we have. Run out of something? Set its `level` to `out`. Bought it? Set it to `full`.
- `recipes.yaml`: the cocktails.
- `ingredients.yaml`: the list of ingredients that the other two refer to.

The shopping list is worked out from the recipes and the inventory, so there's nothing to edit.

## Running it locally

    npm start        # http://localhost:8321
    npm run check    # look for mistakes in the data
    npm test

There is no build step and nothing to install.

## Credits

Bottle photos are from Wikimedia Commons under the licences listed in `site/data/credits.yaml`. Recipe sources are linked from each recipe.
