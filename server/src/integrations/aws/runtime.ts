import {
  AddPermissionCommand, CreateAliasCommand, CreateFunctionCommand, CreateFunctionUrlConfigCommand,
  DeleteAliasCommand, DeleteFunctionCommand, DeleteFunctionUrlConfigCommand, GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand, LambdaClient, ResourceConflictException, ResourceNotFoundException,
  UpdateAliasCommand, UpdateFunctionCodeCommand, UpdateFunctionConfigurationCommand,
  waitUntilFunctionActive, waitUntilFunctionUpdated,
} from '@aws-sdk/client-lambda';
import { createHash } from 'node:crypto';
import { awsConfig, stackOutputs } from './build-stack';
import { PublicationError } from '../../services/release-files';

const lambda = new LambdaClient(awsConfig);
const wait = { client: lambda, minDelay: 1, maxDelay: 4, maxWaitTime: 90 };
const site = (id: string) => 'marcel-site-' + id;
export const branchAlias = (branch: string) => 'branch-' + createHash('sha256').update(branch).digest('hex').slice(0, 32);

function ignoreMissing(error: unknown) {
  if (!(error instanceof ResourceNotFoundException)) throw error;
}

function ignoreConflict(error: unknown) {
  if (!(error instanceof ResourceConflictException)) throw error;
}

type Package = { node?: '22' | '24'; bucket: string; key: string; sha256: string; variables: Record<string, string> };

export async function publishRuntime(projectId: string, deploymentId: string, pkg: Package, signal: AbortSignal) {
  const { SiteRole: Role, RuntimeLogs } = await stackOutputs(process.env.MARCEL_HOSTING_STACK!);
  const FunctionName = site(projectId);
  const options = { abortSignal: signal };
  const Environment = { Variables: { MARCEL_ENV: JSON.stringify(pkg.variables), MARCEL_DEPLOYMENT: deploymentId } };
  if (Buffer.byteLength(JSON.stringify(Environment)) > 4096) {
    throw new PublicationError('The runtime environment exceeds the 4 KiB limit.');
  }
  const Code = { S3Bucket: pkg.bucket, S3Key: pkg.key };
  const current = await lambda.send(new GetFunctionConfigurationCommand({ FunctionName }), options).catch(ignoreMissing);
  const config = { FunctionName, Role, Runtime: pkg.node === '24' ? 'nodejs24.x' as const : 'nodejs22.x' as const, Handler: 'marcel.handler',
    MemorySize: 1024, Timeout: 30, Environment, LoggingConfig: { LogGroup: RuntimeLogs } };
  if (!current) {
    const result = await lambda.send(new CreateFunctionCommand({
      ...config, Architectures: ['arm64'], Code, Publish: true,
    }), options);
    await waitUntilFunctionActive({ ...wait, ...options }, { FunctionName });
    if (!result.Version || result.CodeSha256 !== pkg.sha256) throw new PublicationError('Runtime verification failed.');
    return result.Version;
  }
  if (current.Role !== Role) throw new PublicationError('Unexpected runtime role.');
  await lambda.send(new UpdateFunctionConfigurationCommand({ ...config, RevisionId: current.RevisionId }), options);
  await waitUntilFunctionUpdated({ ...wait, ...options }, { FunctionName });
  const updated = await lambda.send(new GetFunctionConfigurationCommand({ FunctionName }), options);
  if (updated.Environment?.Variables?.MARCEL_DEPLOYMENT !== deploymentId || !updated.RevisionId) {
    throw new PublicationError('Another deployment changed the runtime before publication.');
  }
  const result = await lambda.send(new UpdateFunctionCodeCommand({
    FunctionName, RevisionId: updated.RevisionId, ...Code, Publish: true,
  }), options);
  await waitUntilFunctionUpdated({ ...wait, ...options }, { FunctionName });
  if (!result.Version || result.CodeSha256 !== pkg.sha256) throw new PublicationError('Runtime verification failed.');
  return result.Version;
}

export async function productionOrigin(projectId: string) {
  const result = await lambda.send(new GetFunctionUrlConfigCommand({ FunctionName: site(projectId), Qualifier: 'production' }));
  return new URL(result.FunctionUrl!).hostname;
}

export async function routeVersion(projectId: string, Name: string, FunctionVersion: string) {
  const FunctionName = site(projectId);
  const alias = { FunctionName, Name, FunctionVersion };
  try {
    await lambda.send(new CreateAliasCommand(alias));
  } catch (error) {
    ignoreConflict(error);
    await lambda.send(new UpdateAliasCommand(alias));
  }
  const endpoint = { FunctionName, Qualifier: Name };
  const existing = await lambda.send(new GetFunctionUrlConfigCommand(endpoint)).catch(ignoreMissing);
  if (existing?.FunctionUrl) return new URL(existing.FunctionUrl).host;
  const access = { ...endpoint, Principal: '*' };
  await lambda.send(new AddPermissionCommand({
    ...access, StatementId: 'PublicUrl', Action: 'lambda:InvokeFunctionUrl', FunctionUrlAuthType: 'NONE',
  })).catch(ignoreConflict);
  await lambda.send(new AddPermissionCommand({
    ...access, StatementId: 'ThroughUrl', Action: 'lambda:InvokeFunction', InvokedViaFunctionUrl: true,
  })).catch(ignoreConflict);
  const result = await lambda.send(new CreateFunctionUrlConfigCommand({
    ...endpoint, AuthType: 'NONE', InvokeMode: 'RESPONSE_STREAM',
  }));
  return new URL(result.FunctionUrl!).host;
}

export async function retireAlias(projectId: string, Name: string) {
  const FunctionName = site(projectId);
  await lambda.send(new DeleteFunctionUrlConfigCommand({ FunctionName, Qualifier: Name })).catch(ignoreMissing);
  await lambda.send(new DeleteAliasCommand({ FunctionName, Name })).catch(ignoreMissing);
}

export async function deleteRuntime(projectId: string) {
  await lambda.send(new DeleteFunctionCommand({ FunctionName: site(projectId) })).catch(ignoreMissing);
}
