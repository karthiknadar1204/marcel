import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/config/db';
import { projects, projectVariables, user } from '../src/models';
import { issueAgentToken, type CliScope } from '../src/services/cli-auth';
import { decryptVariables } from '../src/workers/build-input';

test('CLI changes are scoped, encrypted, atomic and safe under concurrent edits', async () => {
  const owner = crypto.randomUUID();
  await db.insert(user).values({ id: owner, name: 'Variables', email: owner + '@example.test', workspaceSlug: owner });
  try {
    const [project] = await db.insert(projects).values({
      userId: owner, name: 'variables', root: './', repository: 'example/site', repositoryId: 1, githubAccountId: '1',
      branch: 'main', private: false,
    }).returning();
    const path = '/api/v1/cli/projects/' + project.id + '/environment';
    const grant = async (scopes: CliScope[]) => {
      const { token } = await issueAgentToken(owner, 'variables', scopes, project.id, 1);
      return { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    };
    const reader = await grant(['environment:read']);
    const preview = await grant(['environment:read', 'environment:write']);
    const full = await grant(['environment:read', 'environment:write', 'deployments:production']);
    const other = await grant(['projects:read']);
    const read = async () => (await app.request(path, { headers: reader })).json();
    const send = (headers: HeadersInit, body: object) =>
      app.request(path, { method: 'POST', headers, body: JSON.stringify(body) });
    expect((await app.request(path, { headers: other })).status).toBe(403);
    expect((await app.request(path.replace(project.id, crypto.randomUUID()), { headers: full })).status).toBe(403);
    const secret = crypto.randomUUID();
    const original = { key: 'SECRET', value: secret };
    const initial = { action: 'add', revision: (await read()).revision, target: 'both', dryRun: false, entries: [original] };
    expect((await send(reader, initial)).status).toBe(403);
    expect((await send(preview, initial)).status).toBe(403);
    expect((await send(preview, { ...initial, target: 'production' })).status).toBe(403);
    expect((await send(full, { ...initial, entries: [original, original] })).status).toBe(400);
    expect((await send(full, { ...initial, dryRun: true, entries: [{ key: 'SECRET' }] })).status).toBe(200);
    expect((await read()).variables).toEqual([]);
    const added = await send(full, initial);
    expect(added.status).toBe(200);
    expect(await added.text()).not.toContain(secret);
    expect((await send(full, { ...initial, action: 'set' })).status).toBe(409);
    const shared = await read();
    expect(shared.variables).toEqual([{ key: 'SECRET', target: 'both' }]);
    const input = { ...initial, target: 'preview', revision: shared.revision, entries: [
      { key: 'OTHER', value: 'x'.repeat(10_000) }, { key: 'SECRET', value: 'preview' },
    ] };
    expect((await send(preview, input)).status).toBe(409);
    expect(await read()).toEqual(shared);
    const changes = await Promise.all([send(preview, { ...input, action: 'set' }), send(preview, { ...input, action: 'set' })]);
    expect(changes.map(response => response.status).sort()).toEqual([200, 409]);
    const rows = await db.select().from(projectVariables).where(eq(projectVariables.projectId, project.id));
    expect(rows).toHaveLength(3);
    expect(rows.every(row => !row.encryptedValue.includes(secret))).toBe(true);
    const decrypt = (target: string) => decryptVariables(rows.filter(row => row.target === target), process.env.PROJECT_ENCRYPTION_KEY!);
    expect((await decrypt('production')).SECRET === secret).toBe(true);
    expect((await decrypt('preview')).SECRET).toBe('preview');
    const remove = { action: 'remove', dryRun: false, target: 'preview', revision: (await read()).revision,
      entries: [{ key: 'SECRET' }, { key: 'OTHER' }] };
    expect((await send(preview, remove)).status).toBe(200);
    expect((await read()).variables).toEqual([{ key: 'SECRET', target: 'production' }]);
    expect((await send(preview, { ...remove, revision: (await read()).revision })).status).toBe(404);
  } finally {
    await db.delete(user).where(eq(user.id, owner));
  }
}, 60_000);
