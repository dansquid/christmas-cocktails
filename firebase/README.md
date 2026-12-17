# Firebase

Stock levels and shopping ticks are shared through a Firebase Realtime Database
(project `christmas-cocktails-b4dc1`). Stars and hand-added shopping items live there too. Anyone can read them, and anyone signed in with
a Google account can change them. The rules only allow a known level for a bottle and a
tick for an ingredient, so the worst a stranger could do is change those.

The rules are in `database.rules.json`. To change them, paste the file into Firebase
console → Realtime Database → Rules, then Publish.

Levels set in the app win over the levels in `site/data/inventory.yaml`. Each bottle is
keyed by its name, so renaming a bottle in the stock file loses its level from the app.
