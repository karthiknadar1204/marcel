import { ECRClient, GetAuthorizationTokenCommand, DescribeImagesCommand } from '@aws-sdk/client-ecr';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { awsConfig, stackOutputs } from '../src/integrations/aws/build-stack';

const stack = process.env.MARCEL_BUILD_STACK;
if (!stack) throw new Error('Set MARCEL_BUILD_STACK.');
const { Repository: repository } = await stackOutputs(stack);
const [registry, repositoryName] = repository!.split('/');
const image = 'marcel-builder:local';
await Bun.$`docker build --platform linux/arm64 --provenance=false --tag ${image} builder`;
const id = (await Bun.$`docker image inspect ${image} --format {{.Id}}`.text()).trim();
const tag = id.replace('sha256:', '');
if (!/^[a-f0-9]{64}$/.test(tag)) throw new Error('Invalid builder image ID.');
const remote = `${repository}:${tag}`;
const host = process.env.DOCKER_HOST || (await Bun.$`docker context inspect --format {{.Endpoints.docker.Host}}`.text()).trim();
const client = new ECRClient(awsConfig);
const response = await client.send(new GetAuthorizationTokenCommand({}));
const token = response.authorizationData?.find(item => item.proxyEndpoint === 'https://' + registry)?.authorizationToken;
if (!token) throw new Error('The registry does not belong to the selected AWS project.');
const config = await mkdtemp(join(tmpdir(), 'marcel-ecr-'));
try {
  await writeFile(join(config, 'config.json'), JSON.stringify({ auths: { [registry!]: { auth: token } } }), { mode: 0o600 });
  await Bun.$`docker tag ${id} ${remote}`;
  await Bun.$`docker --config ${config} --host ${host} push ${remote}`;
} finally {
  await rm(config, { recursive: true, force: true });
}
const { imageDetails } = await client.send(new DescribeImagesCommand({ repositoryName, imageIds: [{ imageTag: tag }] }));
console.log('ImageDigest', imageDetails?.[0]?.imageDigest);
