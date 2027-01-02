# Keepsake

A private place to keep what catches your eye and what you already have, so you can be more deliberate about what you buy. Saving something here isn't a plan to buy it. Made for a phone. It installs as an Android app from Chrome and works offline.

- **Finds** are things that caught your eye: a specific product with shops and prices in AUD, or a **placeholder** like "water filter" for when you don't know which one yet.
- **Shortlists** compare options for one thing. Make one from the Finds page and tick the finds that belong on it, or add an option to a placeholder. Choose one, bought or not, and the shortlist folds into it; **Keep looking** opens it again. You can also put something on a shortlist, or start a new one, while you're saving it or from its own page.
- **Notes** are for why something caught your eye. They show in the list, beside how long ago you saved it.
- **Reviews and links** on anything's page keep YouTube videos and articles worth coming back to. Paste a link; a video brings its own picture, title and channel. There are links to search YouTube and Google for reviews, and a button beside every name and shop to copy it.
- **Kits** are trays of things that go together, like backpacking or car camping. What you have is filled in, what's missing is outlined with what it would cost. One thing can be in any number of kits, and getting it fills its place in all of them. A shortlist holds one place in a kit, and whichever option you choose stands in it. A find that joins a shortlist hands over its place.
- **Owned** is everything you've got, plus anything you add as already yours.
- When you save something, Keepsake says if you already have one like it.
- **Decided against** is everything you chose not to get, with your reason if you gave one. It keeps its notes and prices, and Keepsake reminds you if you save it again. It's listed at the bottom of Finds. **Remove**, on the other hand, deletes something for good.

**Where your data lives:** in this browser on this device (IndexedDB). There's no server and no account. That makes it free to host on GitHub Pages, but it also means:

- nothing syncs between devices or people;
- if Chrome's data for the site is cleared, your wishlist goes with it. [Back up to Google Drive](#back-up-to-google-drive) does it for you, or use **Settings → Back up now** now and then and keep the file somewhere safe. The app reminds you after 30 days.

## Put it online (GitHub Pages)

1. On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/pages.yml` builds the app and publishes it to `https://<your-username>.github.io/keepsake/`.

Every later push to `main` updates the site. An installed app picks up the new version the next time it's opened, and shows a **Reload** prompt.

## Install on Android

Open the site in Chrome, then use **⋮ → Add to Home screen → Install**. Once it's installed:

- it opens full screen from its own icon, and works offline;
- **Keepsake shows up in the Share menu.** Share a product page from Chrome or a shop's app to save it straight into your wishlist.

## Back up to Google Drive

Optional. With this, Keepsake saves a copy to your own Drive about ten seconds after you change something, or when you leave the app. It goes in a folder called **Keepsake backups**, one file a day for each phone, and the newest 30 are kept.

Signing in to Google from a page like this only lasts an hour and then needs another tap, so it can't run by itself. Instead, a small script in your own Google account takes the file. It takes about five minutes and is easiest on a computer:

