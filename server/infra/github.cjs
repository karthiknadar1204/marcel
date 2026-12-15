const { createHmac, timingSafeEqual } = require('node:crypto');
const { SQSClient, SendMessageCommand } = require('@aws-sdk/client-sqs');
const queue = new SQSClient();

function parseDelivery(kind, payload) {
  const { repository, installation, pull_request: pr, action, ref, after, deleted } = payload;
  if (!installation?.id || !repository?.id) return;
  const source = { installationId: installation.id, repositoryId: repository.id, repository: repository.full_name };
  if (kind === 'push' && ref?.startsWith('refs/heads/')) {
    return { ...source, branch: ref.slice(11), sha: after, action: deleted ? 'delete' : 'push' };
  }
  if (kind !== 'pull_request' || pr?.head?.repo?.id !== repository.id ||
      !['opened', 'reopened', 'synchronize', 'closed'].includes(action)) return;
  return { ...source, branch: pr.head.ref, sha: pr.head.sha, pullRequest: pr.number,
    action: action === 'closed' ? 'close' : 'pull_request' };
}

exports.handler = async ({ requestContext, headers, body, isBase64Encoded }) => {
  if (requestContext.http.method !== 'POST' || !body) return { statusCode: 405 };
  const bytes = Buffer.from(body, isBase64Encoded ? 'base64' : 'utf8');
  const signature = headers['x-hub-signature-256'] ?? '';
  if (!/^sha256=[0-9a-f]{64}$/.test(signature)) return { statusCode: 401 };
  const expected = createHmac('sha256', process.env.SECRET).update(bytes).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) return { statusCode: 401 };
  const delivery = parseDelivery(headers['x-github-event'], JSON.parse(bytes.toString()));
  if (!delivery) return { statusCode: 204 };
  const message = { ...delivery, id: headers['x-github-delivery'] };
  await queue.send(new SendMessageCommand({ QueueUrl: process.env.QUEUE, MessageBody: JSON.stringify(message) }));
  return { statusCode: 202 };
};
