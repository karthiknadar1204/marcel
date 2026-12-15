import { appAuth } from '../src/integrations/github/client';
import { stackOutputs } from '../src/integrations/aws/build-stack';

const secret = process.env.GITHUB_WEBHOOK_SECRET;
const stack = process.env.MARCEL_HOSTING_STACK;
if (!stack || !secret) throw new Error('Configure the hosting stack and webhook secret first.');
const { WebhookUrl: url } = await stackOutputs(stack);
if (!url || new URL(url).protocol !== 'https:') throw new Error('Missing webhook endpoint.');
const { token } = await (await appAuth())({ type: 'app' });
const response = await fetch('https://api.github.com/app/hook/config', {
  method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify({ url, secret, content_type: 'json', insecure_ssl: '0' }),
});
if (!response.ok) throw new Error('GitHub webhook configuration failed (' + response.status + ').');
console.info('Webhook configured', url);
