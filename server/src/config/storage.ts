import { S3Client } from '@aws-sdk/client-s3';
import { awsConfig } from './build-stack';

export const storage = new S3Client({ ...awsConfig, requestChecksumCalculation: 'WHEN_REQUIRED' });

export function releasePrefix(deploymentId: string) {
  return 'releases/' + deploymentId + '/';
}
