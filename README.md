# SheraKoi (সেরা কই?)

"Where's the best?" The best food, hangouts, clothing stores, gadget stores, tour spots and
resorts in Bangladesh, ranked by member reviews and cost.

## Run it

Needs Node.js 22.13 or newer.

    npm install
    npm run dev

Open http://localhost:3000. The database and uploaded photos are kept in `data/`; back that folder up.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests on a temporary database |
| `npm run demo:add` | Adds labelled sample reviews to try the ranking |
| `npm run demo:clear` | Removes the sample reviews. **Do this before launch** |
| `npm run make-admin` | Lists members. Add a member number (`npm run make-admin -- 1`) to let that person hide places and delete any review |

## Emails

The site sends two: a link to confirm a manual sign-up, and a link to reset a password. No profile
exists until the sign-up link is opened, so **manual sign-up needs working email settings**.

Fill in the `SMTP_` lines in `.env` and restart. Any SMTP email service works. With Gmail, turn on
2-Step Verification, create an App Password at https://myaccount.google.com/apppasswords, and use
`smtp.gmail.com`, port 587. Until this is set up, emails are printed in the site's log on your
own computer, and are not sent at all when `NODE_ENV=production`.

## Facebook login

People can use Facebook or sign up with an email and password. The first Facebook login creates the member automatically.

Facebook changes its dashboard often, so labels may differ slightly.

**Test on your own computer**

1. Go to https://developers.facebook.com, log in and choose **My Apps > Create App**.
2. Name it SheraKoi and pick the use case for logging people in with Facebook (Facebook Login).
3. Open **Use cases**, customize the Facebook Login one, and add the `email` permission. `public_profile` is already there.
4. Open **App settings > Basic** and copy the App ID and App Secret into `.env`. Never share the secret or put it in git.
5. Restart the site and choose **Continue with Facebook**. Until the app is published, only people with a role on it (you, and testers you add) can log in.
6. If Facebook says the redirect address is not allowed, add `http://localhost:3000/auth/facebook/callback` in the Facebook Login settings under **Valid OAuth Redirect URIs**.

**Open it to everyone** (needs the site online with https)

1. Set `BASE_URL` and `CONTACT_EMAIL` in `.env` on the server.
2. Add `<BASE_URL>/auth/facebook/callback` to **Valid OAuth Redirect URIs**. It must match exactly.
3. In **App settings > Basic** fill in the app domain, icon and category, the privacy policy address `<BASE_URL>/privacy`, and the data deletion instructions address `<BASE_URL>/data-deletion`.
4. Publish the app. The dashboard shows whether any permission still needs review or business verification.

## Going live for free

| Service | Job | Settings needed |
| --- | --- | --- |
| [Turso](https://turso.tech) | Database | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` |
| [Cloudinary](https://cloudinary.com) | Photos | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| [Brevo](https://www.brevo.com) | Email (free hosts block Gmail's way of sending) | `BREVO_API_KEY`, `MAIL_SENDER` (an address confirmed in Brevo) |
| [Render](https://render.com) | Runs the site | reads `render.yaml` |

1. Create the Turso, Cloudinary and Brevo accounts and put their values in `.env.live` (copy `.env.live.example`).
2. Put the project in a **private** GitHub repository. `.gitignore` leaves out `.env`, `.env.live` and `data/`.
3. In Render choose **New > Blueprint**, pick the repository and type in the values.
4. Add `<site address>/auth/facebook/callback` to the Facebook app, then follow "Open it to everyone" above.
5. On the live site: sign up by email, log in with Facebook, post a review with a photo, restart the service and
   check both are still there. Also check that the server sees each visitor's own address: the login limit
   depends on it (`TRUST_PROXY`).
6. Make yourself admin there: `npm run live -- scripts/make-admin.js`, then again with your number.

The live site has its own database: it starts with the 40 starter places and no members. It refuses to
start, and says why, if a needed setting is missing. On the free plan it sleeps after 15 quiet minutes,
so the next visit is slow. With your own domain, also set `BASE_URL` in Render.

**Backups:** `npm run backup` saves the site on this computer, and `npm run live -- scripts/backup.js` saves the
live one, into `data/backups/`. Backups hold members' emails: keep them private.

`npm test` tests the version on this computer; `npm run test:online` runs the same tests through the Turso connector.

## Languages and pictures

- English is written in the pages as `t('...')`. Its Bangla is in `src/bn.js`, looked up by the exact English text, so when you change an English text, change it there too. `npm test` lists anything missing. The privacy and data deletion pages have their own Bangla copies in `views/bn/`.
- Names and descriptions of the starter places have Bangla in the same file. Reviews and places added by members stay as they were written.
- Until a place has a visitor photo it shows a drawing from `src/art.js`, chosen from the words in "Known for" (biryani, beach, laptop and so on).

## How ranking works

Score = (sum of ratings + 5 × 3.5) ÷ (number of reviews + 5). See `src/places.js`.
"Best value" uses the value for money rating in the same way. "Lowest cost" sorts by price level, then by what reviewers spent.
