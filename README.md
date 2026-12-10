# mintraverse_

> somewhere between logic and wonder.

A personal digital universe. Built with [Astro](https://astro.build), deployed to GitHub Pages at **https://mintraverse.github.io**.

## Run locally

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
npm run preview  # serve dist/
```

## Where things live

```
src/
├── styles/
│   ├── tokens.css     design tokens: colors, type, space, radius, motion
│   ├── base.css       reset, element defaults, utilities (.container, .label, .poetic)
│   └── motion.css     keyframes, scroll reveal, reduced-motion rules
├── content/           content managed by Mission Control (JSON, safe to edit by hand)
│   ├── skies.json     sky archive: epochs + tags + skies (ids, epoch, images, dates, palette, flags)
│   └── wonders.json   hidden star messages
├── data/sections.ts   the 7 sections: edit here to rename / reorder / go live
├── lib/skies.ts       sky archive types + helpers (sorting, stats, timeline, labels)
├── scripts/sky-archive.ts   sky archive page: filters, viewer, random sky, sky of the day
├── layouts/BaseLayout.astro   fonts, meta, sky, header, footer, reveal observer
├── components/
│   ├── brand/Wordmark.astro       mintraverse_ with blinking cursor
│   ├── cosmos/Starfield.astro     fixed sky (CSS atmosphere + canvas stars)
│   ├── cosmos/starfield.ts        the star animation
│   ├── ui/Button.astro            primary / ghost link-button
│   ├── ui/SectionCard.astro       destination card
│   ├── ui/Glyph.astro             line icons per section
│   ├── ui/Reveal.astro            fade-up-on-scroll wrapper
│   ├── sky/SkyViewer.astro        full-size sky viewer (dialog)
│   └── layout/Header.astro, Footer.astro
└── pages/
    ├── index.astro        01 · Origin (landing)
    ├── sky-archive.astro  destination 01 · sky archive
    ├── [section].astro    placeholder for every 'coming-soon' section
    └── 404.astro
```

## Adding a real section later

1. Create `src/pages/<slug>.astro` using `BaseLayout`.
2. In `src/data/sections.ts`, set that section's `status` to `'live'`
   (the placeholder route stops generating it automatically).

## Content

Sky photos and hidden star messages are managed with **Mission Control**, a private local
tool that lives outside this repo (`../mission-control`). It optimizes photos into
`public/assets/skies/` (WebP, no EXIF/GPS) and updates `src/content/*.json`.
Originals, backups and the tool itself are never committed.

- Sky of the day is picked in the browser from the date in **Asia/Bangkok**, so everyone sees the same sky that day.
- An empty archive shows a quiet empty state; the page never breaks.

## Deploy

Push to `main` on the `mintraverse/mintraverse.github.io` repo.
In the repo: **Settings → Pages → Source: GitHub Actions**. The workflow in
`.github/workflows/deploy.yml` builds and publishes.

## Design rules

- Aqua Splash `#85E0D4` is the signature accent.
- Pale Peach `#F2C6B6` only for poetic accents and the horizon glow. Never backgrounds or buttons.
- Motion is slow and quiet. Everything respects `prefers-reduced-motion`. No autoplay audio.
