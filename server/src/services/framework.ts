import { ServiceError } from '../errors/service-error';
import { z } from 'zod';
import type { ProjectRevision } from '../types/project';
import { sha, type Revision } from '../validators/source';
import type { GitHubSource } from './github-source';

const manifest = z.object({
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
  scripts: z.object({ build: z.string().optional() }).optional(),
  packageManager: z.string().optional(),
});
type Manifest = z.infer<typeof manifest>;

const presets = [
  ['Next.js', 'next', 'next.config', '.next'],
  ['Nuxt', 'nuxt', 'nuxt.config', '.output/public'],
  ['VitePress', 'vitepress', null, '.vitepress/dist'],
  ['Docusaurus', '@docusaurus/core', null, 'build'],
  ['Eleventy', '@11ty/eleventy', null, '_site'],
  ['Parcel', 'parcel', null, 'dist'],
  ['Solid', 'vite-plugin-solid', null, 'dist'],
  ['Astro', 'astro', 'astro.config', 'dist'],
  ['SvelteKit', '@sveltejs/kit', 'svelte.config', 'build'],
  ['Remix', '@remix-run/dev', 'remix.config', 'build'],
  ['Angular', '@angular/core', 'angular', 'dist'],
  ['Gatsby', 'gatsby', 'gatsby-config', 'public'],
  ['Create React App', 'react-scripts', null, 'build'],
  ['Vue CLI', '@vue/cli-service', 'vue.config', 'dist'],
  ['Vite', 'vite', 'vite.config', 'dist'],
  ['Hono', 'hono', null, null],
] as const;

const managers = {
  bun: ['bun.lock', 'bun.lockb'],
  pnpm: ['pnpm-lock.yaml'],
  yarn: ['yarn.lock'],
  npm: ['package-lock.json', 'npm-shrinkwrap.json'],
};
type Manager = keyof typeof managers;

type Folder = { files: Set<string>; pkg?: Manifest };

function packageManager(folders: Folder[]) {
  for (const { files, pkg } of folders) {
    const declared = pkg?.packageManager?.split('@')[0];
    if (declared && Object.hasOwn(managers, declared)) return declared as Manager;
    const found = (Object.keys(managers) as Manager[]).filter(name => managers[name].some(file => files.has(file)));
    if (found.length > 1) throw new ServiceError(422, 'Multiple lockfiles found. Set packageManager in package.json.');
    if (found.length) return found[0];
  }
  return folders[0]?.pkg ? 'npm' : null;
}

export function detectBuild(folders: Folder[]) {
  const { pkg, files } = folders[0]!;
  const dependencies = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const preset = presets.find(([, dependency, config]) =>
    Object.hasOwn(dependencies, dependency) ||
    (config && ['js', 'ts', 'mjs', 'cjs', 'mts', 'cts', 'json'].some(ext => files.has(`${config}.${ext}`)))
  );
  const build = !!pkg?.scripts?.build?.trim();
  const html = !preset && !build && files.has('index.html');
  const manager = html ? null : packageManager(folders);
  const locked = manager && folders.some(folder => managers[manager].some(file => folder.files.has(file)));
  const installCommand = manager === 'npm' && locked ? 'npm ci' : manager ? `${manager} install` : null;
  return {
    framework: preset?.[0] ?? (html ? 'Static HTML' : 'Other'),
    packageManager: manager, installCommand,
    buildCommand: build && manager ? `${manager} run build` : null,
    outputDirectory: html ? '.' : preset?.[3] ?? null,
  };
}

const treeData = z.object({
  truncated: z.boolean(),
  tree: z.array(z.object({ path: z.string(), type: z.string(), mode: z.string(), sha, size: z.number().optional() })),
});
type Tree = z.infer<typeof treeData>['tree'];

async function folder(source: GitHubSource, tree: Tree): Promise<Folder> {
  const entries = tree.filter(item => item.type === 'blob' && item.mode !== '120000');
  const files = new Set(entries.map(item => item.path));
  const pkg = entries.find(item => item.path === 'package.json');
  if (!pkg) return { files };
  if (!pkg.size || pkg.size > 1024 * 1024) throw new ServiceError(422, 'package.json is empty or exceeds 1 MB.');
  const response = await source.request(`/git/blobs/${pkg.sha}`);
  const blob = z.object({ content: z.string(), encoding: z.literal('base64') }).parse(await response.json());
  try {
    const data = JSON.parse(Buffer.from(blob.content, 'base64').toString('utf8').replace(/^\uFEFF/, ''));
    return { files, pkg: manifest.parse(data) };
  } catch {
    throw new ServiceError(422, 'Marcel could not parse package.json. Check its JSON and fields.');
  }
}

export async function inspectSource(source: GitHubSource, root: string, selected: Revision): Promise<ProjectRevision> {
  const { tree, ...commit } = await source.commit(selected.branch, selected.sha);
  let treeId = tree;
  const segments = root === './' ? [] : root.split('/');
  if (segments.length > 16) throw new ServiceError(422, 'Select a directory within 16 levels of the root.');
  const trees: Tree[] = [];
  for (const segment of [...segments, null]) {
    const response = await source.request(`/git/trees/${treeId}`);
    const data = treeData.parse(await response.json());
    if (data.truncated) throw new ServiceError(422, 'The directory is too large to inspect.');
    trees.unshift(data.tree);
    if (!segment) break;
    const child = data.tree.find(entry => entry.type === 'tree' && entry.path === segment);
    if (!child) throw new ServiceError(422, 'Root directory not found in this commit.');
    treeId = child.sha;
  }
  const build = detectBuild(await Promise.all(trees.map(items => folder(source, items))));
  return { branch: selected.branch, ...commit, ...build };
}
