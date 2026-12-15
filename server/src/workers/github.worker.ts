import { DeleteMessageCommand, ReceiveMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { setTimeout as sleep } from 'node:timers/promises';
import { awsConfig } from '../integrations/aws/build-stack';
import { handleDelivery } from '../services/github-delivery';

export async function receiveDeliveries(QueueUrl: string, signal: AbortSignal) {
  const queue = new SQSClient(awsConfig);
  while (!signal.aborted) {
    try {
      const { Messages } = await queue.send(new ReceiveMessageCommand({
        QueueUrl, WaitTimeSeconds: 15, MaxNumberOfMessages: 1,
      }), { abortSignal: signal });
      for (const message of Messages ?? []) {
        await handleDelivery(JSON.parse(message.Body!));
        await queue.send(new DeleteMessageCommand({ QueueUrl, ReceiptHandle: message.ReceiptHandle }));
      }
    } catch (error) {
      if (signal.aborted) return;
      console.error('GitHub delivery failed', error instanceof Error ? error.name : 'unknown');
      await sleep(3000);
    }
  }
}
