import { domainToASCII } from 'node:url';
import { z } from 'zod';
import { CliError } from '../output/index.js';

const record = z.object({ name: z.string(), value: z.string() });
const custom = z.object({
  id: z.uuid(), hostname: z.string(), zone: z.string().nullable(), apex: z.boolean(),
  mode: z.enum(['cloudfront', 'self-hosted']), verified: z.boolean(), ownership: record,
  challenge: record.nullable(), target: z.string().nullable(), provisioned: z.boolean(),
  validationUrl: z.string().nullable(), validationRedirect: z.string().nullable(),
  routing: z.boolean(), tls: z.string(), active: z.boolean(), primary: z.boolean(),
  redirect: z.boolean(), removing: z.boolean(),
});

export const domains = z.object({
  productionReady: z.boolean(),
  production: z.object({
    current: z.object({ id: z.uuid() }).nullable(), url: z.string(), generatedUrl: z.string(), revision: z.number(),
  }),
  branches: z.array(z.object({ branch: z.string(), url: z.string(), deploymentId: z.uuid() })),
  custom: z.array(custom),
});

export type Domain = z.infer<typeof custom>;
export type DomainList = z.infer<typeof domains>;

export function hostname(input: string) {
  const value = input.trim();
  const wildcard = value.startsWith('*.');
  const name = wildcard ? value.slice(2) : value;
  const host = /^[\p{L}\p{M}\p{N}.-]+$/u.test(name) ? domainToASCII(name.replace(/\.$/, '')) : '';
  if (!z.hostname().max(244).safeParse(host).success || !host.includes('.') || host.endsWith('.') || /\.\d+$/.test(host)
    || host.endsWith('.cloudfront.net') || host.endsWith('.on.aws')) {
    throw new CliError('INVALID_DOMAIN', 'Enter a hostname such as example.com without a protocol, port or path.');
  }
  return wildcard ? '*.' + host : host;
}

export async function checkHttps(name: string, deadline: AbortSignal | undefined) {
  const timeout = AbortSignal.timeout(8000);
  const response = await fetch('https://' + name + '/', {
    method: 'HEAD', redirect: 'manual', credentials: 'omit',
    signal: deadline ? AbortSignal.any([timeout, deadline]) : timeout,
  }).catch(() => null);
  return response?.status;
}

export function findDomain(data: DomainList, name: string) {
  const domain = data.custom.find(row => row.hostname === name);
  if (!domain) throw new CliError('DOMAIN_NOT_FOUND', name + ' is not connected to this project.');
  return domain;
}
