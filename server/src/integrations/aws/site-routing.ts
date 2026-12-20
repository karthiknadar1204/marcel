import type { CacheBehavior, DefaultCacheBehavior, DistributionConfig } from '@aws-sdk/client-cloudfront';

const staticPath = '/_next/static/*';
const cachingOptimized = '658327ea-f89d-4fab-a63d-7e88639e58f6';
const cachingDisabled = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
const allViewerExceptHost = 'b689b0a8-53d0-40ab-baf2-68738e2966ac';

function staticBehavior(site: DefaultCacheBehavior): CacheBehavior {
  return {
    PathPattern: staticPath,
    TargetOriginId: site.TargetOriginId,
    ViewerProtocolPolicy: site.ViewerProtocolPolicy,
    FunctionAssociations: site.FunctionAssociations,
    Compress: true,
    FieldLevelEncryptionId: '',
    CachePolicyId: cachingOptimized,
    AllowedMethods: {
      Quantity: 2, Items: ['GET', 'HEAD'],
      CachedMethods: { Quantity: 2, Items: ['GET', 'HEAD'] },
    },
  };
}

type SiteRouting = Pick<DistributionConfig, 'Origins' | 'DefaultCacheBehavior' | 'CacheBehaviors'>;

export function siteRouting(origin: string, redirectArn: string | null): SiteRouting {
  const site: DefaultCacheBehavior = {
    TargetOriginId: 'site', ViewerProtocolPolicy: 'redirect-to-https', Compress: true,
    CachePolicyId: cachingDisabled, OriginRequestPolicyId: allViewerExceptHost,
    AllowedMethods: { Quantity: 7, Items: ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'] },
  };
  if (redirectArn) {
    site.FunctionAssociations = { Quantity: 1, Items: [{ EventType: 'viewer-request', FunctionARN: redirectArn }] };
  }
  return {
    Origins: { Quantity: 1, Items: [{
      Id: 'site', DomainName: origin, CustomOriginConfig: { HTTPPort: 80, HTTPSPort: 443, OriginProtocolPolicy: 'https-only',
        OriginSslProtocols: { Quantity: 1, Items: ['TLSv1.2'] } },
    }] },
    DefaultCacheBehavior: site,
    CacheBehaviors: { Quantity: 1, Items: [staticBehavior(site)] },
  };
}

export function hasStaticRoute(config: Pick<DistributionConfig, 'CacheBehaviors'>) {
  return config.CacheBehaviors?.Items?.some(({ PathPattern }) =>
    PathPattern === staticPath || PathPattern === staticPath.slice(1)) ?? false;
}

export function addStaticRoute(config: DistributionConfig): DistributionConfig {
  if (!config.DefaultCacheBehavior || hasStaticRoute(config)) return config;
  const items = [...(config.CacheBehaviors?.Items ?? []), staticBehavior(config.DefaultCacheBehavior)];
  return { ...config, CacheBehaviors: { Quantity: items.length, Items: items } };
}
