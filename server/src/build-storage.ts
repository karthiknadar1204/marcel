import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { symmetricDecrypt } from 'better-auth/crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Execution } from './build-execution';
import { awsConfig } from './config/build-stack';
import { projectSourceDirectory } from './source-files';

const storage = new S3Client({ ...awsConfig, requestChecksumCalculation: 'WHEN_REQUIRED' });

export function buildObjects(bucket: string, job: Execution) {
  const path = job.deploymentId + '/' + job.attempts + '.tgz';
  return {
    input: { Bucket: bucket, Key: 'inputs/' + path },
    upload: { Bucket: bucket, Key: 'inputs/upload/' + path },
    output: { Bucket: bucket, Key: 'outputs/' + path },
  };
}

type Objects = ReturnType<typeof buildObjects>;

async function snapshot(job: Execution) {
  const store = projectSourceDirectory(job.projectId);
  const path = join(store, job.deploymentId);
  const attempt = String(job.attempts);
  const temp = await mkdtemp(join(tmpdir(), 'marcel-input-'));
  try {
    const variables: Record<string, string> = Object.create(null);
    for (const { key, encryptedValue } of job.variables) {
      variables[key] = await symmetricDecrypt({ key: process.env.PROJECT_ENCRYPTION_KEY!, data: encryptedValue });
    }
    const { root, installCommand, buildCommand, outputDirectory } = job;
    await writeFile(join(temp, 'build.json'), JSON.stringify({
      root, installCommand, buildCommand, outputDirectory, variables, attempt: job.attempts,
    }), { mode: 0o600 });
    const archive = join(temp, 'input.tgz');
    await Bun.$`COPYFILE_DISABLE=1 tar --no-xattrs -czf ${archive} -C ${path} ${attempt} -C ${temp} build.json`.quiet();
    if ((await stat(archive)).size > 160 * 1024 * 1024) throw new Error('Build input exceeds the limit.');
    return await readFile(archive);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export async function stageBuild(job: Execution, objects: Objects, signal: AbortSignal) {
  const body = await snapshot(job);
  await storage.send(new PutObjectCommand({ ...objects.input, Body: body, ChecksumAlgorithm: 'SHA256' }), { abortSignal: signal });
  const input = await getSignedUrl(storage, new GetObjectCommand(objects.input), { expiresIn: 600 });
  const output = await getSignedUrl(storage, new PutObjectCommand({ ...objects.upload, IfNoneMatch: '*' }), { expiresIn: 1200 });
  return [{ name: 'MARCEL_INPUT', value: input }, { name: 'MARCEL_OUTPUT', value: output }];
}

export async function stagedArtifact(objects: Objects) {
  const { ContentLength: size, ETag } = await storage.send(new HeadObjectCommand(objects.upload));
  if (!size || size > 256 * 1024 * 1024 || !ETag) throw new Error('Invalid build output.');
  const result = await storage.send(new CopyObjectCommand({
    ...objects.output, CopySource: objects.upload.Bucket + '/' + objects.upload.Key,
    CopySourceIfMatch: ETag, ChecksumAlgorithm: 'SHA256', MetadataDirective: 'REPLACE', ContentType: 'application/gzip',
  }));
  const sha256 = result.CopyObjectResult?.ChecksumSHA256;
  if (!sha256) throw new Error('Missing output checksum.');
  return { key: objects.output.Key, size, sha256 };
}

export async function removeTransfers(objects: Objects) {
  await Promise.all([objects.input, objects.upload].map(object => storage.send(new DeleteObjectCommand(object))));
}
