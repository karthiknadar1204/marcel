import { ApiGatewayV2Client, CreateApiCommand, CreateIntegrationCommand, CreateRouteCommand, CreateStageCommand,
  GetIntegrationsCommand, GetRoutesCommand, GetStagesCommand, GetApisCommand } from '@aws-sdk/client-apigatewayv2';
import { CreateRoleCommand, GetRoleCommand, IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import { AddPermissionCommand, CreateFunctionCommand, GetFunctionCommand, LambdaClient, UpdateFunctionCodeCommand,
  waitUntilFunctionActiveV2, waitUntilFunctionUpdatedV2 } from '@aws-sdk/client-lambda';
import { CreateDistributionCommand, CreateOriginRequestPolicyCommand, ListOriginRequestPoliciesCommand,
  waitUntilDistributionDeployed } from '@aws-sdk/client-cloudfront';
import { CloudWatchLogsClient, CreateLogGroupCommand, PutRetentionPolicyCommand } from '@aws-sdk/client-cloudwatch-logs';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { awsConfig } from '../src/integrations/aws/build-stack';
import { cdn, distribution } from '../src/integrations/aws/cdn';

const name = 'marcel-analytics';
const parameter = '/marcel-pipeline/DATABASE_URL';
const LogGroupName = '/marcel/' + name;
const lambda = new LambdaClient(awsConfig);
const gateway = new ApiGatewayV2Client(awsConfig);

async function role() {
  const iam = new IAMClient(awsConfig);
  const RoleName = 'MarcelAnalyticsCollector';
  const trust = { Version: '2012-10-17', Statement: [{
    Effect: 'Allow', Action: 'sts:AssumeRole', Principal: { Service: 'lambda.amazonaws.com' },
  }] };
  const existing = await iam.send(new GetRoleCommand({ RoleName })).catch(error => {
    if (error.name !== 'NoSuchEntityException' && error.name !== 'NoSuchEntity') throw error;
  });
  if (existing && !isDeepStrictEqual(trust, JSON.parse(decodeURIComponent(existing.Role!.AssumeRolePolicyDocument!)))) {
    throw new Error('Unexpected collector role trust policy.');
  }
  const { Role } = existing ?? await iam.send(new CreateRoleCommand({ RoleName, AssumeRolePolicyDocument: JSON.stringify(trust) }));
  const account = Role!.Arn!.split(':')[4];
  const suffix = awsConfig.region + ':' + account;
  const logs = new CloudWatchLogsClient(awsConfig);
  await logs.send(new CreateLogGroupCommand({ logGroupName: LogGroupName })).catch(error => {
    if (error.name !== 'ResourceAlreadyExistsException') throw error;
  });
  await logs.send(new PutRetentionPolicyCommand({ logGroupName: LogGroupName, retentionInDays: 7 }));
  await iam.send(new PutRolePolicyCommand({ RoleName, PolicyName: 'CollectMarcelEvents',
    PolicyDocument: JSON.stringify({ Version: '2012-10-17', Statement: [
      { Effect: 'Allow', Action: 'ssm:GetParameter', Resource: 'arn:aws:ssm:' + suffix + ':parameter' + parameter },
      { Effect: 'Allow', Action: ['logs:CreateLogStream','logs:PutLogEvents'],
        Resource: 'arn:aws:logs:' + suffix + ':log-group:' + LogGroupName + ':log-stream:*' },
    ] }),
  }));
  return Role!.Arn!;
}

export async function collector(ZipFile: Uint8Array) {
  const Role = await role();
  const FunctionName = name;
  const current = await lambda.send(new GetFunctionCommand({ FunctionName })).catch(error => {
    if (error.name !== 'ResourceNotFoundException') throw error;
  });
  const wait = { client: lambda, maxWaitTime: 120, minDelay: 2, maxDelay: 6 };
  if (current) {
    if (current.Configuration?.Role !== Role) throw new Error('Unexpected collector role.');
    if (current.Configuration.CodeSha256 !== createHash('sha256').update(ZipFile).digest('base64')) {
      await lambda.send(new UpdateFunctionCodeCommand({ FunctionName, ZipFile, RevisionId: current.Configuration.RevisionId }));
      await waitUntilFunctionUpdatedV2(wait, { FunctionName });
    }
    return current.Configuration.FunctionArn!;
  }
  for (let attempt = 0; ; attempt++) {
    try {
      const created = await lambda.send(new CreateFunctionCommand({
        Role, FunctionName, Code: { ZipFile }, Runtime: 'nodejs22.x', Handler: 'index.handler', Architectures: ['arm64'],
        MemorySize: 256, Timeout: 15, LoggingConfig: { LogGroup: LogGroupName },
        Environment: { Variables: { DATABASE_PARAMETER: parameter } },
      }));
      await waitUntilFunctionActiveV2(wait, { FunctionName });
      return created.FunctionArn!;
    } catch (error) {
      if (attempt >= 6 || !(error instanceof Error && error.message.includes('cannot be assumed'))) throw error;
      await sleep(3000);
    }
  }
}

async function findGateway() {
  let NextToken: string | undefined;
  do {
    const page = await gateway.send(new GetApisCommand({ NextToken }));
    const match = page.Items?.find(item => item.Name === name && item.Tags?.Marcel === 'analytics');
    if (match) return match;
    NextToken = page.NextToken;
  } while (NextToken);
  return gateway.send(new CreateApiCommand({
    Name: name, Tags: { Marcel: 'analytics' }, ProtocolType: 'HTTP',
    CorsConfiguration: { AllowOrigins: ['*'], AllowMethods: ['GET','POST','OPTIONS'], AllowHeaders: ['content-type'], MaxAge: 86400 },
  }));
}

export async function eventApi(arn: string) {
  const { ApiId, ApiEndpoint } = await findGateway();
  if (!ApiId || !ApiEndpoint) throw new Error('Missing API endpoint.');
  const account = arn.split(':')[4];
  await lambda.send(new AddPermissionCommand({
    FunctionName: arn, StatementId: 'Api-' + ApiId, Principal: 'apigateway.amazonaws.com', Action: 'lambda:InvokeFunction',
    SourceArn: 'arn:aws:execute-api:' + awsConfig.region + ':' + account + ':' + ApiId + '/*/*/*',
  })).catch(error => { if (error.name !== 'ResourceConflictException') throw error; });
  const existing = await gateway.send(new GetIntegrationsCommand({ ApiId }));
  const integration = existing.Items?.find(i => i.IntegrationUri === arn) ??
    await gateway.send(new CreateIntegrationCommand({ ApiId, IntegrationUri: arn, IntegrationType: 'AWS_PROXY', PayloadFormatVersion: '2.0' }));
  const routes = await gateway.send(new GetRoutesCommand({ ApiId }));
  const Target = 'integrations/' + integration.IntegrationId;
  for (const RouteKey of ['GET /js/script.js', 'POST /api/event']) {
    const route = routes.Items?.find(item => item.RouteKey === RouteKey);
    if (route && route.Target !== Target) throw new Error('Unexpected analytics integration.');
    if (!route) await gateway.send(new CreateRouteCommand({ ApiId, RouteKey, Target }));
  }
  const stages = await gateway.send(new GetStagesCommand({ ApiId }));
  if (!stages.Items?.some(item => item.StageName === '$default')) {
    await gateway.send(new CreateStageCommand({ ApiId, StageName: '$default', AutoDeploy: true,
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 } }));
  }
  return new URL(ApiEndpoint).hostname;
}

