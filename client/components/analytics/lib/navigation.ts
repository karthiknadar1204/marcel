export function navigate(target: string) {
  const site = target.split('/')[2];
  location.assign(site ? `?site=${site}&settings=1` : location.pathname);
}
