import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { trackerTarget, trackerEdit, applyTracker } from '../dist/config/tracker.js';

function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(), 'marcel-tracker-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function install(file) {
  const edit = trackerEdit(file, 'https://events.example.com', 'public_id', 'example.com', false);
  applyTracker(file, edit.content);
}

test('Next.js source layouts keep directives and reuse Script across repeated setup', t => {
  const dir = checkout(t);
  const layout = join(dir, 'src/app/layout.tsx');
  mkdirSync(join(dir, 'src/app'), { recursive: true });
  const source = '"use client";\r\nimport Script from "next/script";\r\nexport default () => <html><body>Blog</body></html>;\r\n';
  writeFileSync(layout, source);
  const file = trackerTarget(dir, './', 'Next.js');
  const edit = trackerEdit(file, 'https://events.example.com', 'public_id', 'example.com', false);
  assert.equal(readFileSync(layout, 'utf8'), source);
  assert.equal(edit.changes.length, 1);
  assert.match(edit.snippet, /^<Script /);
  install(file);
  const again = trackerTarget(dir, './', 'Next.js');
  assert.equal(again.source.split('next/script').length, 2);
  assert.ok(again.source.startsWith('"use client";\r\n'));
  assert.equal(trackerEdit(again, 'https://events.example.com', 'public_id', 'example.com', false).changes.length, 0);
  assert.throws(() => trackerEdit(again, 'https://events.example.com', 'other_id', 'example.com', false), { code: 'TRACKER_EXISTS' });
  const preview = trackerEdit(again, 'https://events.example.com', 'preview_id', 'preview.example.com', false);
  assert.match(preview.snippet, /script\.js\?site=preview_id/);
  applyTracker(again, preview.content);
  const both = trackerTarget(dir, './', 'Next.js');
  assert.equal(trackerEdit(both, 'https://events.example.com', 'preview_id', 'preview.example.com', false).changes.length, 0);
  assert.equal(trackerEdit(both, 'https://events.example.com', 'public_id', 'example.com', false).changes.length, 0);
});

test('static setup guards symlinks, traversal, ambiguous pages and concurrent edits', t => {
  const dir = checkout(t);
  mkdirSync(join(dir, 'web'));
  const file = join(dir, 'web/index.html');
  writeFileSync(file, '<body></body><body></body>');
  assert.throws(() => install(trackerTarget(dir, 'web', 'Vite')), { code: 'MANUAL_SETUP' });
  writeFileSync(file, '<html><body>test</body></html>');
  const target = trackerTarget(dir, 'web', 'Vite');
  assert.match(trackerEdit(target, 'https://events.example.com', 'public_id', 'example.com', true).snippet, /data-cookieless/);
  writeFileSync(file, 'new contents');
  assert.throws(() => install(target), { code: 'FILE_CHANGED' });
  assert.equal(readFileSync(file, 'utf8'), 'new contents');
  symlinkSync(file, join(dir, 'index.html'));
  assert.throws(() => trackerTarget(dir, '.', 'Vite'), { code: 'UNSAFE_PATH' });
  assert.throws(() => trackerTarget(dir, '..', 'Vite'), { code: 'UNSAFE_PATH' });
});
