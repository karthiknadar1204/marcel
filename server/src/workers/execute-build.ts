import { ConflictException, DescribeTasksCommand, ECSClient, RunTaskCommand, StopTaskCommand } from '@aws-sdk/client-ecs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { finishExecution, recordTask, type Execution } from '../repositories/build-execution';
import { archiveBuildInput } from './build-input';
import { followLogs } from './build-logs';
import { buildObjects, removeTransfers, stageBuild, stagedArtifact } from '../integrations/aws/build-storage';
import { awsConfig, type BuildStack } from '../integrations/aws/build-stack';
import { projectSourceDirectory, removeCheckout } from '../services/source-files';

export const ecs = new ECSClient(awsConfig);
export const timeout = 15 * 60_000;
const errors: Record<number, string> = {
  10: 'The builder could not open the source archive.',
  11: 'Dependency installation failed. Check the lockfile and package manager.',
  12: 'The build command failed.',
  13: 'The output directory is missing, empty, too large, or contains unsupported files.',
  14: 'Could not upload the build output.',
  15: 'The build exceeded the ten-minute limit.',
};

export async function launch(job: Execution, stack: BuildStack, signal: AbortSignal) {
  const directory = join(projectSourceDirectory(job.projectId), job.deploymentId);
  const archive = await archiveBuildInput(job, directory, process.env.PROJECT_ENCRYPTION_KEY!);
  const environment = await stageBuild(archive, buildObjects(stack.Bucket, job), signal);
  const command = new RunTaskCommand({
    cluster: stack.Cluster, taskDefinition: stack.TaskDefinition, launchType: 'FARGATE',
    clientToken: job.deploymentId + '-' + job.attempts, startedBy: job.deploymentId, count: 1,
    networkConfiguration: {
      awsvpcConfiguration: { subnets: [stack.Subnet], securityGroups: [stack.SecurityGroup], assignPublicIp: 'ENABLED' },
    },
    overrides: { containerOverrides: [{ name: 'builder', environment }] },
  });
  try {
    const result = await ecs.send(command, { abortSignal: signal });
    return result.tasks?.[0]?.taskArn;
  } catch (error) {
    if (error instanceof ConflictException && error.resourceIds?.length === 1) return error.resourceIds[0];
    throw error;
  }
}

async function monitor(job: Execution, stack: BuildStack, task: string, signal: AbortSignal) {
  const finishLogs = followLogs(job, stack.LogGroup, task, signal);
  try {
    return await waitForBuild(job, stack.Cluster, task, signal);
  } finally {
    await finishLogs();
  }
}

async function waitForBuild(job: Execution, cluster: string, task: string, signal: AbortSignal) {
  const deadline = job.buildStartedAt.getTime() + timeout;
  let previous;
  let failures = 0;
  while (true) {
    signal.throwIfAborted();
    const response = await ecs.send(new DescribeTasksCommand({ cluster, tasks: [task] }), { abortSignal: signal })
      .catch(error => {
        if (signal.aborted || ++failures >= 3) throw error;
        console.warn('Retrying task status', job.deploymentId, error?.name ?? 'unknown');
        return null;
      });
    if (!response) {
      await sleep(4000, undefined, { signal });
      continue;
    }
    failures = 0;
    const current = response.tasks?.[0];
    if (current && current.startedBy !== job.deploymentId) return 'The task did not match this deployment.';
    if (current?.lastStatus !== previous) {
      previous = current?.lastStatus;
      console.info('Fargate', job.deploymentId, previous);
    }
    if (current?.lastStatus === 'STOPPED') return buildFailure(current.containers?.find(c => c.name === 'builder')?.exitCode);
    if (Date.now() >= deadline) {
      if (current) await ecs.send(new StopTaskCommand({ cluster, task, reason: 'Marcel build deadline reached' }));
      return 'The Fargate task exceeded its time limit.';
    }
    await sleep(4000, undefined, { signal });
  }
}

export function buildFailure(exit: number | undefined) {
  if (exit === 0) return null;
  return errors[exit ?? -1] ?? (exit === 137 ? 'Build terminated. Check memory usage.' : 'The build task stopped unexpectedly.');
}

export async function executeBuild(job: Execution, stack: BuildStack, signal: AbortSignal) {
  const objects = buildObjects(stack.Bucket, job);
  let task = job.taskArn;
  let error: string | null = null;
  if (!job.outputDirectory) error = 'This project has no detected output directory.';
  if (!error && !task) {
    try {
      task = await launch(job, stack, signal) ?? null;
      if (!task) error = 'Fargate could not place a build task.';
    } catch (cause) {
      if (signal.aborted) return;
      console.error('Could not start build', job.deploymentId, cause instanceof Error ? cause.name : 'unknown');
      error = 'Could not stage the source or start Fargate. Check the worker configuration.';
    }
    if (task && !await recordTask(job, task)) return;
  }
  if (task) {
    try {
      error = await monitor(job, stack, task, signal);
    } catch (cause) {
      if (signal.aborted) return;
      throw cause;
    }
  }
  let artifact;
  if (!error) {
    try {
      artifact = await stagedArtifact(objects);
    } catch {
      error = 'Could not verify the staged build output.';
    }
  }
  if (signal.aborted || !await finishExecution(job, artifact ? { artifact } : { error: error! })) return;
  await removeTransfers(objects).catch(() => console.error('Build input cleanup failed', job.deploymentId));
  await removeCheckout(job.projectId, job.deploymentId).catch(() => console.error('Checkout cleanup failed', job.deploymentId));
  if (error) {
    console.error('Build failed', job.deploymentId, error);
    return 'failed';
  }
  console.info('Build output staged', job.deploymentId, artifact!.size, 'bytes');
  return 'succeeded';
}
