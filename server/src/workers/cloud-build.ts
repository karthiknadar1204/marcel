import { expireRequests } from '../repositories/runtime-ingest';
import { CloudWatchLogsClient, ResourceNotFoundException } from '@aws-sdk/client-cloudwatch-logs';
import { DescribeTasksCommand, StopTaskCommand } from '@aws-sdk/client-ecs';
import { awsConfig, type BuildStack } from '../integrations/aws/build-stack';
import { buildObjects, removeTransfers, stagedArtifact } from '../integrations/aws/build-storage';
import { dispatchBuild } from '../integrations/aws/deployment-queue';
import { reportDeployment } from '../integrations/github/status';
import { claimExecution, finishExecution, recordTask, type Execution } from '../repositories/build-execution';
import { interruptedBuilds, reserveBuild, taskBuild, unreportedBuilds, waitingBuilds } from '../repositories/orchestration';
import { claimPublication } from '../repositories/publication-queue';
import { prepareSource, projectSourceDirectory, removeCheckout } from '../services/source-files';
import { syncLogs } from './build-logs';
import { buildFailure, ecs, launch, taskTimeout } from './execute-build';
import { withLease } from './lease';
import { download, prepareBuild } from './prepare-build';
import { publish } from './publish';

const logs = new CloudWatchLogsClient(awsConfig);

export async function notifyGitHub(id: string) {
  await reportDeployment(id).catch(() => console.warn('GitHub status awaiting retry', id));
}

export async function scheduleWaiting() {
  const waiting = await waitingBuilds();
  await Promise.all(waiting.map(row => dispatchBuild(row.id)));
}

async function complete(id: string) {
  await notifyGitHub(id);
  await scheduleWaiting();
}

async function runTask(job: Execution, stack: BuildStack, prepared: boolean, signal: AbortSignal) {
  const id = job.deploymentId;
  try {
    if (!job.outputDirectory) return finishExecution(job, { error: 'This project has no detected output directory.' });
    if (!prepared) {
      await removeCheckout(job.projectId, id);
      await prepareSource(await download(job, signal), job, projectSourceDirectory(job.projectId), signal);
    }
    const task = await launch(job, stack, signal);
    if (!task) return finishExecution(job, { error: 'Fargate could not place a build task.' });
    const deadline = new Date(job.buildStartedAt.getTime() + taskTimeout(job));
    if (!await recordTask(job, task, deadline)) {
      await ecs.send(new StopTaskCommand({ cluster: stack.Cluster, task, reason: 'Deployment no longer active' }));
    }
    console.info('Fargate task', id, task.split('/').at(-1));
    return false;
  } finally {
    await removeCheckout(job.projectId, id);
  }
}

export async function startBuild(id: string, stack: BuildStack, signal: AbortSignal) {
  const claim = await reserveBuild(id);
  if (claim) {
    const store = projectSourceDirectory(claim.projectId);
    await notifyGitHub(id);
    const outcome = await withLease(claim, signal, active => prepareBuild(claim, store, active));
    if (outcome !== 'prepared') return complete(id);
  }
  const job = await claimExecution(id, true);
  if (!job) return notifyGitHub(id);
  if (Date.now() >= job.buildStartedAt.getTime() + taskTimeout(job)) {
    await finishExecution(job, { error: 'The build task could not start before the deadline.' });
    return complete(id);
  }
  const ended = await withLease(job, signal, active => runTask(job, stack, !!claim, active));
  if (ended) return complete(id);
  await notifyGitHub(id);
}

export async function receiveLogs(task: string, group: string, signal: AbortSignal) {
  const job = await taskBuild(task);
  if (job?.status !== 'building' || !job.leaseToken) return;
  await syncLogs(logs, { deploymentId: job.deploymentId, leaseToken: job.leaseToken }, group, task, signal);
}

export async function publishBuild(id: string, bucket: string, signal: AbortSignal) {
  const publication = await claimPublication(id);
  if (!publication) return;
  await notifyGitHub(id);
  await withLease(publication, signal, active => publish(publication, bucket, active));
  await complete(id);
}

export async function finishTask(task: string, stack: BuildStack, signal: AbortSignal) {
  const job = await taskBuild(task);
  if (!job) return;
  const { deploymentId: id, leaseToken } = job;
  if (job.status === 'canceled') {
    await removeTransfers(buildObjects(stack.Bucket, job));
    return;
  }
  if (job.status === 'publishing') return publishBuild(id, stack.Bucket, signal);
  if (job.status !== 'building' || !leaseToken || !job.startedAt) return;
  const cluster = stack.Cluster;
  const { tasks } = await ecs.send(new DescribeTasksCommand({ cluster, tasks: [task] }));
  const current = tasks?.[0];
  if (current && (current.startedBy !== id || current.taskArn !== task)) throw new Error('Task mismatch');
  const expired = Date.now() >= job.startedAt.getTime() + taskTimeout(job);
  if (!expired && current?.lastStatus !== 'STOPPED') return;
  if (current && current.lastStatus !== 'STOPPED') {
    await ecs.send(new StopTaskCommand({ cluster, task, reason: 'Marcel build deadline reached' }));
  }
  const lease = expired ? await claimExecution(id) : { deploymentId: id, leaseToken };
  if (!lease) return;
  await syncLogs(logs, lease, stack.LogGroup, task, signal).catch(error => {
    if (!(error instanceof ResourceNotFoundException)) throw error;
  });
  const objects = buildObjects(stack.Bucket, job);
  const error = expired && current?.lastStatus !== 'STOPPED' ? 'The Fargate task exceeded its time limit.'
    : buildFailure(current?.containers?.find(c => c.name === 'builder')?.exitCode);
  let result;
  try {
    result = error ? { error } : { artifact: await stagedArtifact(objects) };
  } catch (cause) {
    if (!expired) throw cause;
    result = { error: 'Could not verify the staged build output.' };
  }
  if (!await finishExecution(lease, result)) return;
  await removeTransfers(objects).catch(() => console.warn('Build input cleanup pending', id));
  if ('error' in result) return complete(id);
  await publishBuild(id, stack.Bucket, signal);
}

export async function recoverBuilds(stack: BuildStack, signal: AbortSignal) {
  await expireRequests();
  await scheduleWaiting();
  const pending = await unreportedBuilds();
  for (const row of pending) await notifyGitHub(row.id);
  const jobs = await interruptedBuilds();
  for (const job of jobs) {
    signal.throwIfAborted();
    if (job.status === 'publishing') await publishBuild(job.id, stack.Bucket, signal);
    else if (job.task) await finishTask(job.task, stack, signal);
    else await dispatchBuild(job.id);
  }
}
