import type { Resolver } from 'node:dns/promises';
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

async function txtValues(name: string, resolver: Resolver) {
  const records = await resolver.resolveTxt(name).catch(error => {
    if (['ENODATA', 'ENOTFOUND'].includes(error.code)) return [];
    throw new ServiceError(503, 'The DNS lookup failed. Try again shortly.');
  });
  return records.map(parts => parts.join(''));
}

export async function verifyOwnership(row: Pick<Domain, 'hostname' | 'token'>, resolver: Resolver) {
  const record = ownership(row);
  if (!(await txtValues(record.name, resolver)).includes(record.value)) {
    throw new ServiceError(422, 'The _marcel TXT record is missing or has a different value. Check the record and allow time for DNS to update.');
  }
}

export async function verifyChallenge(record: { name: string; value: string }, resolver: Resolver) {
  const values = await txtValues(record.name, resolver);
  if (!values.some(value => value.toLowerCase().replace(/\.$/, '') === record.value)) {
    throw new ServiceError(422, 'The _cf-challenge TXT record is missing or has a different value. Check the record and allow time for DNS to update.');
  }
}
