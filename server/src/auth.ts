import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { db } from './config/db';
import * as schema from './config/schema';

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const appOrigin = required('BETTER_AUTH_URL');

const githubClientId = process.env.GITHUB_CLIENT_ID;
const githubClientSecret = process.env.GITHUB_CLIENT_SECRET;
const githubSlug = process.env.GITHUB_APP_SLUG;
export const githubApp = githubClientId && githubClientSecret && githubSlug && /^[a-z0-9-]+$/.test(githubSlug)
  ? { clientId: githubClientId, clientSecret: githubClientSecret, slug: githubSlug }
  : null;

export const auth = betterAuth({
  appName: 'Marcel',
  disabledPaths: ['/get-access-token', '/refresh-token'],
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (ctx.path === '/sign-in/social' && ctx.body?.provider === 'github') {
        throw new APIError('FORBIDDEN', { message: 'Connect GitHub from your workspace after signing in.' });
      }
    }),
  },
  baseURL: appOrigin,
  secret: required('BETTER_AUTH_SECRET'),
  database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
  socialProviders: {
    ...(githubApp && { github: {
      clientId: githubApp.clientId,
      clientSecret: githubApp.clientSecret,
      disableDefaultScope: true,
    } }),
    google: {
      clientId: required('GOOGLE_CLIENT_ID'),
      clientSecret: required('GOOGLE_CLIENT_SECRET'),
      prompt: 'select_account',
    },
  },
  user: { additionalFields: { workspaceSlug: { type: 'string', input: false, required: false } } },
  account: {
    encryptOAuthTokens: true,
    accountLinking: { enabled: true, disableImplicitLinking: true, allowDifferentEmails: true },
  },
  session: { disableSessionRefresh: true },
  advanced: { cookiePrefix: 'marcel' },
  onAPIError: { errorURL: new URL('/login', appOrigin).href },
});
