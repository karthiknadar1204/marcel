import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { inArray, eq, sql } from 'drizzle-orm';
import { Resolver } from 'node:dns/promises';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { deployments, domains, productionRoutes, projects, user } from '../src/models';
import { pendingDomains } from '../src/repositories/domain';
import { domainRequest } from '../src/validators/domain';
import { cloudFrontChallenge, hasAddress, verifyChallenge, verifyOwnership } from '../src/services/domain-dns';

test('normalizes hostnames, rejects invalid targets and prohibits arbitrary redirect URLs', () => {
  const add = (hostname: string) => domainRequest.safeParse({ action: 'add', hostname, mode: 'cloudfront' });
  expect(add(' WWW.Example.COM. ').data).toMatchObject({ hostname: 'www.example.com' });
  expect(add('*.EXAMPLE.COM').data).toMatchObject({ hostname: '*.example.com' });
  expect(add('*.co.uk').success).toBe(false);
  expect(add('foo.*.example.com').success).toBe(false);
  expect(add('bücher.de').data).toMatchObject({ hostname: 'xn--bcher-kva.de' });
  for (const bad of ['co.uk', 'localhost', '127.0.0.1', 'example.com/path', 'https://example.com', 'project.cloudfront.net',
    'a.lambda-url.ap-southeast-2.on.aws', 'foo..com', 'example.com..', 'foo.com@other.com', 'foo.com:443']) {
    expect(add(bad).success).toBe(false);
  }
  expect(domainRequest.safeParse({ action: 'redirect', id: crypto.randomUUID(), enabled: true, target: 'outside.com' }).success).toBe(false);
});

test('only managed root domains require the CloudFront TXT step', () => {
  const target = 'group.cloudfront.net';
  const challenge = cloudFrontChallenge({ hostname: 'shop.co.uk', mode: 'cloudfront' }, target);
  expect(challenge).toEqual({ name: '_cf-challenge.shop.co.uk', value: target });
  expect(cloudFrontChallenge({ hostname: 'www.shop.co.uk', mode: 'cloudfront' }, target)).toBeNull();
  expect(cloudFrontChallenge({ hostname: '*.shop.co.uk', mode: 'cloudfront' }, target)).toBeNull();
  expect(cloudFrontChallenge({ hostname: 'shop.co.uk', mode: 'self-hosted' }, target)).toBeNull();
});

const dnsmasq = process.env.TEST_DNSMASQ;
function startDns(port: number, token: string, target: string) {
  const dns = Bun.spawn(['sh', '-c', 'ulimit -n 1024 && exec "$@"', 'dns', dnsmasq!, '--no-daemon', '--no-resolv', '--no-hosts', '--conf-file=/dev/null',
    '--bind-interfaces', '--listen-address=127.0.0.1', '--port=' + port, '--local=/example.org/',
    '--host-record=v4.example.com,192.0.2.1', '--host-record=v6.example.com,2001:db8::1',
    '--txt-record=_marcel.docs.example.com,marcel-verification=' + token,
    '--txt-record=_cf-challenge.example.com,' + target], { stderr: 'pipe' });
  const resolver = new Resolver({ timeout: 1000, tries: 2 });
  resolver.setServers(['127.0.0.1:' + port]);
  return { dns, resolver };
}

test.skipIf(!dnsmasq)('checks fresh DNS after stale ownership and CloudFront records and requires a routed address', async () => {
  const row = { hostname: 'docs.example.com', token: crypto.randomUUID() };
  const challenge = cloudFrontChallenge({ hostname: 'example.com', mode: 'cloudfront' }, 'group.cloudfront.net')!;
  const port = 20000 + Math.floor(Math.random() * 30000);
  const stale = startDns(port, crypto.randomUUID(), 'old.cloudfront.net');
  const fresh = startDns(port + 1, row.token, 'GROUP.cloudfront.net.');
  const resolvers = [stale.resolver, fresh.resolver];
  try {
    for (const resolver of resolvers) {
      for (let i = 0; i < 20; i++) {
        if (await resolver.resolveTxt('_marcel.' + row.hostname).catch(() => null)) break;
        await Bun.sleep(50);
      }
    }
    await expect(verifyOwnership(row, [stale.resolver])).rejects.toMatchObject({ status: 422 });
    await verifyOwnership(row, resolvers);
    await expect(verifyOwnership({ ...row, token: crypto.randomUUID() }, resolvers)).rejects.toMatchObject({ status: 422 });
    await verifyChallenge(challenge, resolvers);
    await expect(verifyChallenge({ ...challenge, value: 'wrong.cloudfront.net' }, resolvers)).rejects.toMatchObject({ status: 422 });
    await expect(verifyChallenge({ ...challenge, name: '_cf-challenge.example.org' }, resolvers)).rejects.toThrow('_cf-challenge');
    expect(await hasAddress('example.org', resolvers)).toBe(false);
    expect(await hasAddress('v4.example.com', resolvers)).toBe(true);
    expect(await hasAddress('v6.example.com', resolvers)).toBe(true);
  } finally {
    stale.dns.kill();
    fresh.dns.kill();
    await Promise.all([stale.dns.exited, fresh.dns.exited]);
  }
});

