import { CliError } from '../output/index.js';

export function apiOrigin() {
  const origin = process.env.MARCEL_API_ORIGIN ?? 'https://deploymarcel.space';
  if (!URL.canParse(origin)) throw new CliError('INVALID_ORIGIN', 'Set MARCEL_API_ORIGIN to a valid URL.');
  const url = new URL(origin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new CliError('INVALID_ORIGIN', 'MARCEL_API_ORIGIN must use HTTPS or a local HTTP server.');
  }
  return url.origin;
}
