import type { Domain, DomainList } from '../api/domains.js';

export function dnsRecords(domain: Domain) {
  const { zone, ownership, challenge, target, apex, hostname } = domain;
  function record(type: string, { name, value }: Domain['ownership']) {
    const relative = zone && name.endsWith('.' + zone) ? name.slice(0, -zone.length - 1) : name;
    return { type, name, relative: name === zone ? '@' : relative, value };
  }
  if (domain.removing) return [];
  const records = [record('TXT', ownership)];
  if (!domain.verified || !target || (domain.mode === 'self-hosted' && domain.tls !== 'active')) return records;
  if (challenge) records.push(record('TXT', challenge));
  records.push(record(apex ? 'ALIAS' : 'CNAME', { name: hostname, value: target }));
  return records;
}

export function failedCertificate(domain: Domain) {
  return ['failed', 'expired', 'revoked', 'validation-timed-out', 'inactive'].includes(domain.tls);
}

export function nextStep(domain: Domain, ready: boolean) {
  if (domain.removing) return 'Waiting for CloudFront to release the hostname.';
  if (domain.active) return 'HTTPS active';
  if (!domain.verified) return 'Publish the Marcel ownership TXT record.';
  if (!ready) return 'Deploy to production before connecting this hostname.';
  if (failedCertificate(domain)) return 'Certificate status is ' + domain.tls + '. Check validation before retrying.';
  if (domain.mode === 'self-hosted' && domain.tls !== 'active') {
    if (domain.validationUrl && domain.validationRedirect) {
      return 'Set an HTTP 301 redirect from ' + domain.validationUrl + ' to ' + domain.validationRedirect + ' on the current host.';
    }
    return 'Keep existing traffic in place until the certificate is active.';
  }
  if (!domain.target) return 'Prepare the CloudFront connection.';
  if (domain.challenge && !domain.provisioned) return 'Publish the CloudFront challenge TXT record and the routing record.';
  if (!domain.routing) return 'Point DNS to the CloudFront target.';
  if (domain.tls === 'issued') return 'Waiting for CloudFront to deploy the certificate.';
  return 'Awaiting certificate validation.';
}

export function listDomains(data: DomainList) {
  const { production, custom, branches } = data;
  return [
    production.current ? 'Production  ' + production.url : 'No live deployment.',
    production.current && production.url !== production.generatedUrl && 'Generated   ' + production.generatedUrl,
    ...branches.map(row => row.branch + '  ' + row.url),
    ...custom.map(row => [row.hostname, row.primary && 'Primary', row.redirect && 'Redirect', nextStep(row, data.productionReady)]
      .filter(Boolean).join('  ')),
    !custom.length && 'No custom domains.',
  ].filter(Boolean).join('\n');
}

export function describeDomain(domain: Domain, ready: boolean, project: string) {
  const next = nextStep(domain, ready);
  const records = dnsRecords(domain);
  const lines = [domain.hostname, domain.primary && 'Primary', domain.redirect && 'Redirect to primary'];
  const details = [lines.filter(Boolean).join('  ')];
  if (!domain.removing) {
    details.push('✓ Domain registered', domain.verified ? '✓ Ownership verified' : '○ Awaiting ownership verification');
    if (domain.verified) {
      details.push(domain.provisioned ? '✓ CloudFront configured' : '○ CloudFront configuration');
      details.push(domain.routing ? '✓ DNS routed' : '○ DNS routing');
      if (domain.provisioned) details.push('Certificate  ' + domain.tls);
    }
    details.push(domain.active ? '✓ HTTPS active' : '○ HTTPS activation');
    details.push('', 'DNS records' + (domain.zone ? ' for ' + domain.zone + ' (short name in parentheses)' : ''));
    for (const row of records) {
      details.push(row.type + '  ' + row.name + (row.name === row.relative ? '' : ' (' + row.relative + ')') + '  ' + row.value);
    }
  }
  if (domain.active) details.push('', 'https://' + domain.hostname);
  else {
    details.push('', next);
    if (domain.removing || !domain.verified || ready) {
      const host = domain.hostname.startsWith('*.') ? "'" + domain.hostname + "'" : domain.hostname;
      details.push('marcel domains verify ' + host + ' --project ' + project + ' --wait');
    }
  }
  return { data: { domain, projectId: project, productionReady: ready, records, next }, text: details.join('\n') };
}
