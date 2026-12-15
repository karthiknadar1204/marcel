import { observe } from './observe.mjs';
import { createReadStream, readFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';

const files = JSON.parse(readFileSync(new URL('./assets.json', import.meta.url), 'utf8'));

export const handler = observe(async (event, respond, record) => {
  const { method } = event.requestContext.http;
  let path;
  try {
    path = decodeURIComponent(event.rawPath.slice(1));
  } catch {
    path = '';
    event.rawPath = '';
  }
  if (event.rawPath.endsWith('/')) path += 'index.html';
  const allowed = method === 'GET' || method === 'HEAD';
  if (!allowed || !Object.hasOwn(files, path)) {
    const response = respond(allowed ? 404 : 405);
    response.write(method === 'HEAD' ? '' : allowed ? 'Not found' : 'Method not allowed');
    response.end();
    return;
  }
  const response = respond(200, {
    'content-type': files[path], 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'cache-control': 'public, max-age=0, must-revalidate',
  });
  if (method === 'HEAD') {
    response.write('');
    response.end();
    return;
  }
  const start = performance.now();
  await pipeline(createReadStream('site/' + path), response);
  const duration = performance.now() - start;
  record.spans.push({ id: crypto.randomUUID().replaceAll('-', '').slice(0, 16), parent: record.root,
    kind: 'runtime', name: 'Read static file', start: Math.max(0, Date.now() - record.startedAt - duration), duration, error: false });
});
