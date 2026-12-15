import type { Resolver } from 'node:dns/promises';
import { getDomain } from 'tldts';
import { ServiceError } from '../errors/service-error';
import type { domains } from '../models';

export type Domain = typeof domains.$inferSelect;

export function ownership(row: Pick<Domain, 'hostname' | 'token'>) {
  return { name: '_marcel.' + row.hostname.replace(/^\*\./, ''), value: 'marcel-verification=' + row.token };
}

export function domainDetails(row: Domain) {
  const { id, hostname, mode, primary, redirect, routing, tls, validationUrl, validationRedirect, removing } = row;
  return {
    id, hostname, mode, primary, redirect, routing, tls, removing, verified: !!row.verifiedAt,
    active: !!row.verifiedAt && routing && tls === 'active' && !removing,
    ownership: ownership(row),
    apex: getDomain(hostname, { allowPrivateDomains: true }) === hostname,
    target: row.target, validationUrl, validationRedirect,
  };
}

export async function verifyOwnership(row: Pick<Domain, 'hostname' | 'token'>, resolver: Resolver) {
  const record = ownership(row);
  const records = await resolver.resolveTxt(record.name).catch(error => {
    if (['ENODATA', 'ENOTFOUND'].includes(error.code)) return [];
    throw new ServiceError(503, 'The DNS lookup failed. Try again shortly.');
  });
  if (!records.some(parts => parts.join('') === record.value)) {
    throw new ServiceError(422, 'The verification TXT record is missing or has a different value. Check the record and allow time for DNS to update.');
  }
}