async function eventHeaders() {
  const Name = name + '-events';
  const headers = ['User-Agent','CloudFront-Viewer-Country','Content-Type','Origin','Access-Control-Request-Method','Access-Control-Request-Headers'];
  const policies = await cdn.send(new ListOriginRequestPoliciesCommand({ Type: 'custom' }));
  const match = policies.OriginRequestPolicyList?.Items?.find(item => item.OriginRequestPolicy?.OriginRequestPolicyConfig?.Name === Name);
  if (match) return match.OriginRequestPolicy!.Id!;
  const created = await cdn.send(new CreateOriginRequestPolicyCommand({ OriginRequestPolicyConfig: {
    Name, CookiesConfig: { CookieBehavior: 'none' }, QueryStringsConfig: { QueryStringBehavior: 'none' },
    HeadersConfig: { HeaderBehavior: 'whitelist', Headers: { Quantity: headers.length, Items: headers } },
  } }));
  return created.OriginRequestPolicy!.Id!;
}

export async function deliver(DomainName: string) {
  const existing = await distribution(name);
  if (existing && existing.Origins?.Items?.[0]?.DomainName !== DomainName) throw new Error('Unexpected analytics origin.');
  const behavior = { TargetOriginId: 'collector', ViewerProtocolPolicy: 'https-only' as const };
  const edge = existing ?? (await cdn.send(new CreateDistributionCommand({ DistributionConfig: {
    CallerReference: name, Comment: 'Marcel ' + name, Enabled: true, HttpVersion: 'http2and3', IsIPV6Enabled: true,
    Origins: { Quantity: 1, Items: [{ Id: 'collector', DomainName,
      CustomOriginConfig: { HTTPPort: 80, HTTPSPort: 443, OriginProtocolPolicy: 'https-only',
        OriginSslProtocols: { Quantity: 1, Items: ['TLSv1.2'] } } }] },
    DefaultCacheBehavior: { ...behavior, Compress: true, CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6' },
    CacheBehaviors: { Quantity: 1, Items: [{
      ...behavior, PathPattern: '/api/event', CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
      OriginRequestPolicyId: await eventHeaders(),
      AllowedMethods: { Quantity: 7, Items: ['GET','HEAD','OPTIONS','PUT','POST','PATCH','DELETE'] },
    }] },
  } }))).Distribution!;
  if (edge.Status !== 'Deployed') {
    await waitUntilDistributionDeployed({client: cdn, minDelay: 10, maxDelay: 30, maxWaitTime: 1200}, { Id: edge.Id });
  }
  return 'https://' + edge.DomainName;
}
