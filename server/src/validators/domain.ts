import { domainToASCII } from 'node:url';
import { parse } from 'tldts';
import { z } from 'zod';

const hostname = z.string().trim().max(253).regex(/^[\p{L}\p{M}\p{N}.-]+$/u)
  .transform(value => domainToASCII(value.replace(/\.$/, '')).toLowerCase())
  .pipe(z.hostname().max(244)).refine(host => {
    const info = parse(host, { allowPrivateDomains: true });
    return !host.endsWith('.') && info.isIcann && !!info.domain && !host.endsWith('.cloudfront.net') && !host.endsWith('.on.aws');
  });

const pattern = z.string().trim().startsWith('*.').transform(value => value.slice(2)).pipe(hostname)
  .transform(value => '*.' + value);
const id = z.uuid();
export const domainRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('add'), hostname: z.union([hostname, pattern]), mode: z.enum(['cloudfront', 'self-hosted']) }),
  z.strictObject({ action: z.literal('check'), id }),
  z.strictObject({ action: z.literal('primary'), id }),
  z.strictObject({ action: z.literal('redirect'), id, enabled: z.boolean() }),
  z.strictObject({ action: z.literal('remove'), id }),
]);
export type DomainRequest = z.infer<typeof domainRequest>;
