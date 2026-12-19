import type { Server, ServerWebSocket, WebSocketHandler } from 'bun';
import { worldMessage, type PlayerPose, type PlayerProfile, type WorldMessage } from '../validators/world';

interface Player {
  id: string;
  profile: PlayerProfile;
  pose: PlayerPose;
}

interface Client {
  id: string;
  district: number;
  room: string;
  spectator: boolean;
  player: Player | null;
  limits: ReturnType<typeof messageLimits>;
}

type Peer = ServerWebSocket<Client>;
export type WorldServer = Server<Client>;

const peers = new Set<Peer>();
const capacity = 64;

function messageLimits() {
  return { expires: performance.now() + 1000, messages: 0, chats: 0, joins: 0, transfers: 0 };
}

export function upgrade(server: WorldServer, request: Request, district: number, room: string, spectator: boolean) {
  return server.upgrade(request, {
    data: { id: crypto.randomUUID(), district, room, spectator, player: null, limits: messageLimits() },
  });
}

function present(peer: Peer, district: number, room: string) {
  return peer.data.district === district && peer.data.room === room;
}

function announce(peer: Peer, message: WorldMessage | { type: 'leave' }) {
  const data = JSON.stringify({ ...message, id: peer.data.id });
  for (const other of peers) {
    if (other.data.spectator && message.type === 'chat') continue;
    if (other !== peer && present(other, peer.data.district, peer.data.room)) other.sendText(data);
  }
}

export function refreshStudios() {
  for (const peer of peers) peer.sendText('{"type":"refresh"}');
}

function enter(peer: Peer, district: number, room: string) {
  const players: Player[] = [];
  let occupants = 0;
  for (const other of peers) {
    if (other === peer || !present(other, district, room)) continue;
    if (peer.data.spectator === other.data.spectator) occupants++;
    if (other.data.player) players.push(other.data.player);
  }
  if (occupants >= capacity || (!peers.has(peer) && peers.size >= 512)) {
    peer.close(1013, 'District full');
    return false;
  }
  if (peer.data.player) announce(peer, { type: 'leave' });
  peer.data.district = district;
  peer.data.room = room;
  peers.add(peer);
  peer.sendText(JSON.stringify({ type: 'welcome', id: peer.data.id, players }));
  return true;
}

function receive(peer: Peer, message: WorldMessage) {
  const client = peer.data;
  if (message.type === 'ping') return peer.sendText('{"type":"pong"}');
  if (client.spectator) return;
  if (message.type === 'chat') {
    if (client.player && ++client.limits.chats <= 3) announce(peer, message);
    return;
  }
  if (message.type === 'join' && ++client.limits.joins > 3) return;
  const { pose } = message;
  const profile = message.type === 'join' ? message.profile : client.player?.profile;
  if (!profile) return;
  const room = pose.room ?? '';
  const crossing = !present(peer, pose.district, room);
  if (crossing && (++client.limits.transfers > 4 || !enter(peer, pose.district, room))) return;
  client.player = { id: client.id, profile, pose };
  announce(peer, crossing ? { type: 'join', profile, pose } : message);
}

export const worldSocket = {
  maxPayloadLength: 64 * 1024,
  backpressureLimit: 4 * 1024 * 1024,
  closeOnBackpressureLimit: true,
  idleTimeout: 60,
  open(peer) {
    enter(peer, peer.data.district, peer.data.room);
  },
  message(peer, data) {
    if (!peers.has(peer)) return;
    if (performance.now() >= peer.data.limits.expires) peer.data.limits = messageLimits();
    if (++peer.data.limits.messages > 48) return peer.close(1008, 'Too many messages');
    if (typeof data !== 'string') return peer.close(1003, 'Expected JSON');
    let raw: unknown;
    try {
      raw = JSON.parse(data);
    } catch {
      return peer.close(1007, 'Invalid JSON');
    }
    const parsed = worldMessage.safeParse(raw);
    if (!parsed.success) return peer.close(1008, 'Invalid message');
    receive(peer, parsed.data);
  },
  close(peer) {
    peers.delete(peer);
    if (peer.data.player) announce(peer, { type: 'leave' });
  },
} satisfies WebSocketHandler<Client>;
