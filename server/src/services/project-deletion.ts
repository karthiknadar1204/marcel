import { rm } from 'node:fs/promises';
import { ServiceError } from '../errors/service-error';
import { deleteDistribution } from '../integrations/aws/cdn';
import { deleteTemplate } from '../integrations/aws/domain-routing';
import { detachTenant } from '../integrations/aws/domain-tenant';
import { deleteRuntime } from '../integrations/aws/runtime';
import { removeRelease } from '../integrations/aws/storage';
import {
  finishProjectDeletion, projectDisconnections, releaseHostname, requestProjectDeletion, setDeletionError,
} from '../repositories/project-deletion';
import { projectSourceDirectory } from './source-files';

async function cleanupProject(id: string, releases: { id: string }[]) {
  if (releases.length && process.env.MARCEL_HOSTING_STACK) {
    await deleteRuntime(id);
    void deleteTemplate(id).catch(() => console.error('Custom domain cleanup failed', id));
    void deleteDistribution(id).catch(() => console.error('CDN cleanup failed', id));
  }
  for (const release of releases) {
    await removeRelease(release.id).catch(() => console.error('Release cleanup failed', release.id));
  }
  await rm(projectSourceDirectory(id), { recursive: true, force: true }).catch(() => {
    console.error('Could not remove project source files', id);
  });
}

export async function deleteProject(userId: string, id: string) {
  const releases = await requestProjectDeletion(userId, id);
  if (!releases) return 'pending';
  await cleanupProject(id, releases);
  return 'deleted';
}

export async function continueProjectDeletion(id: string) {
  const rows = await projectDisconnections(id);
  let waiting = false;
  for (const { domain } of rows) {
    // Keep the redirect target reserved until every alias has stopped serving traffic.
    if (domain.primary && waiting) break;
    let detached: boolean;
    try {
      detached = await detachTenant(domain);
    } catch (error) {
      console.error('Domain disconnection failed', id, domain.id, error instanceof Error ? error.name : 'unknown');
      const detail = error instanceof ServiceError ? error.message : 'CloudFront could not disconnect ' + domain.hostname + '.';
      await setDeletionError(id, detail);
      return 'retry';
    }
    if (detached) await releaseHostname(id, domain.id);
    else waiting = true;
  }
  if (waiting) {
    await setDeletionError(id, null);
    return 'waiting';
  }
  const releases = await finishProjectDeletion(id);
  if (releases) await cleanupProject(id, releases);
  return 'deleted';
}
