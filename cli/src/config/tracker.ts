import { lstatSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import { CliError } from '../output/index.js';

function regular(root: string, path: string) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return false;
  if (!stat.isFile() || realpathSync(path) !== path || !path.startsWith(root + sep)) {
    throw new CliError('UNSAFE_PATH', 'Use a regular file within this repository.');
  }
  return true;
}

export function trackerTarget(checkout: string, directory: string, framework: string | null) {
  const repo = realpathSync(checkout);
  const root = resolve(repo, directory);
  if ((root !== repo && !root.startsWith(repo + sep)) || realpathSync(root) !== root) {
    throw new CliError('UNSAFE_PATH', 'Project root must be inside the linked checkout.');
  }
  const manifest = join(root, 'package.json');
  const pkg = regular(repo, manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : {};
  const next = pkg.dependencies?.next || pkg.devDependencies?.next || framework === 'Next.js';
  const targets = next ? ['app/layout', 'src/app/layout', 'pages/_document', 'src/pages/_document']
    .flatMap(name => ['tsx', 'jsx', 'js'].map(ext => name + '.' + ext)) : ['index.html'];
  const path = targets.map(file => join(root, file)).find(file => regular(repo, file));
  if (!path) return null;
  const source = readFileSync(path, 'utf8');
  const mode = !next ? 'html' : path.includes('/pages/_document.') ? 'document' : 'layout';
  return { path, source, mode, repo };
}

type Target = NonNullable<ReturnType<typeof trackerTarget>>;

export function trackerEdit(file: Target | null, origin: string, id: string, domain: string, cookieless: boolean, replaceSite?: string) {
  const tags = file?.source.match(/<[^<>]*\bdata-website-id\s*=[^<>]*>/g) ?? [];
  const matches = tags.filter(tag => tag.match(/\bdata-hostname\s*=\s*["']([^"']+)["']/)?.[1] === domain);
  const sameHost = matches[0];
  const url = origin + '/js/script.js';
  if (replaceSite !== undefined) {
    const previous = sameHost?.match(/\bdata-website-id\s*=\s*["']([\w-]+)["']/)?.[1];
    const current = sameHost?.match(/\bsrc\s*=\s*["']([^"']+)["']/)?.[1];
    if (!file || !sameHost || matches.length !== 1 || !previous || previous !== replaceSite ||
        (current !== url && current !== url + '?site=' + previous)) {
      throw new CliError('TRACKER_MISMATCH', 'Expected exactly one matching tracker for this domain, site ID and collector.');
    }
    if (sameHost.includes('data-cookieless') !== cookieless) {
      throw new CliError('TRACKER_MISMATCH', 'Keep the original cookie setting when replacing a tracker.');
    }
    const snippet = sameHost.replace(/(\bdata-website-id\s*=\s*["'])[\w-]+/, '$1' + id)
      .replace(url + '?site=' + previous, url + '?site=' + id);
    return { snippet, content: file.source.replace(sameHost, () => snippet), changes: previous === id ? [] : [snippet] };
  }
  const distinct = sameHost ? sameHost.includes(url + '?site=') : tags.length > 0;
  const src = url + (distinct ? '?site=' + id : '');
  const attributes = 'data-website-id="' + id + '" data-hostname="' + domain + '"' +
    (cookieless ? ' data-cookieless="true"' : '') + ' src="' + src + '"';
  const tag = '<script defer ' + attributes + '></script>';
  if (!file) return { snippet: tag, content: null, changes: [] };
  const { source, mode } = file;
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const imported = source.match(/^import\s+([\w$]+)\s+from\s+["']next\/script["']/m)?.[1];
  const component = imported ?? 'MarcelScript';
  const snippet = mode === 'layout' ? '<' + component + ' ' + attributes + ' />'
    : mode === 'document' ? '<script defer ' + attributes + ' />' : tag;
  if (sameHost && sameHost.match(/\bdata-website-id\s*=\s*["']([^"']+)["']/)?.[1] === id &&
      sameHost.match(/\bsrc\s*=\s*["']([^"']+)["']/)?.[1] === src && sameHost.includes('data-cookieless') === cookieless) {
    return { snippet, content: source, changes: [] };
  }
  if (sameHost || tags.some(tag => !tag.includes('data-hostname') || !tag.includes(url))) {
    throw new CliError('TRACKER_EXISTS', 'A tracker is already installed. Review the existing site ID and domain before continuing.');
  }
  if (source.match(/<\/body\s*>/gi)?.length !== 1) {
    throw new CliError('MANUAL_SETUP', 'Cannot identify a single closing body tag. Use --manual for the snippet.');
  }
  const changes = [snippet];
  let content = source.replace(/([ \t]*)<\/body\s*>/i, (match, indent) => indent + '  ' + snippet + eol + match);
  if (mode === 'layout' && !imported) {
    if (/\bMarcelScript\b/.test(source)) throw new CliError('MANUAL_SETUP', 'MarcelScript is in use. Use --manual.');
    const line = 'import MarcelScript from "next/script";';
    changes.unshift(line);
    const pos = content.search(/^import\s/m);
    if (pos < 0 && /^\s*['"]use (client|server)['"]/m.test(source)) {
      throw new CliError('MANUAL_SETUP', 'Could not safely place a script import. Use --manual.');
    }
    const at = Math.max(pos, 0);
    content = content.slice(0, at) + line + eol + content.slice(at);
  }
  return { snippet, content, changes };
}

export function applyTracker(file: Target, content: string) {
  if (!regular(file.repo, file.path) || readFileSync(file.path, 'utf8') !== file.source) {
    throw new CliError('FILE_CHANGED', 'File changed while reviewing setup. Run setup again.');
  }
  const tmp = file.path + '.' + randomUUID();
  writeFileSync(tmp, content, { flag: 'wx', mode: lstatSync(file.path).mode });
  try { renameSync(tmp, file.path); }
  catch (error) { unlinkSync(tmp); throw error; }
}
