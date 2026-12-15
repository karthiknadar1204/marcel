import { CloudWatchLogsClient, paginateFilterLogEvents } from '@aws-sdk/client-cloudwatch-logs';
import { awsConfig, stackOutputs } from '../src/integrations/aws/build-stack';
import { receiveRuntime } from '../src/repositories/runtime-ingest';
import type { RuntimeEvent } from '../src/services/runtime-events';
import { db } from '../src/config/db';

const { RuntimeLogs } = await stackOutputs(process.env.MARCEL_HOSTING_STACK!);
const client = new CloudWatchLogsClient(awsConfig);
const endTime = Date.now();
const pages = paginateFilterLogEvents({ client }, {
  logGroupName: RuntimeLogs, startTime: endTime - 7 * 86400000, endTime,
});

try {
  for await (const page of pages) {
    const batches = new Map<string, RuntimeEvent[]>();
    for (const { message, timestamp, logStreamName } of page.events ?? []) {
      if (!message || !timestamp || !logStreamName) continue;
      const events = batches.get(logStreamName) ?? [];
      events.push({ message, timestamp });
      batches.set(logStreamName, events);
    }
    for (const [stream, events] of batches) await receiveRuntime(stream, events);
  }
} finally {
  await db.$client.end();
}
