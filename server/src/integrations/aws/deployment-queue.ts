import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { awsConfig } from './build-stack';

const queue = new SQSClient(awsConfig);

export async function dispatchBuild(deploymentId: string) {
  const QueueUrl = process.env.MARCEL_DEPLOYMENT_QUEUE_URL;
  if (!QueueUrl) return;
  await queue.send(new SendMessageCommand({ QueueUrl, MessageBody: JSON.stringify({ deploymentId }) }),
    { abortSignal: AbortSignal.timeout(5000) });
}

export async function notifyBuild(deploymentId: string) {
  await dispatchBuild(deploymentId).catch(() => console.error('Deployment awaiting queue recovery', deploymentId));
}
