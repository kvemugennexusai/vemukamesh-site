# Deploy — vemukamesh.com on Cloudflare Pages

Repo: `github.com/kvemugennexusai/vemukamesh-site` (branch `main`)

## 1. Create the Pages project

Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** →
**Connect to Git** → pick `vemukamesh-site`.

Build settings:

| Setting | Value |
| --- | --- |
| Framework preset | Astro |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | 20 or later (set env var `NODE_VERSION=20` if the default is older) |

Deploy. You'll get a `*.pages.dev` URL to verify first.

## 2. Domain — recommended: move DNS to Cloudflare

You already run alloycompute.co on Cloudflare, so this is the cleanest path
(GoDaddy stays as registrar only).

1. Cloudflare → **Add a site** → `vemukamesh.com` → Free plan. Cloudflare imports
   existing records and shows two nameservers, e.g. `xxx.ns.cloudflare.com`.
2. GoDaddy → **My Products → vemukamesh.com → DNS → Nameservers → Change →
   "I'll use my own nameservers"** → paste the two Cloudflare nameservers.
   Propagation: minutes to a few hours.
3. In the Pages project → **Custom domains** → add `vemukamesh.com` **and**
   `www.vemukamesh.com`. DNS records are created automatically (DNS is now on
   Cloudflare). SSL is automatic.
4. Pick one canonical host and redirect the other. Recommended: **www → apex**.
   Cloudflare → **Rules → Redirect Rules** → new rule:
   - When: `Hostname equals www.vemukamesh.com`
   - Then: **Dynamic** → `concat("https://vemukamesh.com", http.request.uri.path)`,
     status **301**.

   (The site's canonical tags already point at the apex `https://vemukamesh.com`.)

### Alternative: keep DNS at GoDaddy
- `CNAME  www → <project>.pages.dev`
- The apex can't take a CNAME at GoDaddy — use their domain forwarding to
  `https://www.vemukamesh.com`, or just do the nameserver move above.

## 3. Post-launch checklist
- [ ] `https://vemukamesh.com` loads over SSL
- [ ] `www` redirects to apex (one way only)
- [ ] Old GoDaddy basic-HTML hosting disabled so nothing conflicts
- [ ] Google Search Console added (DNS TXT verify) → submit
      `https://vemukamesh.com/sitemap-index.xml`
- [ ] Canonical tags verified on a couple of article pages
- [ ] Re-run Lighthouse against the live URL (target ≥95 all categories)

## Updating content later
- New/edited essays: drop the Markdown in `src/content/writing/`, `git push` —
  Cloudflare rebuilds automatically. (Or re-run `node scripts/ingest.mjs` to
  re-import from Medium exports.)
- Résumé: edit `src/data/resume.mjs`, then
  `node scripts/build-resume-pdf.mjs` to regenerate `public/resume.pdf`, commit,
  push. The `/resume` HTML page updates from the same file automatically.
