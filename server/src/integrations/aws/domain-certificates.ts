import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { fromIni, fromTemporaryCredentials } from '@aws-sdk/credential-providers';
import { ServiceError } from '../../errors/service-error';
import { awsConfig } from './build-stack';

let client: CloudFrontClient | undefined;

export function certificateClient() {
  if (client) return client;
  const role = process.env.MARCEL_DOMAIN_ROLE_ARN?.trim();
  if (!role) throw new ServiceError(503, 'Marcel is missing its domain certificate role.');

  client = new CloudFrontClient({
    region: 'us-east-1',
    requestHandler: awsConfig.requestHandler,
    credentials: fromTemporaryCredentials({
      masterCredentials: awsConfig.profile ? fromIni({ profile: awsConfig.profile }) : undefined,
      clientConfig: { region: awsConfig.region },
      params: { RoleArn: role, RoleSessionName: 'marcel-domains', DurationSeconds: 900 },
    }),
  });
  return client;
}
