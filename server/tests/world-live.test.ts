import { expect, test } from 'bun:test';
import app from '../src/app';
import { worldSocket } from '../src/services/world-live';
import { openPlayer } from './support/world-socket';

const origin = new URL(process.env.BETTER_AUTH_URL!).origin;
const pose = { x: 1, y: 0, z: 2, yaw: 0, speed: 0, mode: 'walk', emote: '', district: 0 } as const;
const profile = { name: 'Testing player', color: '#ff9100', skin: '#dca170', hair: '#241714', style: 'cap', photo: '' };

test('world upgrades require trusted browser origin and valid district', async () => {
  const headers = { Upgrade: 'websocket', Origin: 'https://other.example' };
  expect((await app.request('/api/world/live', { headers })).status).toBe(403);
  headers.Origin = origin;
  expect((await app.request('/api/world/live?district=67108864', { headers })).status).toBe(400);
  expect((await app.request('/api/world/live?watch=1&room=private', { headers })).status).toBe(400);
  expect((await app.request('/api/world/live?room=other%2Froom', { headers })).status).toBe(400);
  expect((await app.request('/api/world/live', { headers: { Origin: origin } })).status).toBe(426);
});

test('spectators can follow outdoor movement without joining chat or taking player slots', async () => {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, websocket: worldSocket });
  const base = 'ws://127.0.0.1:' + server.port + '/api/world/live';
  const tv = openPlayer(base + '?watch=1', 0);
  try {
    await tv.next();
    tv.send({ type: 'join', profile, pose });
    tv.send({ type: 'ping' });
    expect(await tv.next()).toEqual({ type: 'pong' });
    const player = openPlayer(base, 0);
    const { id, players } = await player.next();
    expect(players).toHaveLength(0);
    player.send({ type: 'join', profile, pose });
    expect(await tv.next()).toMatchObject({ type: 'join', id });
    player.send({ type: 'chat', text: 'street only' });
    player.send({ type: 'move', pose: { ...pose, x: 2 } });
    expect(await tv.next()).toMatchObject({ type: 'move', id });
    player.send({ type: 'move', pose: { ...pose, room: 'workshop' } });
    expect(await tv.next()).toEqual({ type: 'leave', id });
    player.socket.close();
  } finally {
    tv.socket.close();
    server.stop(true);
  }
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
    const airborne = { ...pose, y: 64, mode: 'glide', speed: 28 } as const;
    a.send({ type: 'move', pose: airborne });
    expect(await b.next()).toEqual({ type: 'move', id: welcome.id, pose: airborne });
    for (const mode of ['plane', 'helicopter', 'surf', 'skate', 'car'] as const) {
      const y = mode === 'plane' || mode === 'helicopter' ? 72 : 15;
      const stunt = { ...pose, mode, y, x: 512, z: -502, carColor: '#f15746', pitch: -1.25, roll: 6.2, speed: 48 };
      a.send({ type: 'move', pose: stunt });
      expect(await b.next()).toEqual({ type: 'move', id: welcome.id, pose: stunt });
    }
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

test('entering and leaving a studio isolate presence, movement and chat from streets and other rooms', async () => {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, websocket: worldSocket });
  const base = 'ws://127.0.0.1:' + server.port + '/api/world/live';
  const inside = { ...pose, room: 'studio-a' };
  const visitor = openPlayer(base, 0);
  const street = openPlayer(base, 0);
  const host = openPlayer(base, 0, inside.room);
  const neighbor = openPlayer(base, 0, 'studio-b');
  try {
    const peers = [visitor, street, host, neighbor];
    const [guest, , owner] = await Promise.all(peers.map(player => player.next()));
    host.send({ type: 'join', profile, pose: inside });
    host.send({ type: 'ping' });
    expect(await host.next()).toEqual({ type: 'pong' });
    visitor.send({ type: 'join', profile, pose });
    expect(await street.next()).toEqual({ type: 'join', id: guest.id, profile, pose });
    visitor.send({ type: 'move', pose: inside });
    expect(await street.next()).toEqual({ type: 'leave', id: guest.id });
    expect(await visitor.next()).toEqual({ type: 'welcome', id: guest.id, players: [{ id: owner.id, profile, pose: inside }] });
    expect(await host.next()).toEqual({ type: 'join', id: guest.id, profile, pose: inside });
    const moved = { ...inside, x: 5 };
    visitor.send({ type: 'move', pose: moved });
    visitor.send({ type: 'chat', text: 'Hello!' });
    expect(await host.next()).toEqual({ type: 'move', id: guest.id, pose: moved });
    expect(await host.next()).toEqual({ type: 'chat', id: guest.id, text: 'Hello!' });
    visitor.send({ type: 'move', pose });
    expect(await host.next()).toEqual({ type: 'leave', id: guest.id });
    expect(await visitor.next()).toEqual({ type: 'welcome', id: guest.id, players: [] });
    expect(await street.next()).toEqual({ type: 'join', id: guest.id, profile, pose });
    neighbor.send({ type: 'ping' });
    expect(await neighbor.next()).toEqual({ type: 'pong' });
  } finally {
    for (const player of [visitor, street, host, neighbor]) player.socket.close();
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

test('a busy district delivers every player movement without rebroadcasting to the sender', async () => {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch, websocket: worldSocket });
  const base = 'ws://127.0.0.1:' + server.port + '/api/world/live';
  const players = Array.from({ length: 32 }, () => openPlayer(base, 9));
  const playerPose = { ...pose, district: 9 };
  try {
    const welcomes = await Promise.all(players.map(player => player.next()));
    players.forEach((player, i) => player.send({ type: 'join', profile: { ...profile, name: 'Guest ' + i }, pose: playerPose }));
    const peers = await Promise.all(players.map(async (player, index) => {
      const joined = new Set<string>();
      for (let i = 0; i < players.length - 1; i++) {
        const message = await player.next();
        if (message.type === 'join') joined.add(message.id);
      }
      expect(joined).toEqual(new Set(welcomes.filter((_, i) => i !== index).map(peer => peer.id)));
      return joined;
    }));
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      for (const player of players) player.send({ type: 'move', pose: { ...playerPose, x: i } });
    }
    await Promise.all(players.map(async (player, index) => {
      const expected = new Map([...peers[index]].map(id => [id, 0]));
      for (let i = 0; i < steps * (players.length - 1); i++) {
        const message = await player.next();
        if (message.type !== 'move' || expected.get(message.id) !== message.pose.x) {
          throw new Error('Lost, duplicate or out-of-order movement');
        }
        expected.set(message.id, message.pose.x + 1);
      }
      expect([...expected.values()].every(total => total === steps)).toBeTrue();
    }));
  } finally {
    for (const player of players) player.socket.close();
    server.stop(true);
  }
}, 15000);
