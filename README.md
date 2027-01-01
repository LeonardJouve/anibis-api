<h1 align="center">Welcome to anibis-api 👋</h1>
<p align="center">
  <a href="https://www.npmjs.com/package/@leonardjouve/anibis-api" target="_blank">
    <img alt="Version" src="https://img.shields.io/npm/v/@leonardjouve/anibis-api.svg" />
  </a>
  <a href="https://github.com/LeonardJouve/anibis-api/blob/main/LICENSE" target="_blank">
    <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" />
  </a>
  <a href="https://github.com/LeonardJouve/anibis-api/actions/workflows/ci.yml" target="_blank">
    <img alt="CI" src="https://github.com/LeonardJouve/anibis-api/actions/workflows/ci.yml/badge.svg" />
  </a>
</p>

> 🌐 Unofficial TypeScript client for the (reverse-engineered) private API of [anibis.ch](https://www.anibis.ch): search & filters, listings, seller profiles, categories, suggestions, live messaging, and Auth0 login.

> ⚠️ **Unofficial and not affiliated with, endorsed by, or sponsored by anibis.ch or Swiss Marketplace Group.** "anibis" is a trademark of its respective owner. Reverse-engineered for interoperability and research only. Respect anibis.ch's terms of service and rate limits — use at your own risk.

> 🍴 Based on [tutti-api](https://github.com/filippofinke/tutti-api) by [Filippo Finke](https://github.com/filippofinke), adapted from tutti.ch to anibis.ch.
## Features

- 🔍 Fluent **search** with filters (category, price, location, intervals, single/multi-select) + cursor pagination
- 📦 **Listings**, seller **profiles**, **categories**, featured categories, search **suggestions**
- 💬 Live **messaging** — conversation & message streams as async iterators (send, read receipts, start a chat)
- 🔐 **Auth0 login** (authorization-code + PKCE) with a swappable captcha provider (manual, or Google Gemini vision)
- 🖼️ Built-in **dependency-free SVG→PNG** engine (renders the login captcha for OCR)
- 💾 Pluggable **session persistence** (in-memory / file / your own store)
- 🧩 Object-oriented (one instance per account) **one runtime dependency** (impit, for Cloudflare TLS-fingerprint robustness), ESM + CJS + types

## Install

```sh
npm install @leonardjouve/anibis-api
```

Requires Node 18+ (global `fetch`) or a browser.

> ℹ️ **Transport.** On Node the client routes API requests through
> [impit](https://npm.im/impit) (a real Chrome TLS fingerprint). anibis works
> with Node's built-in `fetch` today, but its sibling tutti.ch is blocked by
> Cloudflare's TLS-fingerprint check; impit keeps both robust and the code
> shared. Inject your own transport via `new TuttiClient({ fetch })`.

> ⚠️ **Browser use is limited** by CORS: the API sends no
> `Access-Control-Allow-Origin` and rejects cross-origin preflights, so a normal
> web page on another origin cannot call it directly (works same-origin, via a
> proxy you control, or from an extension with host permissions). In a browser
> the native `fetch` is used; impit is a lazy, Node-only import.

## Usage

```ts
import { TuttiClient } from "@leonardjouve/anibis-api";

const client = new TuttiClient(); // anonymous; random device hash

// Fluent search with filters
const result = await client
  .search("ledersofa")
  .category("furniture")
  .price({ min: 100, max: 5000 }) // or .freeOnly()
  .location(locality) // from client.localities.search()
  .select("companyAd", "private") // generic single-select
  .multiSelect("language", ["de"]) // generic multi-select
  .interval("year", { min: 2015 }) // generic numeric range
  .sort("timestamp", "desc")
  .fetch();

result.totalCount; // number
result.listings; // Listing[] (this page)
result.availableFilters; // filter names/options for this category
await result.next(); // next page (or null)
for await (const l of result.paginate()) {
  /* every listing across pages */
}

// Listing detail + locality autocomplete + token browse
const listing = await client.listings.get("81078697");
const locs = await client.localities.search("zür");
const page = await client.browse(searchToken).fetch();

// Filters for a category without fetching a listings page
const { filters } = await client.search().category("cars").updateFilters();

// Categories, featured, seller profiles, autocomplete
await client.categories.tree();
await client.categories.featured();
await client.profiles.get(publicAccountID);
await client.profiles.listings(publicAccountID, { offset: 0, size: 30 });
await client.suggestions.search("sof");
```

### Authentication

anibis uses Auth0, then exchanges the JWT for a **session token** sent as `X-Tutti-Auth` (~1-year validity).

```ts
import { LLMCaptchaProvider, ManualCaptchaProvider, Session } from "@leonardjouve/anibis-api";

// Full login. The Auth0 page has a captcha, solved by a swappable provider:
//   ManualCaptchaProvider (default) — saves the image, you type the text
//   LLMCaptchaProvider — Google Gemini vision (needs GEMINI_API_KEY)
await client.account.login({ username, password, captcha: new LLMCaptchaProvider() });

// Or bring your own token / Auth0 access token:
client.account.useToken("mc1x…");
await client.account.authenticateJWT(auth0AccessToken);
```

### Session persistence

`Session.toJSON()/fromJSON()` give a plain snapshot; a **`SessionStore`** persists it under a key. Providers are interchangeable — `InMemorySessionStore` and `FileSessionStore` ship; add Redis/DB by implementing `save / load / delete / keys`.

```ts
import { FileSessionStore, Session, TuttiClient } from "@leonardjouve/anibis-api";

const store = new FileSessionStore("./sessions");
await store.save("alice", client.session.toJSON());

const snap = await store.load("alice"); // restore later, no re-login
const restored = new TuttiClient({ session: snap ? Session.fromJSON(snap) : undefined });
```

### Messaging

Live chat is streamed as NDJSON over a long-lived request, exposed as **async iterators** (backlog first, then live). Requires an authenticated session.

```ts
const ac = new AbortController();
for await (const m of client.messaging.streamMessages(convId, { signal: ac.signal })) {
  const mine = m.senderPublicAccountId === client.session.auth?.accountId;
  console.log(mine ? "→" : "←", m.content.text);
}
// ac.abort() to stop

await client.messaging.send(convId, "Hello!");
await client.messaging.markRead(convId, offset);
await client.messaging.reply({ itemId, name, email, body }); // start a chat from a listing
```

## Demos

Store a session once; every demo loads it from `./.tutti-sessions` (gitignored):

```sh
# 1) store a session (token fast-path, or full login)
TUTTI_TOKEN=<X-Tutti-Auth> npm run demo:session
#   or: GEMINI_API_KEY=… TUTTI_USER=… TUTTI_PASS=… npm run demo:session

# 2) the rest load it (anonymous fallback if none)
npm run demo            # search "ubiquiti" + pagination
npm run demo:queries    # categories, featured, suggestions, updateFilters, profiles
npm run demo:messages   # live conversation + message streams (needs auth)
```

## Scripts

```sh
npm run build       # bundle ESM + CJS + .d.ts into dist/
npm run typecheck   # tsc --noEmit
npm run check       # Biome lint + format (write)
npm run docs        # generate API docs (TypeDoc) into docs/
```

## Caveats

- **Most filter element shapes are inferred** — captured requests only ever sent empty constraint arrays. Keyword search is unaffected; verify `location`/`interval` payloads against live traffic. The `price` shape is now verified against the app's `ListingPriceConstraint` input adapter: `freeOnly` is a **required** non-null Boolean (defaulted to `false` by `.price()`), `min`/`max` are optional.
- **Login captcha is interactive by default** — the minted session token is long-lived (~1yr), so you log in rarely; `useToken()` skips it. `auth.anibis.ch` is behind Cloudflare.
- **Default headers** mirror a captured Android client; override via `new TuttiClient({ app: { … } })`.

## Author

👤 **Léonard Jouve** ([@LeonardJouve](https://github.com/LeonardJouve))

Original [tutti-api](https://github.com/filippofinke/tutti-api) by **Filippo Finke** ([@filippofinke](https://github.com/filippofinke)).

## 🤝 Contributing

Contributions, issues and feature requests are welcome!<br />
Feel free to check the [issues page](https://github.com/LeonardJouve/anibis-api/issues). Commits follow [Conventional Commits](https://www.conventionalcommits.org/); pushing a version tag (`npm version <patch|minor|major> && git push --follow-tags`) publishes to npm.

## Show your support

Give a ⭐️ if this project helped you!

## 📝 License

Copyright © 2026 [Filippo Finke](https://github.com/filippofinke).<br />
This project is [MIT](./LICENSE) licensed.

***

_Reverse-engineered for educational purposes — not affiliated with anibis.ch._
