import { collector, deliver, eventApi } from '../infra/analytics';
import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { readFile } from 'node:fs/promises';

async function configure() {
  const result = await build({
    entryPoints: ['src/workers/analytics.ts'], platform: 'node', target: 'node22', format: 'esm',
    bundle: true, write: false, legalComments: 'none',
    banner: { js: "import {createRequire} from 'node:module';const require = createRequire(import.meta.url);" },
  });
  const Body = zipSync({
    'index.mjs': result.outputFiles[0].contents,
    'script.js': await readFile('../client/public/js/script.js'),
  }, {level: 6, mtime: new Date(2020, 0, 1)});
  console.info('Packaged analytics collector', Body.length);
  if (process.argv.includes('--check')) return;
  const arn = await collector(Body);
  console.info('Collector ready');
  const api = await eventApi(arn);
  console.info('Event API ready');
  console.info('MARCEL_ANALYTICS_ORIGIN=' + await deliver(api));
}

await configure().catch(error => {
  console.error('Analytics configuration failed', error.name, error.$metadata?.requestId);
  process.exitCode = 1;
});
