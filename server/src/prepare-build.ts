import { rm } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { finishPreparation, leaseSeconds, renewBuildLease, type ClaimedBuild } from './build-queue';
import { downloadArchive, GitHubError, githubRequest, installationToken, repositoryData } from './github-client';
import { prepareSource, removeAbandonedAttempts, SourceError } from './source-files';

async function download(job: ClaimedBuild, signal: AbortSignal) {
  const { repositoryId, githubInstallationId, commitSha } = job;
  const token = githubInstallationId
    ? await installationToken(repositoryId, githubInstallationId).catch(() => {
        throw new SourceError('Could not access the GitHub App installation. Check repository access.');
      })
    : undefined;
  const response = await githubRequest(`/repositories/${repositoryId}`, token, signal);
  const repo = repositoryData.parse(await response.json());
  if (repo.id !== repositoryId || (repo.private && !token)) throw new SourceError('Repository access denied.');
  return downloadArchive(repo.full_name, commitSha, token, signal);
}

function failureReason(error: unknown) {
  if (error instanceof SourceError) return error.message;
  if (error instanceof GitHubError) {
    if (error.limited) return 'GitHub rate limit reached. Try deploying again later.';
    return 'Could not download the selected commit. Check GitHub repository access.';
  }
  if (error instanceof Error && error.name === 'TimeoutError') return 'The GitHub download timed out.';
  return 'Could not prepare the source files. Check the archive and worker storage.';
}

async function heartbeat(job: ClaimedBuild, controller: AbortController) {
  const { signal } = controller;
  try {
    while (!signal.aborted) {
      await sleep(leaseSeconds * 1000 / 3, undefined, { signal });
      if (!await renewBuildLease(job)) controller.abort();
    }
  } catch (error) {
    if (signal.aborted) return;
    controller.abort();
    return { error };
  }
}

export async function prepareBuild(job: ClaimedBuild, store: string, shutdown: AbortSignal) {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, shutdown]);
  const renewal = heartbeat(job, controller);
  try {
    let source;
    try {
      await removeAbandonedAttempts(job, store);
      const archive = await download(job, signal);
      source = await prepareSource(archive, job, store, signal);
    } catch (error) {
      if (signal.aborted) return;
      const reason = failureReason(error);
      if (await finishPreparation(job, { status: 'failed', reason })) {
        console.error('Source preparation failed', job.deploymentId, reason);
        return 'failed';
      }
      return;
    }
    if (signal.aborted || !await finishPreparation(job, { status: 'prepared', files: source.files })) {
      await rm(source.directory, { recursive: true, force: true });
      return;
    }
    console.info('Source prepared', job.deploymentId, job.commitSha, source.buildDirectory);
    return 'prepared';
  } finally {
    controller.abort();
    const failure = await renewal;
    if (failure) throw failure.error;
  }
}
