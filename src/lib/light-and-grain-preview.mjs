/**
 * Light & Grain, `astro dev` on this computer only: photographs saved in Mission Control but not published yet are served
 * from the private vault, at the address they will have once they are. A build never uses this.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** the site root: next to this file in dev, the build's working folder otherwise */
export const SITE = [fileURLToPath(new URL('../../', import.meta.url)), process.cwd()].find((d) => fs.existsSync(path.join(d, 'astro.config.mjs'))) ?? process.cwd();
/** where Mission Control keeps what it made (MINTRAVERSE_LIGHT_VAULT: another vault, for tests) */
export const LIGHT_STORE = path.join(process.env.MINTRAVERSE_LIGHT_VAULT || path.resolve(SITE, '../../vault'), 'light-and-grain');

export default function lightAndGrainPreview() {
  return {
    name: 'light-and-grain-preview',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/assets/light-and-grain', (req, res, next) => {
          const name = (req.url ?? '').split('?')[0].slice(1);
          const file = path.join(LIGHT_STORE, 'photos', name);
          if (!/^[0-9a-f]{12}\.webp$/.test(name) || !fs.existsSync(file)) return next();
          res.setHeader('content-type', 'image/webp');
          fs.createReadStream(file).pipe(res);
        });
      },
    },
  };
}
