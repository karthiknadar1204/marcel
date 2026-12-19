import { z } from "zod";
import { poseSchema, profileSchema, type Player, type Pose, type Profile } from "./types";

const peer = z.object({ id: z.string(), profile: profileSchema, pose: poseSchema });
const message = z.discriminatedUnion("type", [
  z.object({ type: z.literal("welcome"), id: z.string(), players: z.array(peer) }),
  peer.extend({ type: z.literal("join") }),
  z.object({ type: z.literal("move"), id: z.string(), pose: poseSchema }),
  z.object({ type: z.literal("chat"), id: z.string(), text: z.string().max(200) }),
  z.object({ type: z.literal("leave"), id: z.string() }),
  z.object({ type: z.literal("refresh") }),
  z.object({ type: z.literal("pong") }),
]);

type Callbacks = {
  pose: () => Pose;
  join: (player: Player) => void;
  leave: (id: string) => void;
  move: (id: string, pose: Pose) => void;
  chat: (id: string, name: string, text: string) => void;
  change: (connected: boolean, players: Player[]) => void;
  refresh: () => void;
  resetChat: () => void;
};

export function connectWorld(origin: string, initial: Profile | null, events: Callbacks) {
  const peers = new Map<string, Player>();
  let profile = initial;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout>;
  let attempts = 0,
    lastSent = 0,
    lastSeen = 0;
  let online = false,
    closed = false,
    previous = "";
  const send = (value: unknown) => {
    if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 65536) return false;
    socket.send(JSON.stringify(value));
    return true;
  };
  function clear() {
    for (const id of peers.keys()) events.leave(id);
    peers.clear();
  }
  function join(p: Player) {
    peers.set(p.id, p);
    events.join(p);
  }
  function handle(event: MessageEvent) {
    const result = message.safeParse(JSON.parse(event.data));
    if (!result.success) return;
    const msg = result.data;
    lastSeen = performance.now();
    switch (msg.type) {
      case "welcome":
        clear();
        events.resetChat();
        for (const player of msg.players) join(player);
        if (!online && profile) send({ type: "join", profile, pose: events.pose() });
        if (attempts) events.refresh();
        online = true;
        attempts = 0;
        break;
      case "join":
        join(msg);
        break;
      case "move": {
        const p = peers.get(msg.id);
        if (p) {
          p.pose = msg.pose;
          events.move(msg.id, msg.pose);
        }
        return;
      }
      case "chat": {
        const p = peers.get(msg.id);
        if (p) events.chat(msg.id, p.profile.name, msg.text);
        return;
      }
      case "leave":
        peers.delete(msg.id);
        events.leave(msg.id);
        break;
      case "refresh":
        events.refresh();
        return;
      case "pong":
        return;
    }
    events.change(online, [...peers.values()]);
  }

  function open() {
    const url = new URL("/api/world/live", origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    if (initial === null) url.searchParams.set("watch", "1");
    url.searchParams.set("district", String(events.pose().district));
    const room = events.pose().room;
    if (room) url.searchParams.set("room", room);
    socket = new WebSocket(url);
    socket.onmessage = handle;
    lastSeen = performance.now();
    socket.onclose = () => {
      clear();
      online = false;
      if (closed) return;
      events.change(false, []);
      retry = setTimeout(open, Math.min(15000, 700 * 2 ** attempts++));
    };
  }

  open();
  const heartbeat = setInterval(() => {
    if (performance.now() - lastSeen > 35000) socket?.close();
    else send({ type: "ping" });
  }, 12000);

  return {
    move(pose: Pose, now: number) {
      if (!online || now - lastSent < 58) return;
      lastSent = now;
      const encoded = JSON.stringify(pose);
      if (encoded !== previous && send({ type: "move", pose })) previous = encoded;
    },
    update(next: Profile) {
      profile = next;
      if (online) send({ type: "join", profile, pose: events.pose() });
    },
    chat(text: string) {
      return online && send({ type: "chat", text });
    },
    dispose() {
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(retry);
      if (socket) {
        socket.onmessage = socket.onclose = null;
        socket.close();
      }
      clear();
    },
  };
}
