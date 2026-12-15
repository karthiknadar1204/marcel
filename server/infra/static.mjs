import { createReadStream, readFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';

const files = JSON.parse(readFileSync(new URL('./assets.json', import.meta.url), 'utf8'));

export const handler = awslambda.streamifyResponse(async (event, stream) => {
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
    const response = awslambda.HttpResponseStream.from(stream, { statusCode: allowed ? 404 : 405 });
    response.end(allowed ? 'Not found' : 'Method not allowed');
    return;
  }
  const response = awslambda.HttpResponseStream.from(stream, { statusCode: 200, headers: {
    'content-type': files[path], 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'cache-control': 'public, max-age=0, must-revalidate',
  } });
  if (method === 'HEAD') return response.end();
  await pipeline(createReadStream('site/' + path), response);
});
