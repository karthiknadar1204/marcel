import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { storage } from './storage';

export function buildObjects(bucket: string, job: { deploymentId: string; attempts: number; outputDirectory: string | null }) {
  const path = job.deploymentId + '/' + job.attempts;
  const output = path + (job.outputDirectory === '.next' ? '.zip' : '.tgz');
  return {
    input: { Bucket: bucket, Key: 'inputs/' + path + '.tgz' },
    upload: { Bucket: bucket, Key: 'inputs/upload/' + output },
    output: { Bucket: bucket, Key: 'outputs/' + output },
  };
}

type Objects = ReturnType<typeof buildObjects>;

export async function stageBuild(body: Uint8Array, objects: Objects, signal: AbortSignal) {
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
    CopySourceIfMatch: ETag, ChecksumAlgorithm: 'SHA256', MetadataDirective: 'REPLACE',
    ContentType: objects.output.Key.endsWith('.zip') ? 'application/zip' : 'application/gzip',
  }));
  const sha256 = result.CopyObjectResult?.ChecksumSHA256;
  if (!sha256) throw new Error('Missing output checksum.');
  return { key: objects.output.Key, size, sha256 };
}

export async function removeTransfers(objects: Objects) {
  await Promise.all([objects.input, objects.upload].map(object => storage.send(new DeleteObjectCommand(object))));
}
