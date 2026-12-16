import { CreateRoleCommand, GetRoleCommand, IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import { isDeepStrictEqual } from 'node:util';
import { domainRole } from '../infra/domain-role';
import { awsConfig } from '../src/integrations/aws/build-stack';

const backend = process.argv[2];
if (!backend) throw new Error('Usage: bun run configure-domains <backend-role-name>');

const iam = new IAMClient(awsConfig);
const caller = await iam.send(new GetRoleCommand({ RoleName: backend }));
const { trust, permissions } = domainRole(caller.Role!.Arn!);
const RoleName = 'MarcelDomainCertificates';
const PolicyName = 'ProvisionDomainCertificates';

async function provisionRole() {
  const existing = await iam.send(new GetRoleCommand({ RoleName })).catch(error => {
    if (error.name !== 'NoSuchEntity' && error.name !== 'NoSuchEntityException') throw error;
  });
  if (!existing) {
    return iam.send(new CreateRoleCommand({
      RoleName, Description: 'Marcel CloudFront certificate provisioning',
      AssumeRolePolicyDocument: JSON.stringify(trust),
    }));
  }
  const current = JSON.parse(decodeURIComponent(existing.Role!.AssumeRolePolicyDocument!));
  if (!isDeepStrictEqual(current, trust)) throw new Error('Refusing to modify a role with a different trust policy.');
  return existing;
}

const { Role } = await provisionRole();
await iam.send(new PutRolePolicyCommand({ RoleName, PolicyName, PolicyDocument: JSON.stringify(permissions) }));
console.info(`MARCEL_DOMAIN_ROLE_ARN=${Role!.Arn}`);
