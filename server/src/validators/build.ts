import { z } from 'zod';

const command = z.string().trim().max(160).regex(/^(?:npm ci|(?:npm|pnpm|yarn|bun) (?:install|run [a-zA-Z0-9:_-]+))(?: --[a-zA-Z0-9-]+(?:=[\w.-]+)?)*$/);
const output = z.string().trim().max(200).regex(/^(?:\.|[\w.-]+(?:\/[\w.-]+)*)$/).refine(value => !value.split('/').includes('..'));

export const buildSettings = z.strictObject({
  install: command.optional(),
  build: command.optional(),
  output: output.optional(),
  node: z.enum(['22', '24']).default('22'),
  machine: z.enum(['standard', 'large']).default('standard'),
  minutes: z.int().min(1).max(30).default(10),
  checks: z.array(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,59}$/)).max(8).default([]),
  skipUnchanged: z.boolean().default(false),
  rollback: z.strictObject({
    threshold: z.int().min(1).max(100),
    minimum: z.int().min(10).max(10000),
    minutes: z.int().min(2).max(15),
  }).nullable().default(null),
});

export const settingsRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), settings: buildSettings, updatedAt: z.iso.datetime() }),
  z.strictObject({ action: z.literal('clear') }),
]);
export const redeployRequest = z.strictObject({
  requestId: z.uuid(), deploymentId: z.uuid(), environment: z.enum(['production', 'preview']),
  restoreCache: z.boolean(), stageOnly: z.boolean(),
}).refine(input => !input.stageOnly || input.environment === 'production');

export type RedeployRequest = z.infer<typeof redeployRequest>;
export type SettingsRequest = z.infer<typeof settingsRequest>;
export type BuildSettings = z.infer<typeof buildSettings>;
export type BuildSnapshot = BuildSettings & { cacheId: string; restoreCache: boolean };
