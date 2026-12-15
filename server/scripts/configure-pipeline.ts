import { CloudFormationClient, CreateStackCommand, UpdateStackCommand, ValidateTemplateCommand,
  waitUntilStackCreateComplete, waitUntilStackUpdateComplete } from '@aws-sdk/client-cloudformation';
import { DescribeClustersCommand, DescribeTaskDefinitionCommand, ECSClient } from '@aws-sdk/client-ecs';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { GetQueueAttributesCommand, SQSClient } from '@aws-sdk/client-sqs';
import { PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { build as bundle } from 'esbuild';
import { zipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pipeline } from '../infra/pipeline';
import { awsConfig, loadBuildStack, stackOutputs } from '../src/integrations/aws/build-stack';
import { storage } from '../src/integrations/aws/storage';

const stack = 'marcel-pipeline';

function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error('Missing ' + key);
  return value;
}

async function packageWorker() {
  const result = await bundle({
    entryPoints: ['src/workers/cloud.ts'], platform: 'node', target: 'node22', format: 'esm',
    bundle: true, write: false, legalComments: 'none',
    banner: { js: "import {createRequire as pipelineRequire} from 'node:module';const require = pipelineRequire(import.meta.url);" },
  });
  const check = spawnSync('node', ['--input-type=module'], {
    input: result.outputFiles[0].contents, env: { PATH: process.env.PATH, MARCEL_BUILD: '{}', MARCEL_TASK_PREFIX: 'arn:' },
  });
  if (check.status !== 0) throw new Error(check.stderr.toString().slice(0, 600));
  return zipSync({
    'src/workers/cloud.mjs': result.outputFiles[0].contents,
    'builder/observe.mjs': await readFile('builder/observe.mjs'),
    'infra/static.mjs': await readFile('infra/static.mjs'),
  }, { level: 6, mtime: new Date(2020, 0, 1) });
}

async function syncSecrets() {
  const ssm = new SSMClient(awsConfig);
  const secrets = {
    DATABASE_URL: required('DATABASE_URL'), PROJECT_ENCRYPTION_KEY: required('PROJECT_ENCRYPTION_KEY'),
    GITHUB_APP_PRIVATE_KEY: await readFile(required('GITHUB_APP_PRIVATE_KEY_PATH'), 'utf8'),
  };
  for (const [key, Value] of Object.entries(secrets)) {
    await ssm.send(new PutParameterCommand({ Name: '/' + stack + '/' + key, Value, Type: 'SecureString', Overwrite: true }));
  }
}

async function configure() {
  const hosting = required('MARCEL_HOSTING_STACK');
  const githubClient = required('GITHUB_CLIENT_ID');
  const [build, { SiteRole: siteRole, Events }, Body] = await Promise.all([
    loadBuildStack(required('MARCEL_BUILD_STACK')), stackOutputs(hosting), packageWorker(),
  ]);
  const ecs = new ECSClient(awsConfig);
  const { clusters } = await ecs.send(new DescribeClustersCommand({ clusters: [build.Cluster] }));
  const { taskDefinition } = await ecs.send(new DescribeTaskDefinitionCommand({ taskDefinition: build.TaskDefinition }));
  const { Attributes } = await new SQSClient(awsConfig).send(new GetQueueAttributesCommand({
    QueueUrl: Events, AttributeNames: ['QueueArn'],
  }));
  const cluster = clusters?.[0]?.clusterArn;
  const execution = taskDefinition?.executionRoleArn;
  const githubQueue = Attributes?.QueueArn;
  if (!cluster || !execution || !githubQueue || !siteRole) throw new Error('Missing build or hosting resources.');
  const codeKey = 'pipeline/' + createHash('sha256').update(Body).digest('hex') + '.zip';
  const TemplateBody = JSON.stringify(pipeline({ stack, build, cluster, execution, githubQueue, hosting, siteRole, codeKey, githubClient }));
  const client = new CloudFormationClient(awsConfig);
  await client.send(new ValidateTemplateCommand({ TemplateBody }));
  console.info('Validated pipeline', codeKey, Body.length);
  if (process.argv.includes('--check')) return;
  if (!process.argv.includes('--keep-secrets')) await syncSecrets();
  await storage.send(new PutObjectCommand({ Bucket: build.Bucket, Key: codeKey, Body, ChecksumAlgorithm: 'SHA256' }));
  const input = { StackName: stack, TemplateBody, Capabilities: ['CAPABILITY_IAM' as const] };
  const wait = { client, minDelay: 4, maxDelay: 12, maxWaitTime: 600 };
  try {
    await client.send(new CreateStackCommand(input));
    await waitUntilStackCreateComplete(wait, { StackName: stack });
  } catch (error) {
    if (!(error instanceof Error && error.name === 'AlreadyExistsException')) throw error;
    try {
      await client.send(new UpdateStackCommand(input));
      await waitUntilStackUpdateComplete(wait, { StackName: stack });
    } catch (updateError) {
      if (!(updateError instanceof Error && updateError.message.includes('No updates'))) throw updateError;
    }
  }
  console.info('Deployment queue', (await stackOutputs(stack)).QueueUrl);
}

await configure().catch(error => {
  console.error('Pipeline configuration failed', error.name, error.$metadata?.requestId);
  if (error.message?.startsWith('file:')) console.error(error.message);
  process.exitCode = 1;
});
