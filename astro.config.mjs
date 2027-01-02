// @ts-check
import { defineConfig } from 'astro/config';
import lightTablePrototype from './src/prototype/light-and-grain/integration.mjs';
import lightAndGrainPreview from './src/lib/light-and-grain-preview.mjs';

// GitHub Pages user site, served at the custom domain https://mintraverse.space
// Repo must be named `mintraverse.github.io` under the `mintraverse` account.
export default defineConfig({
  site: 'https://mintraverse.space',
  base: '/',
  trailingSlash: 'ignore',
  integrations: [lightTablePrototype(), lightAndGrainPreview()], // light & grain: its prototype and its saved photographs, `astro dev` only, never in a build
  build: {
    inlineStylesheets: 'auto',
  },
});
