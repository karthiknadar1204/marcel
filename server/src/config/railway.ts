import { z } from 'zod';

const required = z.string().trim().min(1);
const shared = z.object({
  PROJECT_ENCRYPTION_KEY: z.string().min(32),
  GITHUB_CLIENT_ID: required,
  GITHUB_APP_PRIVATE_KEY: required,
});

const services = {
  api: shared.extend({
    BETTER_AUTH_URL: z.url({ protocol: /^https$/ }).refine(url => new URL(url).origin === url.replace(/\/$/, '')),
    GITHUB_CLIENT_SECRET: required,
    GITHUB_APP_SLUG: required.regex(/^[a-z0-9-]+$/),
    AWS_ACCESS_KEY_ID: z.literal('').optional(),
    AWS_SECRET_ACCESS_KEY: z.literal('').optional(),
    AWS_SESSION_TOKEN: z.literal('').optional(),
  }),
  worker: shared.extend({
    MARCEL_BUILD_STACK: required,
    AWS_REGION: z.literal('ap-southeast-2').optional(),
    MARCEL_AWS_PROFILE: z.literal('').optional(),
    AWS_PROFILE: z.literal('').optional(),
    AWS_ACCESS_KEY_ID: required,
    AWS_SECRET_ACCESS_KEY: required,
  }),
};

export function validateRailway(service: keyof typeof services, env: NodeJS.ProcessEnv) {
  if (!env.RAILWAY_PROJECT_ID) return;
  const result = services[service].safeParse(env);
  if (result.success) return;
  const fields = result.error.issues.map(issue => issue.path.join('.'));
  throw new Error('Invalid Railway ' + service + ' configuration. Check ' + fields.join(', '));
}
