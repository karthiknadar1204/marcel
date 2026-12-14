import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { db } from './config/db';
import * as schema from './config/schema';

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const appOrigin = required('BETTER_AUTH_URL');

export const auth = betterAuth({
  appName: 'Marcel',
  baseURL: appOrigin,
  secret: required('BETTER_AUTH_SECRET'),
  database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
  socialProviders: {
    google: {
      clientId: required('GOOGLE_CLIENT_ID'),
      clientSecret: required('GOOGLE_CLIENT_SECRET'),
      prompt: 'select_account',
    },
  },
  user: { additionalFields: { workspaceSlug: { type: 'string', input: false, required: false } } },
  account: { encryptOAuthTokens: true, accountLinking: { enabled: false } },
  session: { disableSessionRefresh: true },
  advanced: { cookiePrefix: 'marcel' },
  onAPIError: { errorURL: new URL('/login', appOrigin).href },
});
