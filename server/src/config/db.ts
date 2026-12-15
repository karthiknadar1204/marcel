import { neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { drizzle as httpDrizzle } from 'drizzle-orm/neon-http';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

if (process.execArgv.includes('--hot')) neonConfig.coalesceWrites = false;

export const db = drizzle(databaseUrl);
export const previewDb = httpDrizzle(databaseUrl);

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
