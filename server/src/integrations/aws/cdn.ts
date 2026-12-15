import { CloudFrontClient, CreateDistributionCommand, GetDistributionConfigCommand, ListDistributionsCommand,
  UpdateDistributionCommand, DeleteDistributionCommand, waitUntilDistributionDeployed } from '@aws-sdk/client-cloudfront';

import { awsConfig } from './build-stack';

export const cdn = new CloudFrontClient({ ...awsConfig, region: 'us-east-1' });

export async function distribution(projectId: string, signal?: AbortSignal) {
  let Marker: string | undefined;
  do {
    const { DistributionList: page } = await cdn.send(new ListDistributionsCommand({ Marker }), { abortSignal: signal });
    const match = page?.Items?.find(item => item.Comment === 'Marcel ' + projectId);
    if (match) return match;
    Marker = page?.NextMarker;
  } while (Marker);
}

export async function productionDomain(projectId: string, origin: string) {
  const existing = await distribution(projectId);
  if (existing?.DomainName) return existing.DomainName;
  const behavior = { TargetOriginId: 'site', ViewerProtocolPolicy: 'redirect-to-https' as const, Compress: true };
  const { Distribution } = await cdn.send(new CreateDistributionCommand({ DistributionConfig: {
    CallerReference: projectId, Comment: 'Marcel ' + projectId, Enabled: true, HttpVersion: 'http2and3',
    Origins: { Quantity: 1, Items: [{
      Id: 'site', DomainName: origin, CustomOriginConfig: { HTTPPort: 80, HTTPSPort: 443, OriginProtocolPolicy: 'https-only',
        OriginSslProtocols: { Quantity: 1, Items: ['TLSv1.2'] } },
    }] },
    DefaultCacheBehavior: {
      ...behavior, CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
      OriginRequestPolicyId: 'b689b0a8-53d0-40ab-baf2-68738e2966ac',
      AllowedMethods: { Quantity: 7, Items: ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'] },
    },
    CacheBehaviors: { Quantity: 1, Items: [{
      ...behavior, PathPattern: '/_next/static/*', CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6',
    }] },
  } }));
  return Distribution!.DomainName!;
}

export async function deleteDistribution(projectId: string) {
  const Id = (await distribution(projectId))?.Id;
  if (Id) await destroyDistribution(Id);
}

export async function destroyDistribution(Id: string) {
  const { DistributionConfig, ETag } = await cdn.send(new GetDistributionConfigCommand({ Id }));
  if (!DistributionConfig) return;
  const disabled = await cdn.send(new UpdateDistributionCommand({ Id, IfMatch: ETag,
    DistributionConfig: { ...DistributionConfig, Enabled: false } }));
  await waitUntilDistributionDeployed({ client: cdn, maxWaitTime: 900 }, { Id });
  await cdn.send(new DeleteDistributionCommand({ Id, IfMatch: disabled.ETag }));
}
