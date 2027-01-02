/**
 * PROTOTYPE · light & grain: only exists while `astro dev` runs on this computer.
 * A build never sees the page, the photographs or this folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { COPIES, LIBRARY } from './intake.mjs';

export default function lightTablePrototype() {
  return {
    name: 'light-table-prototype',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command === 'dev') injectRoute({ pattern: '/light-table/[...set]', entrypoint: './src/prototype/light-and-grain/page.astro' });
      },
      'astro:server:setup': ({ server }) => {
        server.middlewares.use('/_film', (req, res) => {
          const name = (req.url ?? '').split('?')[0].slice(1);
          const file = [COPIES, path.join(LIBRARY, 'photos')].map((dir) => path.join(dir, name)).find((f) => fs.existsSync(f));
          if (!/^[0-9a-f]{12}\.webp$/.test(name) || !file) { res.statusCode = 404; return res.end(); }
          res.setHeader('content-type', 'image/webp');
          res.setHeader('cache-control', 'max-age=3600');
          fs.createReadStream(file).pipe(res);
        });
      },
    },
  };
}
