# The Ekwenuya Family Draw Secret Santa — Cloudflare version

Live at **https://secret-santa.exi-cutz.workers.dev** (free tier).

A port of the original Hatch-space build (`~/workspace/ts-spaces/secret-santa/`)
to plain Cloudflare primitives — the Hatch SDK calls are gone:

- **Worker** (`src/worker.ts`) — one `fetch` handler. `POST /api`
  with `{action, args}` runs the draw/wishlist actions (same names as
  the original). Static files come from the Static Assets binding.
- **D1** (`schema.sql`) — SQLite database `secret-santa`
  (id `abdebaff-a2cd-44d0-a7c7-beadcf62c8c4`) with the same tables as
  the original (`participants`, `assignments`, `wishlist_items`).
  The five family members are seeded by the Worker on first use.
- **Static Assets** — the built site (`dist/app.js`, `dist/app.css`,
  `dist/index.html`).

## Rules (exactly as the family set them)

- Title inside the site: "The Ekwenuya Family Draw Secret Santa".
- Family, exactly 5: Excel, Emeka, Nonso, Janet, Anu.
- **Wishlist first** (step 1 at top): the draw stays locked until the
  four people in the draw (Excel, Emeka, Nonso, Janet) have added at
  least one gift idea, with a live counter of who's still missing.
  Anu's list never holds the draw up.
- **Anu is not in the draw** (2026-12-10 change): his name stays on
  the site and he can still add gift ideas, but he never draws a name
  and nobody draws him. The site carries a prominent note — "Anu
  isn't part of the draw… instead, everyone gets Anu a gift" — plus
  an "Everyone buys for Anu" panel showing his wishlist to the whole
  family. The draw is a 4-person ring; counts read "of 4".
- The participants table has an `in_draw` column (migration 0004 in
  the artifact; the Worker runs the ALTER TABLE itself on first use,
  and rebuilds any stale 5-person ring before anyone has drawn).
- **One draw only** per person, locked in server-side: once a person
  has drawn, their match can never be redrawn or reshuffled, even
  after refreshing. There is deliberately **no reset action**.
- When someone draws, only they see their match and that person's
  wishlist. No bulk assignment list is ever sent to the client.
- Gift budget: £50 max.
- Prominent note: do not reveal who your Secret Santa is to anyone
  until the gifts are opened on the day.

## What works (verified live on 2026-12-10)

- Site loads with the correct title; app.js/app.css serve 200.
- Fresh state: 5 participants, 0 wishlists, draw locked; a pick
  before wishlists are in is refused.
- After a wishlist for all 5, the draw opens; one draw reveals the
  match + that person's wishlist; a second draw is refused; viewing
  the match again shows the same locked-in match; another person who
  hasn't drawn cannot view anyone's match.
- Test wishlists and test picks were deleted afterwards: the live
  database is back to 5 participants, 0 wishlist items, 0 picks.

## Build & deploy

```sh
npm install
npm run build        # tailwind -> dist/app.css, esbuild -> dist/app.js + dist/worker.js
cp client/index.html dist/index.html
```

The client build must use `--jsx=automatic --format=iife --target=es2019`:
without `--jsx=automatic` esbuild emits bare `React.createElement` calls
with no `React` in scope (the client has no tsconfig), so the app throws
`React is not defined` on first render and the page stays blank — that was
the blank-page bug on 2026-12-10. The IIFE + ES2019 target also keeps the
bundle working in older in-app webviews, and `index.html` ships a static
fallback (title + "Wrapping the boxes…") inside `#root` plus a watchdog
message, so the page can never be a blank black screen.

Deploy is via the Cloudflare API (see `wrangler.toml` for bindings):

1. Create the D1 database and run `schema.sql` against it.
2. Create a Worker Assets upload session with a manifest of
   BLAKE3 hashes (base64 file contents + extension, hex, first
   32 chars) — this is the hash format Wrangler itself uses.
   **The manifest must be keyed by path** (`"/index.html"`,
   `"/app.js"`, `"/app.css"` → `{hash, size}`).
3. Upload each file to `/workers/assets/upload?base64=true` with
   the session JWT as `Authorization: Bearer <jwt>`; the last
   upload returns the completion JWT. **Each multipart part must
   carry the file's own Content-Type** (text/html,
   application/javascript, text/css) — the upload endpoint's spec
   says the part content type "should be included to ensure a
   valid Content-Type header is included in asset responses".
   The 2026-12-10 redeploy uploaded the parts with no content
   type, so Cloudflare stored every asset as `text/plain` and
   phones displayed raw HTML source instead of the page.
4. PUT the Worker script with metadata
   `{ main_module: "worker.js", compatibility_date, bindings: [{ type: "d1", name: "DB", id }],
     assets: { jwt: <completionJwt>, config: {} } }`.
5. Enable the workers.dev subdomain for the script
   (`POST /workers/scripts/secret-santa/subdomain { enabled: true }`).

Belt and braces: `src/worker.ts` also sets the Content-Type
itself for every asset response, by file extension, so serving
stays correct even if the asset store ever records the wrong
type again. After any deploy, verify with `curl -I` that `/`
is `text/html`, `/app.js` is `application/javascript` and
`/app.css` is `text/css` — never trust a 200 alone.

No GitHub push was done for this site — the Secret-Santa repo
access was still being set up when it was deployed.
