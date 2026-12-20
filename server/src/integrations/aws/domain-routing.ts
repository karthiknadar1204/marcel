import {
  CreateDistributionCommand, CreateFunctionCommand, DeleteFunctionCommand, DescribeFunctionCommand,
  GetDistributionConfigCommand, UpdateDistributionCommand,
  ListConnectionGroupsCommand, ListDistributionsByConnectionModeCommand, PublishFunctionCommand, UpdateFunctionCommand,
} from '@aws-sdk/client-cloudfront';
import { cdn, destroyDistribution } from './cdn';
import { productionOrigin } from './runtime';
import { addStaticRoute, hasStaticRoute, siteRouting } from './site-routing';

const name = (projectId: string) => 'marcel-domains-' + projectId;
const comment = (projectId: string) => 'Marcel domains ' + projectId;

export async function defaultConnectionGroup() {
  const abortSignal = AbortSignal.timeout(5000);
  let Marker: string | undefined;
  do {
    const page = await cdn.send(new ListConnectionGroupsCommand({ Marker }), { abortSignal });
    const group = page.ConnectionGroups?.find(item => item.IsDefault && item.Enabled);
    if (group?.Id && group.RoutingEndpoint) return { id: group.Id, target: group.RoutingEndpoint };
    Marker = page.NextMarker;
  } while (Marker);
}

export function redirectCode(hostnames: string[], primary: string | null) {
  return `function handler(event) {
  var request = event.request;
  var host = request.headers.host.value.toLowerCase();
  var primary = ${JSON.stringify(primary)};
  var sources = ${JSON.stringify(hostnames)};
  request.headers['x-forwarded-host'] = {value: host};
  if (!primary || host === primary || sources.indexOf(host) < 0 || request.uri.indexOf('/.well-known/') === 0) return request;
  var query = [];
  Object.keys(request.querystring).forEach(function (key) {
    var item = request.querystring[key];
    (item.multiValue || [item]).forEach(function (pair) {
      query.push(key + '=' + pair.value);
    });
  });
  var location = 'https://' + primary + request.uri + (query.length ? '?' + query.join('&') : '');
  return {statusCode: 308, statusDescription: 'Permanent Redirect',
    headers: {location: {value: location}, 'cache-control': {value: 'no-store'}}};
}`;
}

async function describe(Name: string) {
  return cdn.send(new DescribeFunctionCommand({ Name, Stage: 'DEVELOPMENT' })).catch(error => {
    if (error.name !== 'NoSuchFunctionExists') throw error;
  });
}

export async function publishRedirects(projectId: string, sources: string[], primary: string | null) {
  const Name = name(projectId);
  const config = {
    Name, FunctionConfig: { Comment: comment(projectId), Runtime: 'cloudfront-js-2.0' as const },
    FunctionCode: Buffer.from(redirectCode(sources, primary)),
  };
  const current = await describe(Name);
  const version = current
    ? await cdn.send(new UpdateFunctionCommand({ ...config, IfMatch: current.ETag }))
    : await cdn.send(new CreateFunctionCommand(config));
  const live = await cdn.send(new PublishFunctionCommand({ Name, IfMatch: version.ETag }));
  return live.FunctionSummary!.FunctionMetadata!.FunctionARN!;
}

async function template(projectId: string) {
  let Marker: string | undefined;
  do {
    const { DistributionList: page } = await cdn.send(new ListDistributionsByConnectionModeCommand({
      ConnectionMode: 'tenant-only', Marker,
    }));
    const item = page?.Items?.find(row => row.Comment === comment(projectId));
    if (item) return item;
    Marker = page?.NextMarker;
  } while (Marker);
}

async function upgradeTemplate(Id: string) {
  const { DistributionConfig, ETag } = await cdn.send(new GetDistributionConfigCommand({ Id }));
  if (!DistributionConfig || !ETag) throw new Error('Missing CloudFront template configuration.');
  const updated = addStaticRoute(DistributionConfig);
  if (updated === DistributionConfig) return;
  await cdn.send(new UpdateDistributionCommand({ Id, IfMatch: ETag, DistributionConfig: updated }));
}

export async function ensureTemplate(projectId: string) {
  const existing = await template(projectId);
  if (existing?.Id) {
    if (!hasStaticRoute(existing)) await upgradeTemplate(existing.Id);
    return existing.Id;
  }
  const origin = await productionOrigin(projectId);
  const redirectArn = await publishRedirects(projectId, [], null);
  const { Distribution } = await cdn.send(new CreateDistributionCommand({ DistributionConfig: {
    ConnectionMode: 'tenant-only', CallerReference: name(projectId), Comment: comment(projectId), Enabled: true,
    HttpVersion: 'http2and3',
    ViewerCertificate: { CloudFrontDefaultCertificate: true, MinimumProtocolVersion: 'TLSv1.2_2025' },
    ...siteRouting(origin, redirectArn),
  } }));
  return Distribution!.Id!;
}

export async function deleteTemplate(projectId: string) {
  const existing = await template(projectId);
  if (existing?.Id) await destroyDistribution(existing.Id);
  const Name = name(projectId);
  const current = await describe(Name);
  if (current) await cdn.send(new DeleteFunctionCommand({ Name, IfMatch: current.ETag }));
}
