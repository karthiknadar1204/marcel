import { expect, test } from 'bun:test';
import app from '../src/app';
import { validateRailway } from '../src/config/railway';

const shared = {
  RAILWAY_PROJECT_ID: crypto.randomUUID(),
  PROJECT_ENCRYPTION_KEY: crypto.randomUUID(),
  GITHUB_CLIENT_ID: crypto.randomUUID(),
  GITHUB_APP_PRIVATE_KEY: crypto.randomUUID(),
};

const api = {
  ...shared, BETTER_AUTH_URL: 'https://marcel.example', GITHUB_APP_SLUG: 'marcel', GITHUB_CLIENT_SECRET: crypto.randomUUID(),
};
const worker = {
  ...shared, MARCEL_BUILD_STACK: 'marcel-build', AWS_ACCESS_KEY_ID: crypto.randomUUID(), AWS_SECRET_ACCESS_KEY: crypto.randomUUID(),
};

test('the API health check is public and requires no AWS credentials', async () => {
  validateRailway('api', api);
  const response = await app.request('/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('Railway rejects a local auth origin and AWS keys on the API service', () => {
  expect(() => validateRailway('api', { ...api, BETTER_AUTH_URL: 'http://localhost:3000' })).toThrow('BETTER_AUTH_URL');
  expect(() => validateRailway('api', { ...api, ...worker })).toThrow('AWS_SECRET_ACCESS_KEY');
});

test('Railway workers require a build stack and a complete AWS key pair before polling jobs', () => {
  validateRailway('worker', worker);
  validateRailway('worker', { ...worker, AWS_SESSION_TOKEN: crypto.randomUUID() });
  for (const field of ['MARCEL_BUILD_STACK', 'GITHUB_APP_PRIVATE_KEY', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) {
    expect(() => validateRailway('worker', { ...worker, [field]: '' })).toThrow(field);
  }
  expect(() => validateRailway('worker', { ...worker, MARCEL_AWS_PROFILE: 'marcel' })).toThrow('MARCEL_AWS_PROFILE');
  expect(() => validateRailway('worker', { ...worker, AWS_REGION: 'us-east-1' })).toThrow('AWS_REGION');
});
