# Mentoria Hub — Static Landing

The v9 cinematic landing (`index.html`) plus the opportunities page (`opportunities/index.html`).

Both are self-contained: fonts and GSAP load from public CDNs, no build step.

## Deploy to Vercel

1. Push this folder to a GitHub repo.
2. Vercel → "New Project" → import the repo.
3. Vercel auto-detects it as a **static site**. No framework preset needed.
4. Deploy. The landing will be live at `<project>.vercel.app/`.

That's it. No `npm install`, no build, no env vars.

## App link

The navbar points to `http://<host>:3000` by default. To point at a different app URL, drop this in `<head>` of `index.html` BEFORE the navbar `<script>`:

```html
<script>window.MH_APP_URL = "https://app.mentoria.kz";</script>
```

Or set the Vercel env var `MH_APP_URL` if you set up a small rewrite (not needed for static).

## Routes

- `/` → `index.html` (v9 cinematic landing)
- `/opportunities/` → `opportunities/index.html` (opportunities page)
- All "App" links → Next.js app on `MH_APP_URL`

## Files

| Path | Size | Notes |
|---|---|---|
| `index.html` | 549 KB | v9 landing, 20 sections, 57 motion patterns |
| `opportunities/index.html` | 117 KB | Opportunities table + filters |
| `docs/` | 90 KB | Design bible, motion cookbook, design critique, AI manifesto |
| `telegram-bot/` | (excl. node_modules) | Source only. Re-add `node_modules` via `npm install` to run |
| `DEPLOY.md` | 3 KB | Static + Next.js + Telegram bot deployment notes |

## Local preview

```sh
python -m http.server 8080
# → http://localhost:8080/index.html
```

## Tech

- HTML5 + inline CSS + GSAP 3.12
- Google Fonts (Inter, Space Grotesk, Major Mono Display, VT323, Press Start 2P)
- No build step. No backend.
