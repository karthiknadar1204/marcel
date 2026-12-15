import { expect, test } from 'bun:test';
import app from '../src/app';
import { worldSocket } from '../src/services/world-live';
import type { WorldMessage } from '../src/validators/world';

const origin = new URL(process.env.BETTER_AUTH_URL!).origin;
const pose = { x: 1, y: 0, z: 2, yaw: 0, speed: 0, mode: 'walk', emote: '', district: 0 } as const;
const profile = { name: 'Testing player', color: '#ff9100', skin: '#dca170', hair: '#241714', style: 'cap', photo: '' };

function openPlayer(base: string, district: number) {
  const options: Bun.WebSocketOptions = { headers: { Origin: origin } };
  const socket: WebSocket = Reflect.construct(WebSocket, [base + '?district=' + district, options]);
  const messages = new ReadableStream({
    start(controller) {
      socket.onmessage = event => controller.enqueue(JSON.parse(event.data));
      socket.onclose = () => controller.close();
      socket.onerror = () => controller.error(new Error('Unexpected socket failure'));
    },
  }).getReader();
  return {
    socket,
    send(message: WorldMessage) { socket.send(JSON.stringify(message)); },
    async next() {
      const message = await messages.read();
      if (message.done) throw new Error('Disconnected');
      return message.value;
    },
  };
}

test('world upgrades require trusted browser origin and valid district', async () => {
  const headers = { Upgrade: 'websocket', Origin: 'https://other.example' };
  expect((await app.request('/api/world/live', { headers })).status).toBe(403);
  headers.Origin = origin;
  expect((await app.request('/api/world/live?district=100', { headers })).status).toBe(400);
  expect((await app.request('/api/world/live', { headers: { Origin: origin } })).status).toBe(426);
});

test('real sockets share poses, profile updates and chat only with their own district', async () => {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, websocket: worldSocket });
  const base = 'ws://127.0.0.1:' + server.port + '/api/world/live';
  try {
    const a = openPlayer(base, 0);
    const welcome = await a.next();
    expect(welcome).toMatchObject({ type: 'welcome', players: [] });
    a.send({ type: 'join', profile, pose });
    a.send({ type: 'ping' });
    expect(await a.next()).toEqual({ type: 'pong' });

    const b = openPlayer(base, 0);
    const c = openPlayer(base, 1);
    const second = await b.next();
    expect(second.players).toEqual([{ id: welcome.id, profile, pose }]);
    expect((await c.next()).players).toEqual([]);
    b.send({ type: 'join', profile, pose });
    expect(await a.next()).toEqual({ type: 'join', id: second.id, profile, pose });
    const nextPose = { ...pose, speed: 5, x: 3, emote: 'wave' } as const;
    a.send({ type: 'move', pose: nextPose });
    expect(await b.next()).toEqual({ type: 'move', id: welcome.id, pose: nextPose });
    a.send({ type: 'chat', text: 'Hi!' });
    expect(await b.next()).toEqual({ type: 'chat', id: welcome.id, text: 'Hi!' });
    const updated = { ...profile, name: 'Mira' };
    a.send({ type: 'join', profile: updated, pose: nextPose });
    expect((await b.next()).profile).toEqual(updated);
    const crossing = { ...pose, district: 1 };
    a.send({ type: 'move', pose: crossing });
    expect(await a.next()).toEqual({ type: 'welcome', id: welcome.id, players: [] });
    expect(await c.next()).toEqual({ type: 'join', id: welcome.id, pose: crossing, profile: updated });
    expect(await b.next()).toEqual({ type: 'leave', id: welcome.id });
    a.socket.close();
    expect(await c.next()).toEqual({ type: 'leave', id: welcome.id });
    b.socket.close();
    c.socket.close();
  } finally {
    server.stop(true);
  }
});

test('invalid movement and oversized frames close the offending connection', async () => {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, websocket: worldSocket });
  try {
    for (const data of [JSON.stringify({ type: 'move', pose: { ...pose, x: 5000 } }), 'x'.repeat(70_000)]) {
      const player = openPlayer('ws://127.0.0.1:' + server.port + '/api/world/live', 0);
      await player.next();
      player.socket.send(data);
      await expect(player.next()).rejects.toThrow();
    }
  } finally {
    server.stop(true);
  }
});
