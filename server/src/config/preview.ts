export const previewOrigin = new URL(process.env.MARCEL_PREVIEW_ORIGIN || 'http://localhost:3004');

export function previewHost(project: string, id: string) {
  const slug = project.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 26).replace(/^-|-$/g, '');
  return (slug || 'site') + '-' + id + '.' + previewOrigin.host;
}

export function previewUrl(host: string) {
  if (host.endsWith('.on.aws') || host.endsWith('.cloudfront.net')) return 'https://' + host;
  return previewOrigin.protocol + '//' + host;
}

export function productionHost(project: string, id: string) {
  return previewHost(project, 'p' + id.replaceAll('-', ''));
}
