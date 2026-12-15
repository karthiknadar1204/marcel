import { z } from 'zod';
import app from './app';
import { validateRailway } from './config/railway';

validateRailway('api', process.env);

export default {
  hostname: '0.0.0.0',
  port: z.coerce.number().int().min(1).max(65535).parse(process.env.PORT ?? 3004),
  idleTimeout: 30,
  fetch: app.fetch,
};
