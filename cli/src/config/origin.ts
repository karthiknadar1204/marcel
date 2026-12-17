import { CliError } from '../output/index.js';

export function apiOrigin() {
  const url = new URL(process.env.MARCEL_API_ORIGIN ?? 'http://localhost:3004');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new CliError('INVALID_ORIGIN', 'MARCEL_API_ORIGIN must use HTTPS or a local HTTP server.');
  }
  return url.origin;
}
