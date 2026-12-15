import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../src/config/db';
import { branchRoutes, deployments, productionRoutes, projects, user } from '../src/models';
import { handleDelivery } from '../src/services/github-delivery';
import { installationSource } from '../src/services/github-source';

const database = process.env.TEST_BRANCH;
const installationId = Number(process.env.TEST_INSTALLATION_ID);
const repository = process.env.TEST_PUSH_REPOSITORY;
const repositoryId = Number(process.env.TEST_PUSH_REPOSITORY_ID);
const preview = process.env.TEST_PREVIEW_BRANCH;

test.skipIf(!database || !installationId || !repository || !repositoryId || !preview)(
  'pushes and pull requests share a preview while only the default branch schedules production', async () => {
    const { rows } = await db.$client.query("select current_setting('neon.branch_id') as id");
    expect(rows[0].id).toBe(database!);
    expect(await db.select().from(projects).where(eq(projects.repositoryId, repositoryId))).toHaveLength(0);
    const source = await installationSource(repository!, repositoryId, installationId);
    const main = await source.head('main');
    const head = await source.head(preview!);
    expect(head).not.toBe(main);
    const userId = crypto.randomUUID();
    const id = crypto.randomUUID();
    const event = { installationId, repository, repositoryId, branch: preview, sha: head, action: 'push' };
    const send = (fields: object) => handleDelivery({ id: crypto.randomUUID(), ...event, ...fields });
    const routes = () => db.select().from(branchRoutes).where(eq(branchRoutes.projectId, id));
    const builds = () => db.select().from(deployments).where(eq(deployments.projectId, id));
    try {
      await db.insert(user).values({ id: userId, name: 'GitHub', email: userId + '@example.test', workspaceSlug: userId });
      await db.insert(projects).values({
        id, userId, name: 'test-push', githubAccountId: '1', repositoryId, repository: repository!,
        githubInstallationId: installationId, branch: 'main', root: './', private: true,
      });
      await send({ installationId: installationId + 1 });
      await send({ sha: main });
      expect(await builds()).toHaveLength(0);
      const request = { id: crypto.randomUUID() };
      await send(request);
      await send(request);
      await send({ action: 'pull_request', pullRequest: 1 });
      const [first] = await builds();
      expect(first).toMatchObject({ environment: 'preview', commitSha: head, trigger: 'push' });
      expect(await routes()).toMatchObject([{ deploymentId: first!.id, pullRequest: 1 }]);
      await send({ action: 'close', pullRequest: 1 });
      expect(await routes()).toHaveLength(0);
      await send({ branch: 'main', sha: main });
      const all = await builds();
      expect(all).toHaveLength(2);
      const live = all.find(row => row.environment === 'production');
      expect(live?.commitSha).toBe(main);
      const [route] = await db.select().from(productionRoutes).where(eq(productionRoutes.projectId, id));
      expect(route?.pendingId).toBe(live!.id);
    } finally {
      await db.delete(user).where(eq(user.id, userId));
    }
  }, 90000,
);
