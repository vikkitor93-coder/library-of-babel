# Servers

Two small Cloudflare Workers. Cloudflare builds them from this repository (Workers Builds); GitHub Actions is not used.

- `share/` : babel-share, keeps long share codes, the gallery and the books that visitors send in (`/f`), and fetches real books for the game from free sources (`/b/...`, see "real books" in worker.js). Needs the KV namespace `babel_shares` and the secret `OWNER_KEY` (set in the dashboard).
- `live/` : babel-live, the live lobby (Durable Object).

The store's status page is `/`, the owner page is `/owner`.
