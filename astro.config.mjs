// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages user site, served at the custom domain https://mintraverse.space
// Repo must be named `mintraverse.github.io` under the `mintraverse` account.
export default defineConfig({
  site: 'https://mintraverse.space',
  base: '/',
  trailingSlash: 'ignore',
  build: {
    inlineStylesheets: 'auto',
  },
});
