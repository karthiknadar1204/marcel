import { eq } from 'drizzle-orm';
import { wildcardCertificate } from '../config/wildcard';
import { db, type Transaction } from '../config/db';
import { ServiceError } from '../errors/service-error';
import { publishRedirects } from '../integrations/aws/domain-routing';
import { detachTenant, refreshTenant } from '../integrations/aws/domain-tenant';
import { domains } from '../models';
import { lockDomain, lockDomains, requireProduction } from '../repositories/domain';
import type { DomainRequest } from '../validators/domain';
import { domainActive, domainResolvers, verifyOwnership, type Domain } from './domain-dns';

async function reserveHostname(userId: string, projectId: string, id: string) {
  return db.transaction(async tx => {
    const { row } = await lockDomain(tx, userId, projectId, id);
    if (row.removing || row.tenantId) return false;
    await verifyOwnership(row, domainResolvers());
    if (row.verifiedAt) return false;
    await tx.update(domains).set({ verifiedAt: new Date() }).where(eq(domains.id, id));
    return true;
  });
}

async function cloud<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    const name = error instanceof Error ? error.name : 'unknown';
    const requestId = (error as { $metadata?: { requestId?: string } })?.$metadata?.requestId;
    console.error('CloudFront domain request failed', name, requestId);
    if (['AccessDenied', 'AccessDeniedException', 'InvalidClientTokenId', 'ExpiredToken', 'CredentialsProviderError'].includes(name)) {
      throw new ServiceError(503, 'Marcel could not access AWS to configure this domain. Keep your DNS records in place.');
    }
    if (['CNAMEAlreadyExists', 'EntityAlreadyExists', 'DomainConflict', 'PreconditionFailed'].includes(name)) {
      throw new ServiceError(409, 'The domain is already in use or being updated. Check its existing connection before retrying.');
    }
    throw new ServiceError(502, 'CloudFront could not update this hostname. Refresh to retry.');
  }
}

function save(tx: Transaction, row: Domain) {
  const { id, projectId, hostname, token, createdAt, ...state } = row;
  return tx.update(domains).set(state).where(eq(domains.id, id));
}

function redirectConfig(rows: Domain[]) {
  const primary = rows.find(item => item.primary && domainActive(item));
  return {
    target: primary?.hostname ?? null,
    sources: rows.filter(item => item.redirect && !item.removing).map(item => item.hostname).sort(),
  };
}

async function updateDomain(tx: Transaction, row: Domain, rows: Domain[], input: Exclude<DomainRequest, { action: 'add' }>) {
  const { projectId, id } = row;
  if (row.removing && input.action !== 'check' && input.action !== 'remove') {
    throw new ServiceError(409, 'This domain is being removed.');
  }
  if (row.removing || input.action === 'remove') {
    if (row.primary && rows.some(item => item.redirect)) {
      throw new ServiceError(409, 'Choose a different primary domain or disable redirects first.');
    }
    row.removing = true;
    row.redirect = false;
    row.primary = false;
    const detached = !row.verifiedAt || await cloud(detachTenant(row));
    if (detached) return tx.delete(domains).where(eq(domains.id, id));
    return save(tx, row);
  }
  if (input.action === 'check') {
    if (!row.verifiedAt) throw new ServiceError(409, 'Verify DNS ownership first.');
    await requireProduction(tx, projectId);
    Object.assign(row, await cloud(refreshTenant(row)));
    if (!row.hostname.startsWith('*.') && domainActive(row) && !rows.some(item => item.primary)) row.primary = true;
    return save(tx, row);
  }
  if (row.hostname.startsWith('*.')) throw new ServiceError(409, 'Choose a specific hostname for the primary domain or a redirect.');
  if (input.action === 'redirect') {
    if (input.enabled && (!domainActive(row) || row.primary || !redirectConfig(rows).target)) {
      throw new ServiceError(409, 'Redirects require two connected domains. Choose a primary domain first.');
    }
    row.redirect = input.enabled;
    return save(tx, row);
  }
  if (!domainActive(row)) throw new ServiceError(409, 'Connect this domain before making it primary.');
  const previous = rows.find(item => item.primary);
  if (previous && previous.id !== id) {
    previous.primary = false;
    await save(tx, previous);
  }
  row.primary = true;
  row.redirect = false;
  return save(tx, row);
}

export async function manageDomain(userId: string, projectId: string, input: DomainRequest) {
  try {
    if (input.action === 'check' && await reserveHostname(userId, projectId, input.id)) return input.id;
    return await db.transaction(async tx => {
      if (input.action === 'add') {
        const rows = await lockDomains(tx, userId, projectId);
        wildcardCertificate(input.hostname);
        if (rows.length >= 30) throw new ServiceError(422, 'A project can have up to 30 custom domains.');
        const [domain] = await tx.insert(domains).values({
          projectId, hostname: input.hostname, mode: input.hostname.startsWith('*.') ? 'cloudfront' : input.mode,
        }).returning({ id: domains.id });
        return domain.id;
      }
      const { row, rows } = await lockDomain(tx, userId, projectId, input.id);
      const before = redirectConfig(rows);
      await updateDomain(tx, row, rows, input);
      const after = redirectConfig(rows);
      if ((before.sources.length || after.sources.length) && JSON.stringify(before) !== JSON.stringify(after)) {
        await cloud(publishRedirects(projectId, after.sources, after.target));
      }
      return row.id;
    });
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '23505') {
      throw new ServiceError(409, 'This hostname is already connected. Remove the existing connection before reassigning it.');
    }
    throw error;
  }
}
