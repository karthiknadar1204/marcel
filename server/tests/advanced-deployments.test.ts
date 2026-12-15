import { expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { db } from '../src/config/db';
import { buildJobs, deployments, productionReleases, productionRoutes, projects, projectVariables, requests, user } from '../src/models';
import { saveBuildSettings } from '../src/services/build-settings';
import { onlySiblingApps } from '../src/services/changed-paths';
import { detectBuild } from '../src/services/framework';
import { redeploy } from '../src/services/redeploy';
import { evaluateRelease, rollbackReason } from '../src/services/rollback';
import { buildSettings } from '../src/validators/build';

const policy = { threshold: 50, minimum: 10, minutes: 2 };

test('rollback needs sustained failures and enough traffic', () => {
  const failed = { total: 8, errors: 5 };
  expect(rollbackReason(policy, [failed])).toBeNull();
  expect(rollbackReason(policy, [failed, { total: 1, errors: 1 }])).toBeNull();
  expect(rollbackReason(policy, [failed, { total: 5, errors: 1 }])).toBeNull();
  expect(rollbackReason(policy, [failed, failed])).toContain('10 of 16');
});

test('build settings allow package scripts and reject shell syntax and unsafe paths', () => {
  expect(buildSettings.parse({ build: 'pnpm run build:site', output: 'dist/web', node: '24' }).minutes).toBe(10);
  for (const input of [{ minutes: 0 }, { minutes: 31 }, { build: 'npm run build && echo hello' }, { output: '../dist' },
    { checks: ['--version'] }, { rollback: { ...policy, minimum: 0 } }]) expect(buildSettings.safeParse(input).success).toBe(false);
  expect(detectBuild([{ files: new Set(), pkg: { dependencies: { '@docusaurus/core': '3' } } }]).outputDirectory).toBe('build');
});

test('shared, renamed, truncated and divergent changes always build', () => {
  const sibling = { filename: 'apps/server/src/index.ts' };
  const changed = (files: object[]) => onlySiblingApps('apps/web', { status: 'ahead', files });
  expect(changed([sibling])).toBe(true);
  expect(changed([{ ...sibling, previous_filename: 'apps/web/file.ts' }])).toBe(false);
  expect(changed([sibling, { filename: 'packages/ui/index.ts' }])).toBe(false);
  expect(changed(Array(300).fill(sibling))).toBe(false);
  expect(onlySiblingApps('apps/web', { status: 'diverged', files: [sibling] })).toBe(false);
});

test.skipIf(!process.env.TEST_MARCEL_FEATURES)('Neon redeploys exact commits and rolls back only the unhealthy current release', async () => {
  const owner = crypto.randomUUID();
  await db.insert(user).values({ id: owner, name: 'Release checks', email: owner + '@example.test', workspaceSlug: owner });
  try {
    const [project] = await db.insert(projects).values({
      userId: owner, name: 'advanced', githubAccountId: '1', repositoryId: 123, repository: 'example/site',
      branch: 'main', root: './', private: false,
    }).returning();
    const projectId = project.id;
    const settings = buildSettings.parse({ rollback: policy, checks: ['lint'] });
    await saveBuildSettings(owner, projectId, { action: 'save', settings, updatedAt: project.updatedAt.toISOString() });
    const [first, second] = await db.insert(deployments).values(['1', '2'].map(n => ({
      projectId, repository: project.repository, repositoryId: project.repositoryId, commitSha: n.repeat(40), root: 'apps/site',
      status: 'ready' as const, environment: 'production' as const, branch: 'main', trigger: 'manual' as const,
      framework: 'Static HTML', outputDirectory: '.', commitMessage: n, startedAt: sql`now()`, finishedAt: sql`now()`,
    }))).returning();
    await db.insert(productionRoutes).values({ projectId, host: owner + '.example.test', currentId: second.id, revision: 1 });
    await db.insert(productionReleases).values({ projectId, deploymentId: second.id, revision: 1, previousId: first.id,
      action: 'deploy', autoAssign: true, actorId: owner, createdAt: sql`now() - interval '5 minutes'` });
    const origin = 'production.example.test';
    const checkedAt = new Date();
    await db.insert(requests).values(Array.from({ length: 12 }, (_, i) => ({
      projectId, deploymentId: second.id, requestId: crypto.randomUUID(), status: 500, host: origin, invocation: 50,
      startedAt: sql`date_trunc('minute', ${checkedAt.toISOString()}::timestamptz - interval '30 seconds') - make_interval(secs => ${i < 6 ? 20 : 80})`,
    })));
    const route = async () => (await db.select().from(productionRoutes).where(eq(productionRoutes.projectId, projectId)))[0];
    await evaluateRelease(projectId, first.id, origin, checkedAt);
    await evaluateRelease(projectId, second.id, 'preview.example.test', checkedAt);
    expect((await route()).currentId).toBe(second.id);
    await evaluateRelease(projectId, second.id, origin, checkedAt);
    expect(await route()).toMatchObject({ currentId: first.id, autoAssign: false, revision: 2 });
    await db.insert(projectVariables).values({ projectId, target: 'preview', key: 'SITE', encryptedValue: owner });
    await saveBuildSettings(owner, projectId, { action: 'clear' });
    const input = { deploymentId: second.id, environment: 'preview' as const, requestId: crypto.randomUUID(), stageOnly: false, restoreCache: false };
    await expect(redeploy(crypto.randomUUID(), projectId, input)).rejects.toThrow('Project not found');
    const id = await redeploy(owner, projectId, input);
    expect(await redeploy(owner, projectId, input)).toBe(id);
    const [build] = await db.select().from(deployments).where(eq(deployments.id, id));
    expect(build).toMatchObject({ rebuiltFromId: second.id, root: 'apps/site', commitSha: second.commitSha,
      environment: 'preview', buildSettings: { checks: ['lint'], restoreCache: false } });
    expect(build.buildSettings?.cacheId).not.toBe(project.cacheId);
    const [job] = await db.select().from(buildJobs).where(eq(buildJobs.deploymentId, id));
    expect(job.variables).toEqual([{ key: 'SITE', encryptedValue: owner }]);
  } finally {
    await db.delete(user).where(eq(user.id, owner));
  }
}, 35000);
