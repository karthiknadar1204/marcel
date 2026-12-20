import { CloudFrontClient, CreateDistributionCommand, GetDistributionConfigCommand, ListDistributionsCommand,
  UpdateDistributionCommand, DeleteDistributionCommand, waitUntilDistributionDeployed } from '@aws-sdk/client-cloudfront';

import { awsConfig } from './build-stack';
import { siteRouting } from './site-routing';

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
  const { Distribution } = await cdn.send(new CreateDistributionCommand({ DistributionConfig: {
    CallerReference: projectId, Comment: 'Marcel ' + projectId, Enabled: true, HttpVersion: 'http2and3',
    ...siteRouting(origin, null),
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
