import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { awsConfig, loadBuildStack } from './build-stack';

export const storage = new S3Client({ ...awsConfig, requestChecksumCalculation: 'WHEN_REQUIRED' });

export function releasePrefix(deploymentId: string) {
  return 'releases/' + deploymentId + '/';
}

let bucket: Promise<string> | undefined;

export function previewBucket() {
  const name = process.env.MARCEL_BUILD_STACK;
  if (!name) throw new Error('Build stack missing');
  bucket ??= loadBuildStack(name).then(stack => stack.Bucket).catch(error => {
    bucket = undefined;
    throw error;
  });
  return bucket;
}

export async function removeRelease(deploymentId: string) {
  const Bucket = await previewBucket();
  const Prefix = releasePrefix(deploymentId);
  while (true) {
    const page = await storage.send(new ListObjectsV2Command({ Bucket, Prefix }));
    if (!page.Contents?.length) return;
    const Objects = page.Contents.map(({ Key }) => ({ Key }));
    const result = await storage.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects, Quiet: true } }));
    if (result.Errors?.length) throw new Error('Release cleanup failed.');
    if (!page.IsTruncated) return;
  }
}
