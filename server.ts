import { APP_BASE_HREF } from '@angular/common';
import { CommonEngine } from '@angular/ssr';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import bootstrap from './src/main.server';
import { SSR_RESPONSE } from './src/tokens/ssr.tokens';
import { environment } from './src/environments/environment.development';
import { mainUrlFor, siteUrlFor, sportOfHost } from './src/utils/sites';
import { knownEvents } from './src/utils/sport-filter';

const SITEMAP_TTL_MS = 60 * 60 * 1000;
let sitemapCache: { xml: string; at: number } | null = null;

async function buildSitemap(): Promise<string> {
  const apiUrl = process.env['API_URL'] || 'http://localhost:8080';
  const siteUrl = process.env['CANONICAL_URL'] || 'http://localhost:4000';

  const staticUrls = [
    `<url><loc>${siteUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${siteUrl}/cookies</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>`,
  ];

  const res = await fetch(`${apiUrl}/events`);
  if (!res.ok) throw new Error(`GET /events returned ${res.status}`);
  const events = await res.json() as Array<{ id: number; sport?: string }>;
  const eventUrls = knownEvents(events).map(e =>
    `<url><loc>${siteUrl}/${e.sport ?? 'run'}/${e.id}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`
  );

  const urls = [...staticUrls, ...eventUrls].join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

// The Express app is exported so that it can be used by serverless Functions.
export function app(): express.Express {
  const server = express();
  const serverDistFolder = dirname(fileURLToPath(import.meta.url));
  const browserDistFolder = resolve(serverDistFolder, '../browser');
  const indexHtml = join(serverDistFolder, 'index.server.html');

  const commonEngine = new CommonEngine();

  server.set('view engine', 'html');
  server.set('views', browserDistFolder);

  // Everything on a sport site that is off goes to the main site. Browsers remember permanent
  // redirects, which would get in the way once the site is on.
  server.use((req, res, next) => {
    const sport = sportOfHost(req.hostname);
    if (sport && !environment.sportSites[sport].enabled) {
      res.redirect(302, mainUrlFor(sport, req.originalUrl));
    } else if (sport && req.path === '/sitemap.xml') {
      res.redirect(302, `${environment.appUrl}/sitemap.xml`);
    } else {
      next();
    }
  });

  // Dynamic sitemap — always reflects current upcoming events
  server.get('/sitemap.xml', async (_req, res) => {
    if (!sitemapCache || Date.now() - sitemapCache.at > SITEMAP_TTL_MS) {
      try {
        sitemapCache = { xml: await buildSitemap(), at: Date.now() };
      } catch (err) {
        // Keep serving the last good sitemap, and try again on the next request.
        console.error('Failed to build the sitemap:', err);
      }
    }
    if (!sitemapCache) {
      res.status(503).send('Sitemap temporarily unavailable');
      return;
    }
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.send(sitemapCache.xml);
  });

  // Serve static files from /browser
  server.get('*.*', express.static(browserDistFolder, {
    maxAge: '1y'
  }));

  // All regular routes use the Angular engine
  server.get('*', (req, res, next) => {
    const { originalUrl, baseUrl, hostname } = req;
    const sport = sportOfHost(hostname);

    commonEngine
      .render({
        bootstrap,
        documentFilePath: indexHtml,
        // Never the Host header itself, which can be anything.
        url: (sport ? siteUrlFor(sport) : environment.appUrl) + (originalUrl.startsWith('/') ? originalUrl : '/'),
        publicPath: browserDistFolder,
        providers: [
          { provide: APP_BASE_HREF, useValue: baseUrl },
          { provide: SSR_RESPONSE, useValue: res },
        ],
      })
      .then((html) => {
        // The app may have redirected already, e.g. from /run/:id to /ride/:id.
        if (!res.headersSent) res.send(html);
      })
      .catch((err) => next(err));
  });

  return server;
}

function run(): void {
  const port = process.env['PORT'] || 4000;

  // Start up the Node server
  const server = app();
  server.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

run();
