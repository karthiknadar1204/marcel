import { Resolver } from 'node:dns/promises';
import { getDomain } from 'tldts';
import { ServiceError } from '../errors/service-error';
import type { domains } from '../models';

export type Domain = typeof domains.$inferSelect;

export function ownership(row: Pick<Domain, 'hostname' | 'token'>) {
  return { name: '_marcel.' + row.hostname.replace(/^\*\./, ''), value: 'marcel-verification=' + row.token };
}

export function usesManagedDns(row: Pick<Domain, 'hostname' | 'mode'>) {
  return row.mode === 'cloudfront' && !row.hostname.startsWith('*.');
}

function zoneName(hostname: string) {
  return getDomain(hostname, { allowPrivateDomains: true });
}

export function cloudFrontChallenge(row: Pick<Domain, 'hostname' | 'mode'>, target: string) {
  if (!usesManagedDns(row) || zoneName(row.hostname) !== row.hostname) return null;
  return { name: '_cf-challenge.' + row.hostname, value: target };
}

export function domainActive(row: Domain) {
  return !!row.verifiedAt && row.routing && row.tls === 'active' && !row.removing;
}

export function domainDetails(row: Domain, defaultTarget: string | undefined) {
  const { id, hostname, mode, primary, redirect, routing, tls, validationUrl, validationRedirect, removing } = row;
  const zone = zoneName(hostname);
  const pending = row.verifiedAt && !row.removing && usesManagedDns(row);
  const target = row.target ?? (pending && defaultTarget ? defaultTarget : null);
  return {
    id, hostname, mode, primary, redirect, routing, tls, removing, verified: !!row.verifiedAt,
    active: domainActive(row),
    ownership: ownership(row), provisioned: !!row.tenantId,
    challenge: target ? cloudFrontChallenge(row, target) : null,
    zone, apex: zone === hostname, target, validationUrl, validationRedirect,
  };
}

export function domainResolvers() {
  const options = { timeout: 1500, tries: 2 };
  const fallback = new Resolver(options);
  fallback.setServers(['1.1.1.1', '8.8.8.8']);
  return [new Resolver(options), fallback];
}

function missingRecord(error: NodeJS.ErrnoException) {
  return error.code === 'ENODATA' || error.code === 'ENOTFOUND';
}

async function matchesDns(resolvers: Resolver[], check: (resolver: Resolver) => Promise<boolean>) {
  let answered = false;
  for (const resolver of resolvers) {
    const match = await check(resolver).catch(error => missingRecord(error) ? false : null);
    if (match === null) continue;
    answered = true;
    if (match) return true;
  }
  if (!answered) throw new ServiceError(503, 'The DNS lookup failed. Try again shortly.');
  return false;
}

function matchesTxt(name: string, resolvers: Resolver[], matches: (value: string) => boolean) {
  return matchesDns(resolvers, async resolver => {
    const records = await resolver.resolveTxt(name);
    return records.some(parts => matches(parts.join('')));
  });
}

export function hasAddress(hostname: string, resolvers: Resolver[]) {
  return matchesDns(resolvers, async resolver => {
    const answers = await Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]);
    if (answers.some(answer => answer.status === 'fulfilled' && answer.value.length)) return true;
    for (const answer of answers) {
      if (answer.status === 'rejected' && !missingRecord(answer.reason)) throw answer.reason;
    }
    return false;
  });
}

export async function verifyOwnership(row: Pick<Domain, 'hostname' | 'token'>, resolvers: Resolver[]) {
  const record = ownership(row);
  if (!await matchesTxt(record.name, resolvers, value => value === record.value)) {
    throw new ServiceError(422, 'The _marcel TXT record is missing or has a different value. Check the record and allow time for DNS to update.');
  }
}

export async function verifyChallenge(record: { name: string; value: string }, resolvers: Resolver[]) {
  if (!await matchesTxt(record.name, resolvers, value => value.toLowerCase().replace(/\.$/, '') === record.value)) {
    throw new ServiceError(422, 'The _cf-challenge TXT record is missing or has a different value. Check the record and allow time for DNS to update.');
  }
}
