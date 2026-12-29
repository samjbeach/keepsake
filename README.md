# Keepsake

A private wishlist that runs entirely in your browser: save finds, compare shops and prices in AUD, group options into projects, and archive what you've bought. It installs as an Android app from Chrome and works offline.

**Where your data lives:** in this browser on this device (IndexedDB). There's no server and no account. That makes it free to host on GitHub Pages, but it also means:

- nothing syncs between devices or people;
- if Chrome's data for the site is cleared, your wishlist goes with it. Use **Backup & settings → Export backup** now and then, and keep the file somewhere safe such as Google Drive. The app reminds you after 30 days.

## Put it online (GitHub Pages)

1. On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/pages.yml` builds the app and publishes it to `https://<your-username>.github.io/keepsake/`.

Every later push to `main` updates the site. An installed app picks up the new version the next time it's opened, and shows a **Reload** prompt.

## Install on Android

Open the site in Chrome, then use **⋮ → Add to Home screen → Install**. Once it's installed:

- it opens full screen from its own icon, and works offline;
- **Keepsake shows up in the Share menu.** Share a product page from Chrome or a shop's app to save it straight into your wishlist.

## Move your existing wishlist

1. In your old Keepsake, choose **Export backup**. You get a `keepsake-….json` file.
2. In the new Keepsake on your phone, open **Backup & settings → Restore from backup…** and choose that file.

Restoring checks the whole file first, then **replaces** everything on the device, so nothing is half-imported. Restore on the device you'll actually use: data restored on a laptop stays on the laptop. Don't commit backups to this repository: it's public.

## Optional: fill in details automatically from a link

Without this, pasting or sharing a link saves it with the shop name, and you type in the product name and price. With it, Keepsake reads the name, image and price from the shop page for you, as the original hosted version did.

A browser can't read another website's pages itself, so this uses a tiny relay you run on Cloudflare's free plan. It takes about five minutes:

1. Create a free account at dash.cloudflare.com. Open **Workers & Pages → Create → Create Worker** (start from "Hello World"), name it e.g. `keepsake-import`, and deploy it.
2. Choose **Edit code**, replace everything with the contents of [`worker/import-relay.js`](worker/import-relay.js), and deploy.
3. In the Worker's **Settings → Variables and Secrets**, add:
   - `KEEPSAKE_KEY`, type **Secret**: a long random string. Generate one in a password manager.
   - `ALLOWED_ORIGIN`, type **Text**: `https://<your-username>.github.io`
4. In Keepsake, open **Backup & settings**, enter the Worker's address (`https://keepsake-import.<your-subdomain>.workers.dev`) and the key, then choose **Save**.

The key stays on your phone and in the Worker, never in this repository. Shops that block automated reads still need manual entry.

## Good to know

- **github.io is one website for all your projects.** Every GitHub Pages project under your username shares the origin `https://<your-username>.github.io`, so they share browser storage. Clearing site data for one clears Keepsake too, and your other Pages projects could read Keepsake's data. If you'd like it separated, give Keepsake its own custom domain in **Settings → Pages**. Note that a new domain is a new origin with empty storage: export first, then restore there.
- Exchange rates come from [Frankfurter](https://frankfurter.dev) and are cached for offline use. Each saved price keeps the rate used at the time.
- Product images load from the shops' own servers, so they don't show while you're offline.

## Develop

Needs Node.js 22 or newer.

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs dist/ (what Pages serves)
npm test         # checks how the importer reads shop prices
```

Code layout: `app/page.tsx` is the main screen; `lib/store.ts` is on-device storage; `lib/importer.ts` parses shop pages; `service-worker.js` is the offline cache (the build adds the file list); `worker/` holds the optional relay.

Third-party license notices are in `vendor/`.
