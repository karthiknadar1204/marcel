import type { DistributionConfig } from '@aws-sdk/client-cloudfront';
import { expect, test } from 'bun:test';
import { runInNewContext } from 'node:vm';
import { redirectCode } from '../src/integrations/aws/domain-routing';
import { addStaticRoute, siteRouting } from '../src/integrations/aws/site-routing';

const origin = 'site.lambda-url.ap-southeast-2.on.aws';
const redirect = 'arn:aws:cloudfront::123456789012:function/marcel-domains-example';

test('project URLs and custom domains cache only Next.js static assets', () => {
  for (const arn of [null, redirect]) {
    const { Origins, DefaultCacheBehavior: site, CacheBehaviors } = siteRouting(origin, arn);
    expect(Origins?.Items?.[0]?.DomainName).toBe(origin);
    expect(site?.CachePolicyId).toBe('4135ea2d-6df8-44a3-9df3-4b5a84be39ad');
    expect(site?.AllowedMethods?.Items).toContain('POST');
    expect(CacheBehaviors?.Quantity).toBe(1);
    expect(CacheBehaviors?.Items?.map(item => item.PathPattern)).toEqual(['/_next/static/*']);
    const assets = CacheBehaviors?.Items?.[0];
    expect(assets?.CachePolicyId).toBe('658327ea-f89d-4fab-a63d-7e88639e58f6');
    expect(assets?.OriginRequestPolicyId).toBeUndefined();
    expect(assets?.AllowedMethods?.Items).toEqual(['GET', 'HEAD']);
    expect(assets?.Compress).toBe(true);
    for (const behavior of [site, assets]) {
      expect(behavior?.TargetOriginId).toBe(Origins?.Items?.[0]?.Id);
      expect(behavior?.ViewerProtocolPolicy).toBe('redirect-to-https');
      expect(behavior?.FunctionAssociations?.Items ?? []).toEqual(
        arn ? [{ EventType: 'viewer-request', FunctionARN: arn }] : [],
      );
    }
  }
});

test('the domain function redirects static files with their path and query string intact', () => {
  const handle = runInNewContext(redirectCode(['www.example.com'], 'example.com') + '\nhandler');
  const request = {
    uri: '/_next/static/chunks/123.js', querystring: { v: { value: '2' } },
    headers: { host: { value: 'www.example.com' } },
  };
  expect(handle({ request })).toMatchObject({
    statusCode: 308, headers: { location: { value: 'https://example.com/_next/static/chunks/123.js?v=2' } },
  });
  request.headers.host.value = 'example.com';
  expect(handle({ request })).toBe(request);
});

test('upgrading a domain preserves its origin, redirects and other rules and runs only once', () => {
  const current: DistributionConfig = {
    CallerReference: 'project', Comment: 'Marcel domains project', Enabled: true,
    ConnectionMode: 'tenant-only', ...siteRouting(origin, redirect),
  };
  const previous = { ...current, CacheBehaviors: { Quantity: 0 } };
  expect(addStaticRoute(previous)).toEqual(current);
  const asset = current.CacheBehaviors!.Items![0]!;
  const existing = { ...asset, PathPattern: '/images/*' };
  const upgraded = addStaticRoute({ ...previous, CacheBehaviors: { Quantity: 1, Items: [existing] } });
  expect(upgraded.CacheBehaviors).toEqual({ Quantity: 2, Items: [existing, asset] });
  expect(addStaticRoute(upgraded)).toBe(upgraded);
  const normalized = { ...current, CacheBehaviors: { Quantity: 1, Items: [{ ...asset, PathPattern: '_next/static/*' }] } };
  expect(addStaticRoute(normalized)).toBe(normalized);
});
