import {
  CreateDistributionTenantCommand, DeleteDistributionTenantCommand, GetConnectionGroupCommand,
  GetDistributionTenantCommand, GetManagedCertificateDetailsCommand, UpdateDistributionTenantCommand,
  VerifyDnsConfigurationCommand,
} from '@aws-sdk/client-cloudfront';
import { wildcardCertificate } from '../../config/wildcard';
import { ServiceError } from '../../errors/service-error';
import type { domains } from '../../models/domain';
import { cdn } from './cdn';
import { cloudFrontChallenge, domainResolvers, hasAddress, usesManagedDns, verifyChallenge } from '../../services/domain-dns';
import { defaultConnectionGroup, ensureTemplate } from './domain-routing';
import { certificateClient } from './domain-certificates';

type Domain = typeof domains.$inferSelect;
const name = (row: Domain) => 'marcel-' + row.id;

async function findTenant(row: Domain) {
  const result = await cdn.send(new GetDistributionTenantCommand({ Identifier: row.tenantId ?? name(row) }))
    .catch(error => {
      if (error.name !== 'EntityNotFound') throw error;
    });
  const tenant = result?.DistributionTenant;
  if (!tenant) return;
  if (tenant.Name !== name(row) || tenant.Domains?.length !== 1 || tenant.Domains[0].Domain !== row.hostname) {
    throw new ServiceError(409, 'The CloudFront hostname configuration has changed.');
  }
  return { tenant, etag: result!.ETag };
}

async function managedGroup(row: Domain) {
  const group = await defaultConnectionGroup();
  if (!group) throw new ServiceError(503, 'CloudFront is preparing the DNS target. Refresh in a minute.');
  const challenge = cloudFrontChallenge(row, group.target);
  if (challenge) await verifyChallenge(challenge, domainResolvers());
  return group;
}

async function createTenant(row: Domain) {
  const Arn = wildcardCertificate(row.hostname);
  const group = usesManagedDns(row) ? await managedGroup(row) : undefined;
  const DistributionId = await ensureTemplate(row.projectId);
  const result = await certificateClient().send(new CreateDistributionTenantCommand({
    ConnectionGroupId: group?.id,
    Tags: { Items: [{ Key: 'Marcel', Value: 'custom-domain' }] },
    Name: name(row), DistributionId, Domains: [{ Domain: row.hostname }], Enabled: true, OnDomainTakeover: 'reject',
    Customizations: Arn ? { Certificate: { Arn } } : undefined,
    ManagedCertificateRequest: Arn ? undefined : { PrimaryDomainName: row.hostname, ValidationTokenHost: row.mode },
  })).catch(error => {
    if (!group || error.name !== 'InvalidArgument' || !/could not verify domain name ownership/i.test(error.message)) throw error;
    const challenge = cloudFrontChallenge(row, group.target);
    const record = challenge ? '_cf-challenge TXT' : 'CNAME';
    throw new ServiceError(422, `CloudFront could not verify the ${record} record yet. Check the target and retry after DNS updates.`);
  });
  return { tenant: result.DistributionTenant!, etag: result.ETag };
}

export async function refreshTenant(row: Domain) {
  const { tenant, etag } = await findTenant(row) ?? await createTenant(row);
  const Id = tenant.Id!;
  const [group, dns, certificate] = await Promise.all([
    cdn.send(new GetConnectionGroupCommand({ Identifier: tenant.ConnectionGroupId! })),
    cdn.send(new VerifyDnsConfigurationCommand({ Identifier: Id, Domain: row.hostname })),
    row.hostname.startsWith('*.') ? undefined : cdn.send(new GetManagedCertificateDetailsCommand({ Identifier: Id })).catch(error => {
      if (error.name !== 'EntityNotFound') throw error;
    }),
  ]);
  const details = certificate?.ManagedCertificateDetails;
  const validation = details?.ValidationTokenDetails?.find(item => item.Domain === row.hostname);
  const deployed = tenant.Status?.toLowerCase() === 'deployed';
  const arn = details?.CertificateArn ?? tenant.Customizations?.Certificate?.Arn;
  let tls: string = details?.CertificateStatus ?? (arn ? 'issued' : 'pending');
  if (deployed && tls === 'issued' && arn) {
    if (tenant.Customizations?.Certificate?.Arn !== arn) {
      await certificateClient().send(new UpdateDistributionTenantCommand({
        Id, IfMatch: etag, Enabled: true, OnDomainTakeover: 'reject',
        Customizations: { ...tenant.Customizations, Certificate: { Arn: arn } },
      }));
    } else if (tenant.Enabled && tenant.Domains?.[0]?.Status === 'active') {
      tls = 'active';
    }
  }
  const routed = dns.DnsConfigurationList?.some(item => item.Domain === row.hostname && item.Status === 'valid-configuration');
  return {
    tenantId: Id, target: group.ConnectionGroup?.RoutingEndpoint ?? null, tls,
    routing: !!routed && (row.hostname.startsWith('*.') || await hasAddress(row.hostname, domainResolvers())),
    validationUrl: validation?.RedirectFrom ?? null, validationRedirect: validation?.RedirectTo ?? null,
  };
}

export function tenantRemovalStep(status: string | undefined, enabled: boolean | undefined) {
  if (status?.toLowerCase() !== 'deployed' || enabled === undefined) return 'wait';
  return enabled ? 'disable' : 'delete';
}

export async function detachTenant(row: Domain) {
  const current = await findTenant(row);
  if (!current) return true;
  const { tenant, etag: IfMatch } = current;
  const Id = tenant.Id!;
  const step = tenantRemovalStep(tenant.Status, tenant.Enabled);
  if (step === 'wait') return false;
  if (step === 'disable') {
    await cdn.send(new UpdateDistributionTenantCommand({ Id, Enabled: false, IfMatch }));
    return false;
  }
  await cdn.send(new DeleteDistributionTenantCommand({ Id, IfMatch }));
  return true;
}
