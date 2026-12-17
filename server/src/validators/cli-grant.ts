import { z } from 'zod';

const basicScopes = [
  'projects:read', 'deployments:read', 'deployments:preview', 'environment:read', 'environment:write',
  'domains:read', 'logs:read', 'observability:read', 'analytics:read', 'analytics:write',
] as const;
const agentScopes = [...basicScopes, 'revenue:read', 'deployments:production', 'domains:write'] as const;
type AgentScope = typeof agentScopes[number];
export type CliScope = AgentScope | 'projects:create' | 'tokens:manage';

const dependencies: Partial<Record<AgentScope, AgentScope[]>> = {
  'deployments:preview': ['projects:read', 'deployments:read'],
  'deployments:production': ['projects:read', 'deployments:read'],
  'environment:write': ['environment:read'],
  'analytics:write': ['analytics:read'],
  'revenue:read': ['analytics:read'],
  'domains:write': ['domains:read'],
};

export const permissions = z.array(z.enum(agentScopes)).min(1).max(agentScopes.length)
  .refine(scopes => new Set(scopes).size === scopes.length);
export function missingDependency(scopes: AgentScope[]) {
  for (const scope of scopes) {
    const missing = dependencies[scope]?.filter(required => !scopes.includes(required));
    if (missing?.length) return scope + ' also requires ' + missing.join(', ') + '.';
  }
}

const selection = { projectId: z.uuid().optional(), scopes: permissions.optional() };
export const deviceRequest = z.strictObject(selection).refine(input => !input.scopes || !!input.projectId);
export const deviceDecision = z.strictObject({
  ...selection,
  code: z.string().trim().toUpperCase().transform(value => value.replace('-', '')).pipe(z.string().regex(/^[A-Z2-9]{8}$/)),
  decision: z.enum(['approve', 'production', 'domains', 'production-domains', 'deny']),
  revenue: z.boolean().optional(),
}).refine(input => !input.scopes || (!!input.projectId && !input.revenue && ['approve','deny'].includes(input.decision)));
export const approvedGrant = z.strictObject({ projectId: z.uuid().optional(), scopes: permissions });

export function approvedScopes(input: z.infer<typeof deviceDecision>) {
  if (input.scopes) return input.scopes;
  const scopes: AgentScope[] = [...basicScopes];
  if (input.revenue) scopes.push('revenue:read');
  if (input.decision.includes('production')) scopes.push('deployments:production');
  if (input.decision.includes('domains')) scopes.push('domains:write');
  return scopes;
}
