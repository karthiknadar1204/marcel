import { symmetricDecrypt } from 'better-auth/crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Execution } from '../repositories/build-execution';

type BuildInput = Pick<Execution, 'attempts' | 'variables' | 'root' | 'installCommand' | 'buildCommand' | 'outputDirectory'>;

export async function decryptVariables(rows: BuildInput['variables'], encryptionKey: string) {
  const variables: Record<string, string> = Object.create(null);
  for (const { key, encryptedValue } of rows) {
    variables[key] = await symmetricDecrypt({ key: encryptionKey, data: encryptedValue });
  }
  return variables;
}

export async function archiveBuildInput(job: BuildInput, directory: string, encryptionKey: string) {
  const attempt = String(job.attempts);
  const temp = await mkdtemp(join(tmpdir(), 'marcel-input-'));
  try {
    const variables = await decryptVariables(job.variables, encryptionKey);
    const { root, installCommand, buildCommand, outputDirectory } = job;
    await writeFile(join(temp, 'build.json'), JSON.stringify({
      root, installCommand, buildCommand, outputDirectory, variables, attempt: job.attempts,
    }), { mode: 0o600 });
    const archive = join(temp, 'input.tgz');
    await Bun.$`COPYFILE_DISABLE=1 tar --no-xattrs -czf ${archive} -C ${directory} ${attempt} -C ${temp} build.json`.quiet();
    if ((await stat(archive)).size > 160 * 1024 * 1024) throw new Error('Build input exceeds the limit.');
    return await readFile(archive);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
