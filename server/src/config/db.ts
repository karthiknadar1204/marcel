import { drizzle } from 'drizzle-orm/neon-serverless';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

export const db = drizzle(databaseUrl);