1. Open [script.google.com](https://script.google.com), signed in to the account whose Drive you want, and choose **New project**.
2. Replace everything in the editor with the contents of [`drive/backup-script.js`](drive/backup-script.js), and save.
3. Choose **Deploy → New deployment**. Select the type **Web app**, set **Execute as** to **Me** and **Who has access** to **Anyone**, and deploy.
4. Google asks you to authorise it, and warns that it hasn't verified the app. That's because you wrote it a minute ago: choose **Advanced**, then **Go to…**, then **Allow**.
5. Copy the **Web app** address, which ends in `/exec`, and get it to your phone. In Keepsake, open **Settings**, paste it under **Back up to Google Drive**, and choose **Turn on**. It makes the first backup straight away.

Treat the address like a password. "Anyone" means it needs no sign-in, so whoever has it could add files to that one folder, though they couldn't read anything. Google's permission covers your whole Drive because it has no smaller one for scripts like this; the script only touches its own folder, and only you can change it. If the address gets out, archive the deployment and make a new one.

If backups stop working for two days, Finds says so.

## Move to another phone

1. On the old phone, open **Settings** (top right of Finds) and choose **Back up now**. You get a `keepsake-….json` file.
2. On the new one, open **Settings → Restore** and choose that file. Android's file picker can open it straight from Google Drive.

Backups from version 1 restore too. Restoring checks the whole file first, then **replaces** everything on the device, so nothing is half-imported. Don't commit backups to this repository: it's public.

## Automatic import

Optional. Without this, a pasted or shared link is saved with the shop's name and a product name guessed from the address, and you type the price. With it, Keepsake reads the name, photo and price from the shop's page, and reads the price again once a day when you open the app. Every price is shown beside the lowest one seen.

Finds mentions sales in two sizes, and would rather mention a poor one than miss a good one:

- **A small banner** for any clear fall in price, at least 5% (and $2), from the day after you save something.
- **A larger one** when it's rare for that thing: at least 10% (and $5) below its usual price, and that low for no more than a quarter of the time. Saying what's usual takes four weeks of prices.

Either goes once the sale is over, after four weeks at the new price, or when you dismiss it. It's back if the price clearly drops further. Shops' own "was" prices are ignored.

A browser can't read another website's pages itself, so this uses a tiny relay you run on Cloudflare's free plan. It takes about five minutes:

1. Create a free account at dash.cloudflare.com. Open **Workers & Pages → Create → Create Worker** (start from "Hello World"), name it e.g. `keepsake-import`, and deploy it.
2. Choose **Edit code**, replace everything with the contents of [`worker/import-relay.js`](worker/import-relay.js), and deploy.
3. In the Worker's **Settings → Variables and Secrets**, add:
   - `KEEPSAKE_KEY`, type **Secret**: a long random string. Generate one in a password manager.
   - `ALLOWED_ORIGIN`, type **Text**: `https://<your-username>.github.io`
4. In Keepsake, open **Settings**, enter the Worker's address (`https://keepsake-import.<your-subdomain>.workers.dev`) and the key, then choose **Save**. It checks your saved links straight away.

The key stays on your phone and in the Worker, never in this repository. Some shops block automated reads, and their prices still need typing in. Those get a small flag beside the price, which turns amber once the price is over a week old. The thing's own page says which shop it is and why. After looking, choose **Update** and save, even if the price is the same. A price that comes back in another currency, or at less than a quarter or more than four times the last one, is treated as a misread and isn't recorded.

## Good to know

- **github.io is one website for all your projects.** Every GitHub Pages project under your username shares the origin `https://<your-username>.github.io`, so they share browser storage. Clearing site data for one clears Keepsake too, and your other Pages projects could read Keepsake's data. If you'd like it separated, give Keepsake its own custom domain in **Settings → Pages**. Note that a new domain is a new origin with empty storage: export first, then restore there.
- Exchange rates come from [Frankfurter](https://frankfurter.dev) and are cached for offline use. Each saved price keeps the rate used at the time.
- Product photos load from the shops' own servers, so they don't show while you're offline. A drawing stands in for them. Pictures and titles of saved videos come straight from YouTube. An article's title is read through your relay, or guessed from its address without one.

## Drawings

Everything gets a drawing picked from its name: "Jetboil" gets a stove, "Dry bag, 20 L" a dry bag. Unless you choose otherwise, lists show the shop's photo when there is one and kits show the drawing. Tap the picture on anything to use the photo or a drawing everywhere, or change the colour; **Select** does it for several at once, and **Picture** does it while you're saving something. The drawings are all in [`lib/pictures.ts`](lib/pictures.ts), one line each: a colour, the words it answers to, and a 64 × 64 SVG where `@c` is the colour and `@d` a darker shade of it. Add a line and it's in the app.

## Develop

Needs Node.js 22.18 or newer.

```sh
npm install
npm run dev            # http://localhost:5173
npm run build          # outputs dist/ (what Pages serves)
npm test               # the logic: kits, prices, backups, reading shop pages
npm run test:browser   # the built app in a phone-sized Chromium; needs Playwright
```

- `app/` has the screens, `app/sheets/` what slides up over them, and `app/state.tsx` ties them to storage.
- `lib/store.ts` saves to the phone. `lib/things.ts` works out everything the screens show from what's saved. `lib/actions.ts` is what each tap changes.
- `lib/graph.ts` works out the price graph, which opens on the lowest price and when it was; touch it to read any other time. It also says how much of the time a thing has been at its current price or lower, because a "sale" that's on half the time is just the price.
- `lib/sales.ts` decides which sales Finds mentions, and how sure to sound. The limits are at the top.
- `lib/importer.ts` reads shop pages and `lib/check.ts` re-checks prices, both through `worker/import-relay.js`.
- A shortlist is stored as a `project`, its name before the app called it that, so older backups still restore.
- `lib/backups.ts` and `app/drive.ts` back up to Google Drive, through `drive/backup-script.js`.
- `lib/links.ts` tidies saved links and finds their titles.
- `service-worker.js` is the offline cache; the build adds the file list.

Fonts are [Gelasio](https://github.com/SorkinType/Gelasio) and [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), under the SIL Open Font License (`public/fonts/`).
