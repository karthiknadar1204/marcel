import { Client } from '@neondatabase/serverless';
import { z } from 'zod';

type Subscriber = { notify: () => void; disconnect: () => void };
type Channel = { subscribers: Set<Subscriber>; ready: Promise<void> };

let connection: ReturnType<typeof openConnection> | undefined;

function openConnection() {
  const direct = new URL(process.env.DATABASE_URL!);
  direct.hostname = direct.hostname.replace('-pooler.', '.');
  const client = new Client({ connectionString: direct.href, connectionTimeoutMillis: 8000 });
  const channels = new Map<string, Channel>();

  function close() {
    if (connection?.client !== client) return;
    connection = undefined;
    for (const channel of channels.values()) {
      for (const subscriber of channel.subscribers) subscriber.disconnect();
    }
    channels.clear();
    return client.end().catch(() => console.warn('Notification connection closed unexpectedly'));
  }

  client.on('notification', ({ channel }) => {
    for (const subscriber of channels.get(channel)?.subscribers ?? []) subscriber.notify();
  });
  client.on('error', close);
  client.on('end', close);

  let pending = client.connect().then(() => {});
  function command(statement: string) {
    pending = pending.then(async () => { await client.query(statement); });
    return pending;
  }

  return { client, channels, close, command };
}

export async function listen(id: string, notify: () => void, disconnect: () => void) {
  const name = 'marcel_' + z.uuid().parse(id).replaceAll('-', '').toLowerCase();
  const source = connection ??= openConnection();
  const subscriber = { notify, disconnect };
  let channel = source.channels.get(name);
  if (!channel?.subscribers.size) {
    channel = { subscribers: new Set(), ready: source.command('LISTEN ' + name) };
    source.channels.set(name, channel);
  }
  const { subscribers, ready } = channel;
  subscribers.add(subscriber);
  try {
    await ready;
  } catch (error) {
    await source.close();
    throw error;
  }

  async function end() {
    if (!subscribers.delete(subscriber) || subscribers.size || connection !== source) return;
    try {
      await source.command('UNLISTEN ' + name);
    } catch {
      return source.close();
    }
    if (source.channels.get(name) === channel) source.channels.delete(name);
    if (!source.channels.size) await source.close();
  }
  return { end };
}
