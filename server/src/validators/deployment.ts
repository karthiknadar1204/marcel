import { z } from 'zod';
import { deploymentEnvironment } from '../models';
import { sha } from './source';

export const deploymentRequest = z.strictObject({
  requestId: z.uuid(),
  environment: z.enum(deploymentEnvironment.enumValues),
  commitSha: sha,
  projectUpdatedAt: z.iso.datetime(),
  stageOnly: z.literal(true).optional(),
}).refine(input => !input.stageOnly || input.environment === 'production');

const revision = z.int().nonnegative();
export const releaseRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('promote'), deploymentId: z.uuid(), revision, requestId: z.uuid() }),
  z.strictObject({ action: z.literal('rollback'), deploymentId: z.uuid(), revision }),
  z.strictObject({ action: z.literal('resume'), revision }),
]);

export type DeploymentRequest = z.infer<typeof deploymentRequest>;
export type ReleaseRequest = z.infer<typeof releaseRequest>;
