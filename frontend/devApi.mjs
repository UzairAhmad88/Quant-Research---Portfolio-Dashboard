import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Serves the Vercel functions in /api during `vite dev` and `vite preview`. */
export function devApi(root) {
  const mount = (server) => {
    for (const name of ['ai', 'market']) {
      server.middlewares.use(`/api/${name}`, async (req, res) => {
        try {
          const mod = await import(pathToFileURL(path.join(root, 'api', `${name}.mjs`)).href);
          const handler = mod[req.method];
          if (!handler) { res.statusCode = 405; return res.end(); }
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const response = await handler(new Request(`http://localhost${req.originalUrl}`, {
            method: req.method,
            headers: req.headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          }));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          console.error(e);
          res.statusCode = 500;
          res.end('{}');
        }
      });
    }
  };
  return { name: 'dev-api', configureServer: mount, configurePreviewServer: mount };
}
