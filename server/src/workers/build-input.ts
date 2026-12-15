import { symmetricDecrypt } from 'better-auth/crypto';
import { packTar } from 'modern-tar/fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import type { Execution } from '../repositories/build-execution';

type BuildInput = Pick<Execution, 'attempts' | 'variables' | 'root' | 'installCommand' | 'buildCommand' | 'outputDirectory'> & Partial<Pick<Execution, 'settings'>>;

export async function decryptVariables(rows: BuildInput['variables'], encryptionKey: string) {
  const variables: Record<string, string> = Object.create(null);
  for (const { key, encryptedValue } of rows) {
    variables[key] = await symmetricDecrypt({ key: encryptionKey, data: encryptedValue });
  }
  return variables;
}

export async function archiveBuildInput(job: BuildInput, directory: string, encryptionKey: string) {
  const attempt = String(job.attempts);
  const variables = await decryptVariables(job.variables, encryptionKey);
  const { root, installCommand, buildCommand, outputDirectory } = job;
  const content = JSON.stringify({ root, installCommand, buildCommand, outputDirectory, settings: job.settings, variables, attempt: job.attempts });
  const archive = packTar([
    { type: 'directory', source: join(directory, attempt), target: attempt },
    { type: 'content', content, target: 'build.json', mode: 0o600 },
  ]);
  const chunks: Buffer[] = [];
  let size = 0;
  await pipeline(archive, createGzip(), async source => {
    for await (const chunk of source) {
      size += chunk.length;
      if (size > 160 * 1024 * 1024) throw new Error('Build input exceeds the limit.');
      chunks.push(chunk);
    }
  });
  return Buffer.concat(chunks, size);
}
