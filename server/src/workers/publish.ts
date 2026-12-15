import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { releasePrefix, removeRelease, storage } from '../integrations/aws/storage';
import { finishPublication, type Publication } from '../repositories/publication-queue';
import { previewOrigin, previewUrl } from '../config/preview';
import { extractRelease, PublicationError } from '../services/release-files';

async function upload(bucket: string, key: string, type: string, file: string, signal: AbortSignal) {
  const body = await readFile(file, { signal });
  const checksum = createHash('sha256').update(body).digest('base64');
  const object = { Bucket: bucket, Key: key };
  try {
    await storage.send(new PutObjectCommand({
      ...object, Body: body, ContentType: type, ChecksumSHA256: checksum, IfNoneMatch: '*',
    }), { abortSignal: signal });
  } catch (error) {
    if (!(error instanceof Error && error.name === 'PreconditionFailed')) throw error;
    const existing = await storage.send(new HeadObjectCommand({ ...object, ChecksumMode: 'ENABLED' }), { abortSignal: signal });
    if (existing.ChecksumSHA256 !== checksum) throw new PublicationError('The published file failed checksum verification.');
  }
  return checksum;
}

async function publishFiles(job: Publication, bucket: string, directory: string, signal: AbortSignal) {
  const { artifact, deploymentId, attempts, outputDirectory } = job;
  if (!outputDirectory || ['.next', '.output'].includes(outputDirectory)) {
    throw new PublicationError('This project needs a server runtime. Select a static site for this preview.');
  }
  if (artifact.key !== 'outputs/' + deploymentId + '/' + attempts + '.tgz') throw new PublicationError('Invalid archive location.');
  const archive = await storage.send(new GetObjectCommand({ Bucket: bucket, Key: artifact.key }), { abortSignal: signal });
  if (!(archive.Body instanceof Readable)) throw new PublicationError('Unable to open the build archive.');
  const files = await extractRelease(archive.Body, artifact, directory, signal);
  let indexChecksum = '';
  for (let i = 0; i < files.length; i += 6) {
    const uploads = files.slice(i, i + 6).map(async ({ path, type, file }) => {
      const checksum = await upload(bucket, releasePrefix(deploymentId) + path, type, file, signal);
      if (path === 'index.html') indexChecksum = checksum;
    });
    const failed = (await Promise.allSettled(uploads)).find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  }
  return indexChecksum;
}

async function checkPreview(job: Publication, expected: string, signal: AbortSignal) {
  const local = previewOrigin.hostname === 'localhost';
  const target = local ? new URL('http://127.0.0.1:' + previewOrigin.port) : previewUrl(job.host);
  const response = await fetch(target, {
    headers: { Host: job.host, 'X-Marcel-Probe': job.leaseToken },
    redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('text/html')) {
    await response.body?.cancel();
    throw new PublicationError('The preview did not return an HTML page.');
  }
  const checksum = createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('base64');
  if (checksum !== expected) throw new PublicationError('The preview returned the wrong version of index.html.');
}

export async function publish(job: Publication, bucket: string, signal: AbortSignal) {
  const directory = await mkdtemp(join(tmpdir(), 'marcel-publish-'));
  let reason: string | null = null;
  try {
    const checksum = await publishFiles(job, bucket, directory, signal);
    await checkPreview(job, checksum, signal);
  } catch (error) {
    if (signal.aborted) return;
    console.error('Publication failed', job.deploymentId, error instanceof Error ? error.name : 'unknown');
    reason = error instanceof PublicationError ? error.message : 'Could not publish the static site. Check storage and the preview server.';
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  if (signal.aborted || !await finishPublication(job, reason)) return;
  if (reason) {
    await removeRelease(job.deploymentId).catch(() => console.error('Release cleanup failed', job.deploymentId));
    return 'failed';
  }
  console.info('Preview ready', previewUrl(job.host));
  return 'ready';
}
