import { CloudFormationClient, CreateStackCommand, UpdateStackCommand, ValidateTemplateCommand,
  waitUntilStackCreateComplete, waitUntilStackUpdateComplete } from '@aws-sdk/client-cloudformation';
import { readFile } from 'node:fs/promises';
import { awsConfig, stackOutputs } from '../src/integrations/aws/build-stack';

const StackName = process.env.MARCEL_HOSTING_STACK;
const secret = process.env.GITHUB_WEBHOOK_SECRET;
if (!StackName || !secret || secret.length < 32) throw new Error('Configure MARCEL_HOSTING_STACK and GITHUB_WEBHOOK_SECRET.');
const client = new CloudFormationClient(awsConfig);
const receiver = await readFile('infra/github.cjs', 'utf8');
const template = await readFile('infra/hosting.yaml', 'utf8');
const TemplateBody = template.replace('__GITHUB_HANDLER__', () => receiver.trim().replaceAll('\n', '\n          '));
await client.send(new ValidateTemplateCommand({ TemplateBody }));
const input = { StackName, TemplateBody, Capabilities: ['CAPABILITY_IAM' as const],
  Parameters: [{ ParameterKey: 'WebhookSecret', ParameterValue: secret }] };
const wait = { client, minDelay: 5, maxDelay: 15, maxWaitTime: 360 };
try {
  await client.send(new CreateStackCommand(input));
  await waitUntilStackCreateComplete(wait, { StackName });
} catch (error) {
  if (!(error instanceof Error && error.name === 'AlreadyExistsException')) throw error;
  try {
    await client.send(new UpdateStackCommand(input));
    await waitUntilStackUpdateComplete(wait, { StackName });
  } catch (updateError) {
    if (!(updateError instanceof Error && updateError.message.includes('No updates'))) throw updateError;
  }
}
console.info('GitHub webhook', (await stackOutputs(StackName)).WebhookUrl);
