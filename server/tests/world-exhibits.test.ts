import { expect, test } from 'bun:test';
import { studioCreate, studioPatch } from '../src/validators/world';

const screen = {
  kind: 'screen' as const, x: 3, z: -2, turn: 1, note: 'Watch the demo',
  url: 'https://www.youtube.com/watch?v=example&t=50',
};

test('studio create and layout updates preserve exhibit links and notes', () => {
  const furniture = [screen, { kind: 'plant' as const, x: 0, z: -1, turn: 0, note: 'Our first plant' }];
  const studio = { name: 'Demo', description: '', color: '#337799', category: 'saas' as const, url: 'https://example.org', furniture };
  expect(studioCreate.parse(studio)).toEqual(studio);
  expect(studioPatch.parse({ furniture })).toEqual({ furniture });
});

test('public exhibits reject unsafe links, oversized layouts and hidden characters', () => {
  const valid = (piece: object) => studioPatch.safeParse({ furniture: [{ ...screen, ...piece }] }).success;
  for (const url of [
    'https://local.test', 'https://localhost', 'https://127.0.0.1', 'https://example.org:8443',
    'https://abc@example.org', 'https://example.org\\@demo.com', 'https://example.org/\n',
    'javascript:alert(1)', 'data:text/html,hello', 'https://example.com/' + 'x'.repeat(512),
  ]) expect(valid({ url })).toBe(false);
  for (const note of [' ', 'Hide\u202eURL', 'x'.repeat(161)]) expect(valid({ note })).toBe(false);
  expect(studioPatch.safeParse({ furniture: Array(7).fill(screen) }).success).toBe(false);
});
