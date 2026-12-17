import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { cliTokens, projects, user } from '../src/models';

const base = '/api/v1/cli';
function post(path: string, input: unknown, extra: HeadersInit) {
  const headers = new Headers(extra);
  headers.set('content-type', 'application/json');
  return app.request(base + path, { method: 'POST', headers, body: JSON.stringify(input) });
}

test('device grants are single use, workspace bound, revocable and separate from browser sessions', async () => {
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  const suffix = crypto.randomUUID();
  const owner = await helpers.saveUser(helpers.createUser({ workspaceSlug: suffix, email: suffix + '@example.test' }));
  try {
    const { headers } = await helpers.login({ userId: owner.id });
    const { code, device } = await (await post('/device', {}, {})).json();
    const exchange = () => post('/device/token', { device }, {});
    const approval = { code, decision: 'approve' };
    expect((await exchange()).status).toBe(200);
    expect((await post('/device/decision', approval, {})).status).toBe(401);
    headers.set('origin', 'https://invalid.example');
    expect((await post('/device/decision', approval, headers)).status).toBe(403);
    headers.set('origin', new URL(process.env.BETTER_AUTH_URL!).origin);
    expect((await post('/device/decision', approval, headers)).status).toBe(200);
    expect((await post('/device/decision', approval, headers)).status).toBe(422);
    const responses = await Promise.all([exchange(), exchange()]);
    expect(responses.map(item => item.status).sort()).toEqual([200, 422]);
    const { token } = await responses.find(item => item.ok)!.json();
    const bearer = { authorization: 'Bearer ' + token };
    const me = await app.request(base + '/me', { headers: bearer });
    expect((await me.json()).workspace).toBe(suffix);
    expect((await app.request('/api/projects', { headers: bearer })).status).toBe(401);
    const [project] = await db.insert(projects).values({ userId: owner.id, name: suffix, root: './',
      repositoryId: 1, githubAccountId: '1', repository: 'example/test', private: false, branch: 'main' }).returning();
    const scoped = await (await post('/device', { projectId: project.id }, {})).json();
    expect(new URL(scoped.verificationUrl).searchParams.get('project')).toBe(project.id);
    const decision = { code: scoped.code, decision: 'production' };
    expect((await post('/device/decision', decision, headers)).status).toBe(422);
    expect((await post('/device/decision', { ...decision, projectId: project.id }, headers)).status).toBe(200);
    const grant = await (await post('/device/token', { device: scoped.device }, {})).json();
    const session = { authorization: 'Bearer ' + grant.token };
    const scopedMe = await (await app.request(base + '/me', { headers: session })).json();
    expect(scopedMe.projectId).toBe(project.id);
    expect(Date.parse(scopedMe.expiresAt) - Date.now()).toBeLessThanOrEqual(3_601_000);
    expect(scopedMe.scopes).toContain('deployments:production');
    expect(scopedMe.scopes).toContain('environment:write');
    expect(scopedMe.scopes).toContain('domains:read');
    expect(scopedMe.scopes).toContain('observability:read');
    expect(scopedMe.scopes).not.toContain('domains:write');
    expect((await app.request(base + '/tokens', { headers: session })).status).toBe(403);
    expect((await post('/logout', {}, session)).status).toBe(200);
    const domainGrant = await (await post('/device', { projectId: project.id }, {})).json();
    const domainDecision = { code: domainGrant.code, decision: 'domains', projectId: project.id };
    expect((await post('/device/decision', domainDecision, headers)).status).toBe(200);
    const domainToken = await (await post('/device/token', { device: domainGrant.device }, {})).json();
    const domainAuth = { authorization: 'Bearer ' + domainToken.token };
    const domainMe = await (await app.request(base + '/me', { headers: domainAuth })).json();
    expect(domainMe.scopes).not.toContain('deployments:production');
    expect(domainMe.scopes).toContain('domains:write');
    expect((await post('/logout', {}, domainAuth)).status).toBe(200);
    const agent = { name: 'test', days: 1, scopes: ['projects:read'], projectId: project.id };
    expect((await post('/tokens', { ...agent, scopes: ['domains:read', 'domains:write'] }, bearer)).status).toBe(403);
    expect((await post('/tokens', { ...agent, scopes: ['tokens:manage'] }, bearer)).status).toBe(400);
    expect((await post('/tokens', { ...agent, scopes: ['deployments:production'] }, bearer)).status).toBe(403);
    expect((await post('/tokens', { ...agent, scopes: ['deployments:preview'] }, bearer)).status).toBe(400);
    const key = await (await post('/tokens', agent, bearer)).json();
    const restricted = { authorization: 'Bearer ' + key.token };
    expect((await app.request(base + '/me', { headers: restricted })).status).toBe(200);
    expect((await post('/tokens', agent, restricted)).status).toBe(403);
    const request = (path: string) => app.request(base + '/projects/' + path, { headers: restricted });
    expect((await request(project.id)).status).toBe(200);
    expect((await request(crypto.randomUUID())).status).toBe(403);
    expect((await request(project.id + '/deployments')).status).toBe(403);
    expect((await request(project.id + '/deployments/' + crypto.randomUUID() + '/events')).status).toBe(403);
    expect((await app.request(base + '/tokens', { headers: restricted })).status).toBe(403);
    const list = await (await app.request(base + '/tokens', { headers: bearer })).text();
    expect(list).not.toContain(key.token);
    expect((await post('/tokens/' + key.id + '/revoke', {}, bearer)).status).toBe(200);
    expect((await app.request(base + '/me', { headers: restricted })).status).toBe(401);
    const expiring = await (await post('/tokens', agent, bearer)).json();
    await db.update(cliTokens).set({ expiresAt: new Date(0) }).where(eq(cliTokens.id, expiring.id));
    expect((await app.request(base + '/me', { headers: { authorization: 'Bearer ' + expiring.token } })).status).toBe(401);
    expect((await post('/tokens/' + expiring.id + '/revoke', {}, bearer)).status).toBe(200);
    expect((await post('/logout', {}, bearer)).status).toBe(200);
    expect((await db.select().from(cliTokens).where(eq(cliTokens.userId, owner.id)))).toHaveLength(0);
    const denied = await (await post('/device', {}, {})).json();
    expect((await post('/device/decision', { code: denied.code, decision: 'deny' }, headers)).status).toBe(200);
    expect(await (await post('/device/token', { device: denied.device }, {})).json()).toEqual({ status: 'denied' });
  } finally {
    await db.delete(user).where(eq(user.id, owner.id));
  }
}, 60_000);
