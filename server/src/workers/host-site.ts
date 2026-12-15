import { PutObjectCommand } from '@aws-sdk/client-s3';
import { zipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { publishRuntime, retireAlias, routeVersion } from '../integrations/aws/runtime';
import { storage } from '../integrations/aws/storage';
import { registerRuntime, type Publication } from '../repositories/publication-queue';
import { PublicationError } from '../services/release-files';
import { decryptVariables } from './build-input';
import { prepareDomain } from '../repositories/production';

type Asset = { path: string; type: string; file: string };

export async function staticPackage(files: Asset[], Bucket: string, id: string, signal: AbortSignal) {
  const entries: Record<string, Uint8Array> = Object.create(null);
  entries['marcel.mjs'] = await readFile(new URL('../../infra/static.mjs', import.meta.url));
  entries['observe.mjs'] = await readFile(new URL('../../builder/observe.mjs', import.meta.url));
  entries['assets.json'] = Buffer.from(JSON.stringify(Object.fromEntries(files.map(f => [f.path, f.type]))));
  for (const { path, file } of files) entries['site/' + path] = await readFile(file, { signal });
  const Body = zipSync(entries, { level: 1 });
  const sha256 = createHash('sha256').update(Body).digest('base64');
  const key = 'outputs/' + id + '/static.zip';
  await storage.send(new PutObjectCommand({
    Bucket, Key: key, Body, ContentType: 'application/zip', ChecksumSHA256: sha256,
  }), { abortSignal: signal });
  return { key, sha256 };
}

async function probe(host: string, checksum: string | null, signal: AbortSignal) {
  const edge = host.endsWith('.cloudfront.net');
  const deadline = Date.now() + (edge ? 600000 : 45000);
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const response = await fetch('https://' + host, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(32000)]), redirect: 'manual',
    }).catch(() => null);
    if (response?.ok && response.headers.get('content-type')?.startsWith('text/html')) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length && (!checksum || createHash('sha256').update(bytes).digest('base64') === checksum)) return;
    }
    await response?.body?.cancel().catch(() => {});
    await sleep(edge ? 5000 : 2000, undefined, { signal });
  }
  throw new PublicationError('The public URL did not return a healthy HTML page. Check the runtime logs.');
}

export async function hostSite(job: Publication, bucket: string, artifact: { key: string; sha256: string },
  checksum: string | null, signal: AbortSignal) {
  const { projectId, deploymentId } = job;
  const variables = await decryptVariables(job.variables, process.env.PROJECT_ENCRYPTION_KEY!);
  const version = await publishRuntime(projectId, deploymentId, { ...artifact, bucket, variables, node: job.settings?.node }, signal);
  await registerRuntime(job, version);
  const alias = 'deploy-' + deploymentId;
  const host = await routeVersion(projectId, alias, version);
  try {
    await probe(host, checksum, signal);
    const domain = await prepareDomain(projectId, deploymentId, version);
    if (domain) {
      console.info('Verifying production HTTPS', domain);
      await probe(domain, checksum, signal);
    }
    return { host, version };
  } catch (error) {
    if (!signal.aborted) await retireAlias(projectId, alias);
    throw error;
  }
}
