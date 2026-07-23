# vemukamesh.com

Personal website for Kamesh Vemu — senior GTM strategy & operations executive
(VMware, EDB, Salesforce, McKinsey) with a silicon engineering foundation
(Broadcom, AMD).

## Stack

- **[Astro](https://astro.build)** (static output), TypeScript, Markdown content collections
- Self-hosted fonts — Fraunces (display), Source Serif 4 (body), IBM Plex Mono (data/labels)
- RSS (`/rss.xml`), sitemap, per-page OpenGraph, canonical URLs on articles
- Deployed on **Cloudflare Pages**

## Design — "The Readout"

Editorial, strategy-firm layout. The engineering identity is carried by a single
signature system: monospace instrument-readout labels + hairline circuit-trace
rules. Cool, low-chroma palette with a silicon-oxide teal accent.

## Develop

```bash
npm install
npm run dev        # local dev server
npm run build      # production build -> dist/
npm run preview    # preview the build
```

## Content pipeline (one-time / as needed)

- `scripts/ingest.mjs` — converts the Medium HTML exports into clean Markdown in
  `src/content/writing/`, pulling all images local to `public/writing/images/`.
- `scripts/build-resume-pdf.mjs` — regenerates `public/resume.pdf` from
  `src/data/resume.mjs` (the single source of truth shared with `/resume`) via
  headless Chrome. Run after editing résumé content.

Both are dev-time utilities; the deployed build only runs `astro build`.
