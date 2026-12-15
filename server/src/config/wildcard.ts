import { ServiceError } from '../errors/service-error';

export function wildcardCertificate(hostname: string) {
  if (!hostname.startsWith('*.')) return;
  const domain = process.env.MARCEL_WILDCARD_DOMAIN?.trim().toLowerCase();
  const arn = process.env.MARCEL_WILDCARD_CERTIFICATE_ARN?.trim();
  if (hostname !== '*.' + domain || !arn || !/^arn:aws:acm:us-east-1:\d{12}:certificate\/[\da-f-]{36}$/.test(arn)) {
    throw new ServiceError(422, 'Wildcard domains need a matching certificate configured in Marcel. Add a specific hostname to use automatic HTTPS.');
  }
  return arn;
}
