import { CloudFormationClient, DescribeStacksCommand } from '@aws-sdk/client-cloudformation';
import { z } from 'zod';

export const awsConfig = {
  region: 'ap-southeast-2',
  profile: process.env.MARCEL_AWS_PROFILE?.trim() || undefined,
  requestHandler: { connectionTimeout: 5000, requestTimeout: 30000, throwOnRequestTimeout: true },
};

const buildStack = z.object({
  Bucket: z.string().min(1),
  Cluster: z.string().min(1),
  LogGroup: z.string().min(1),
  TaskDefinition: z.string().min(1),
  Subnet: z.string().min(1),
  SecurityGroup: z.string().min(1),
});

export type BuildStack = z.infer<typeof buildStack>;

export async function stackOutputs(stackName: string) {
  const client = new CloudFormationClient(awsConfig);
  const response = await client.send(new DescribeStacksCommand({ StackName: stackName }));
  const stack = response.Stacks?.[0];
  if (!stack?.Outputs || !['CREATE_COMPLETE', 'UPDATE_COMPLETE'].includes(stack.StackStatus!)) {
    throw new Error('The build stack is unavailable.');
  }
  return Object.fromEntries(stack.Outputs.map(entry => [entry.OutputKey!, entry.OutputValue!]));
}

export async function loadBuildStack(stackName: string) {
  return buildStack.parse(await stackOutputs(stackName));
}
