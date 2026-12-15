import { websocket } from '@hono/bun';
import type { WSContext, WSEvents } from 'hono/ws';
import { worldMessage, type PlayerPose, type PlayerProfile, type WorldMessage } from '../validators/world';

interface Player {
  id: string;
  profile: PlayerProfile;
  pose: PlayerPose;
}

interface Peer {
  id: string;
  socket: WSContext;
  district: number;
  player: Player | null;
}

const peers = new Map<string, Peer>();
const capacity = 64;

export const worldSocket = {
  ...websocket,
  maxPayloadLength: 64 * 1024,
  backpressureLimit: 4 * 1024 * 1024,
  closeOnBackpressureLimit: true,
  idleTimeout: 60,
};

function announce(peer: Peer, message: WorldMessage | { type: 'leave' }) {
  const data = JSON.stringify({ ...message, id: peer.id });
  for (const other of peers.values()) {
    if (other !== peer && other.district === peer.district) other.socket.send(data);
  }
}

export function refreshStudios() {
  for (const peer of peers.values()) peer.socket.send('{"type":"refresh"}');
}

function enter(peer: Peer, district: number) {
  const players: Player[] = [];
  let occupants = 0;
  for (const other of peers.values()) {
    if (other === peer || other.district !== district) continue;
    occupants++;
    if (other.player) players.push(other.player);
  }
  if (occupants >= capacity || (!peers.has(peer.id) && peers.size >= 512)) {
    peer.socket.close(1013, 'District full');
    return false;
  }
  if (peer.player) announce(peer, { type: 'leave' });
  peer.district = district;
  peers.set(peer.id, peer);
  peer.socket.send(JSON.stringify({ type: 'welcome', id: peer.id, players }));
  return true;
}

function receive(peer: Peer, message: WorldMessage) {
  if (message.type === 'ping') return peer.socket.send('{"type":"pong"}');
  if (message.type === 'chat') {
    if (peer.player) announce(peer, message);
    return;
  }
  const { pose } = message;
  const profile = message.type === 'join' ? message.profile : peer.player?.profile;
  if (!profile) return;
  const crossing = pose.district !== peer.district;
  if (crossing && !enter(peer, pose.district)) return;
  peer.player = { id: peer.id, profile, pose };
  announce(peer, crossing ? { type: 'join', profile, pose } : message);
}

export function liveEvents(district: number): WSEvents {
  const id = crypto.randomUUID();
  let nextSecond = 0;
  let messages = 0;
  let chats = 0;
  let joins = 0;
  let transfers = 0;
  return {
    onOpen(_, socket) {
      enter({ id, socket, district, player: null }, district);
    },
    onMessage({ data }, socket) {
      const peer = peers.get(id);
      if (!peer) return;
      const now = performance.now();
      if (now >= nextSecond) {
        nextSecond = now + 1000;
        messages = chats = joins = transfers = 0;
      }
      if (++messages > 48) return socket.close(1008, 'Too many messages');
      if (typeof data !== 'string') return socket.close(1003, 'Expected JSON');
      let raw: unknown;
      try {
        raw = JSON.parse(data);
      } catch {
        return socket.close(1007, 'Invalid JSON');
      }
      const parsed = worldMessage.safeParse(raw);
      if (!parsed.success) return socket.close(1008, 'Invalid message');
      const message = parsed.data;
      if (message.type === 'chat' && ++chats > 3) return;
      if (message.type === 'join' && ++joins > 3) return;
      if ('pose' in message && message.pose.district !== peer.district && ++transfers > 2) return;
      receive(peer, message);
    },
    onClose() {
      const peer = peers.get(id);
      peers.delete(id);
      if (peer?.player) announce(peer, { type: 'leave' });
    },
  };
}
