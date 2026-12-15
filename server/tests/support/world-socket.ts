import type { WorldMessage } from '../../src/validators/world';

const origin = new URL(process.env.BETTER_AUTH_URL!).origin;

export function openPlayer(base: string, district: number, room?: string) {
  const options: Bun.WebSocketOptions = { headers: { Origin: origin } };
  const url = new URL(base);
  url.searchParams.set('district', String(district));
  if (room) url.searchParams.set('room', room);
  const socket: WebSocket = Reflect.construct(WebSocket, [url.href, options]);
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