test.skipIf(!process.env.TEST_MARCEL_FEATURES)('project domain API enforces ownership and releases claims', async () => {
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  await db.insert(user).values(ids.map(id => ({ id, name: 'DNS test', email: id + '@example.test', workspaceSlug: id })));
  try {
    const [one, two] = await db.insert(projects).values(ids.map(userId => ({
      userId, name: 'domain-check', githubAccountId: '1', repositoryId: 123, repository: 'example/site',
      branch: 'main', root: './', private: false,
    }))).returning();
    const { headers } = await helpers.login({ userId: one.userId });
    const other = await helpers.login({ userId: two.userId });
    for (const h of [headers, other.headers]) h.set('content-type', 'application/json');
    const project = '/api/projects/' + one.id;
    const path = project + '/domains';
    const post = (body: object, session: Headers) =>
      app.request(path, { method: 'POST', headers: session, body: JSON.stringify(body) });
    const read = async () => (await (await app.request(path, { headers })).json()).custom;
    const hostname = 'test-' + crypto.randomUUID() + '.example.com';
    const add = { action: 'add', hostname, mode: 'cloudfront' };
    expect((await app.request(path)).status).toBe(401);
    expect((await post(add, other.headers)).status).toBe(404);
    expect((await post(add, headers)).status).toBe(200);
    expect((await post(add, headers)).status).toBe(409);
    expect((await post({ ...add, hostname: '*.' + hostname }, headers)).status).toBe(422);
    const [domain] = await read();
    expect(domain).toMatchObject({ active: false, verified: false, target: null, provisioned: false, zone: 'example.com',
      challenge: null, ownership: { name: '_marcel.' + hostname } });
    expect((await post({ action: 'check', id: domain.id }, headers)).status).toBe(422);
    expect((await post({ action: 'primary', id: domain.id }, headers)).status).toBe(409);
    expect((await post({ action: 'redirect', id: domain.id, enabled: true }, headers)).status).toBe(409);
    expect((await post({ action: 'remove', id: domain.id }, other.headers)).status).toBe(404);
    expect((await app.request(project, { method: 'DELETE', headers: other.headers })).status).toBe(404);
    const [second] = await db.insert(domains).values({ projectId: two.id, hostname, mode: 'self-hosted' }).returning();
    expect(second.token).not.toBe(domain.ownership.value.split('=')[1]);
    await db.update(domains).set({ verifiedAt: new Date() }).where(eq(domains.id, second.id));
    await expect(db.update(domains).set({ verifiedAt: new Date() }).where(eq(domains.id, domain.id)).execute()).rejects.toThrow();
    await db.delete(domains).where(eq(domains.id, second.id));
    expect((await post({ action: 'remove', id: domain.id }, headers)).status).toBe(200);
    expect(await read()).toEqual([]);
    expect((await post(add, headers)).status).toBe(200);
    const [reassigned] = await read();
    expect(reassigned.ownership.value).not.toBe(domain.ownership.value);
    const queued = async () => (await pendingDomains()).some(row => row.id === reassigned.id);
    const update = (state: Partial<typeof domains.$inferInsert>) =>
      db.update(domains).set(state).where(eq(domains.id, reassigned.id));
    const verifiedAt = new Date();
    await update({ verifiedAt });
    expect(await queued()).toBe(false);
    await update({ verifiedAt: null });

    const [release] = await db.insert(deployments).values({
      projectId: one.id, repository: one.repository, repositoryId: one.repositoryId, commitSha: 'a'.repeat(40),
      root: './', status: 'ready', environment: 'production', branch: 'main', trigger: 'manual', framework: 'Static HTML',
      commitMessage: 'Domain test', startedAt: sql`now()`, finishedAt: sql`now()`,
    }).returning();
    const host = one.id + '.cloudfront.net';
    await db.insert(productionRoutes).values({ projectId: one.id, host, currentId: release.id });
    expect(await queued()).toBe(false);
    await update({ verifiedAt });
    expect(await queued()).toBe(true);
    await update({ verifiedAt: new Date(Date.now() - 73 * 3600000) });
    expect(await queued()).toBe(false);
    await update({ verifiedAt, tenantId: 'dt_test', tls: 'issued' });
    expect(await queued()).toBe(true);
    await update({ tls: 'active', routing: true });
    expect(await queued()).toBe(false);
    expect((await post({ action: 'primary', id: reassigned.id }, headers)).status).toBe(200);
    const production = async () => (await (await app.request(path, { headers })).json()).production;
    expect(await production()).toMatchObject({ url: 'https://' + hostname, generatedUrl: 'https://' + host });
    const list = await (await app.request('/api/projects', { headers })).json();
    expect(list.projects[0].productionUrl).toBe('https://' + hostname);
    await db.update(domains).set({ routing: false }).where(eq(domains.id, reassigned.id));
    expect((await production()).url).toBe('https://' + host);
    expect(await queued()).toBe(true);
    await update({ verifiedAt: null, tenantId: null });
    expect((await app.request(project, { method: 'DELETE', headers })).status).toBe(204);
    expect((await app.request(project, { headers })).status).toBe(404);
    expect(await queued()).toBe(false);
    expect(await db.select().from(domains).where(eq(domains.projectId, one.id))).toHaveLength(0);
  } finally {
    await db.delete(user).where(inArray(user.id, ids));
  }
}, 60000);
