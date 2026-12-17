import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/config/db';
import { projects, user } from '../src/models';
import { issueAgentToken, type CliScope } from '../src/services/cli-auth';

test('domain permissions, DNS challenges and removal remain bound to the selected project', async () => {
  const owner = crypto.randomUUID();
  await db.insert(user).values({ id: owner, name: 'Domains', email: owner + '@example.test', workspaceSlug: owner });
  try {
    const [first, second] = await db.insert(projects).values([1, 2].map(repositoryId => ({
      userId: owner, name: 'domain-' + repositoryId, root: './', repository: 'example/site' + repositoryId,
      repositoryId, githubAccountId: '1', branch: 'main', private: false,
    }))).returning();
    async function client(projectId: string, scopes: CliScope[]) {
      const { token } = await issueAgentToken(owner, 'domain test', scopes, projectId, 1);
      const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
      return (id: string, body?: object) => app.request('/api/v1/cli/projects/' + id + '/domains', {
        method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body),
      });
    }
    const basic = await client(first.id, ['projects:read', 'deployments:production']);
    const reader = await client(first.id, ['domains:read']);
    const editor = await client(first.id, ['domains:read', 'domains:write']);
    const other = await client(second.id, ['domains:read', 'domains:write']);
    const add = { action: 'add', mode: 'cloudfront', hostname: 'Cli-' + owner + '.EXAMPLE.com.' };
    expect((await basic(first.id)).status).toBe(403);
    expect((await reader(first.id, add)).status).toBe(403);
    expect((await editor(second.id, add)).status).toBe(403);
    expect((await editor(first.id, { ...add, hostname: 'https://example.com/' })).status).toBe(400);
    const concurrent = await Promise.all([editor(first.id, add), editor(first.id, add)]);
    expect(concurrent.map(r => r.status).sort()).toEqual([200, 409]);
    const read = async () => (await (await reader(first.id)).json()).custom;
    const [row] = await read();
    expect(await concurrent.find(result => result.ok)!.json()).toEqual({ saved: true, id: row.id });
    expect(row.hostname).toBe('cli-' + owner + '.example.com');
    expect(row.ownership.name).toBe('_marcel.' + row.hostname);
    expect(row.ownership.value).toStartWith('marcel-verification=');
    expect(row.verified).toBe(false);
    expect(row.target).toBeNull();
    expect((await editor(first.id, { action: 'check', id: row.id })).status).toBe(422);
    expect((await editor(first.id, { action: 'primary', id: row.id })).status).toBe(409);
    const remove = { action: 'remove', id: row.id };
    expect((await other(second.id, remove)).status).toBe(404);
    expect((await editor(first.id, remove)).status).toBe(200);
    expect(await read()).toHaveLength(0);
    expect((await editor(first.id, add)).status).toBe(200);
    expect((await read())[0].ownership.value).not.toBe(row.ownership.value);
    expect((await editor(first.id, remove)).status).toBe(404);
    expect(await read()).toHaveLength(1);
  } finally {
    await db.delete(user).where(eq(user.id, owner));
  }
}, 60000);
