# Firebase

Stock levels and shopping ticks are shared through a Firebase Realtime Database
(project `christmas-cocktails-b4dc1`). Anyone can read them; only the Google accounts
listed in the rules can change them.

The real rules contain those email addresses, so they are not kept here. To change who
can edit, take `database.rules.template.json`, replace `EDITORS` with a list like
`auth.token.email === 'someone@gmail.com' || auth.token.email === 'someone.else@gmail.com'`,
and paste it into Firebase console → Realtime Database → Rules → Publish.

Levels set in the app win over the levels in `site/data/inventory.yaml`. Each bottle is
keyed by its name, so renaming a bottle in the stock file loses its level from the app.
