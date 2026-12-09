// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages user site: https://mintraverse.github.io
// Repo must be named `mintraverse.github.io` under the `mintraverse` account.
export default defineConfig({
  site: 'https://mintraverse.github.io',
  base: '/',
  trailingSlash: 'ignore',
  build: {
    inlineStylesheets: 'auto',
  },
});
