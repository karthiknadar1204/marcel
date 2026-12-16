export function domainRole(backendArn: string) {
  const account = /^arn:aws:iam::(\d{12}):role\/.+$/.exec(backendArn)?.[1];
  if (!account) throw new Error('Expected the IAM role ARN of the Marcel server.');
  const tenant = `arn:aws:cloudfront::${account}:distribution-tenant/*`;
  const onCreate = { StringEquals: { 'aws:RequestTag/Marcel': 'custom-domain' } };
  const trust = {
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Principal: { AWS: backendArn }, Action: 'sts:AssumeRole' }],
  };
  const permissions = {
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Action: 'cloudfront:CreateDistributionTenant', Resource: '*', Condition: onCreate },
      { Effect: 'Allow', Action: 'cloudfront:TagResource', Resource: tenant, Condition: onCreate },
      {
        Effect: 'Allow', Action: 'cloudfront:UpdateDistributionTenant', Resource: tenant,
        Condition: { StringEquals: { 'aws:ResourceTag/Marcel': 'custom-domain' } },
      },
      {
        Effect: 'Allow', Action: 'acm:RequestCertificate', Resource: '*',
        Condition: {
          StringEquals: { 'aws:RequestedRegion': 'us-east-1' },
          'ForAnyValue:StringEquals': { 'aws:CalledVia': 'cloudfront.amazonaws.com' },
        },
      },
      {
        Effect: 'Allow', Action: ['acm:DescribeCertificate', 'acm:GetCertificate'],
        Resource: `arn:aws:acm:us-east-1:${account}:certificate/*`,
      },
      {
        Effect: 'Allow', Action: 'kms:CreateGrant', Resource: `arn:aws:kms:us-east-1:${account}:key/*`,
        Condition: {
          StringEquals: { 'kms:ViaService': 'acm.us-east-1.amazonaws.com', 'kms:CallerAccount': account },
          'ForAnyValue:StringEquals': { 'kms:ResourceAliases': 'alias/aws/acm' },
          Bool: { 'kms:GrantIsForAWSResource': 'true' },
        },
      },
    ],
  };
  return { trust, permissions };
}
