export const examples: Record<string, string> = {
  schema: "marcel schema analytics overview",
  skill: "marcel skill",
  login: "marcel login --no-browser",
  logout: "marcel logout",
  whoami: "marcel whoami --json",
  switch: "marcel switch",
  doctor: "marcel doctor",
  "tokens authorize": "marcel tokens authorize --project PROJECT_ID --scopes projects:read,deployments:read",
  "tokens list": "marcel tokens list --limit 5",
  "tokens create": "marcel tokens create ci --project PROJECT_ID --days 7 --dry-run",
  "tokens revoke": "marcel tokens revoke TOKEN_ID --dry-run",
  link: "marcel link --root apps/web --dry-run",
  projects: "marcel projects --page 1 --limit 10",
  project: "marcel project --json",
  deploy: "marcel deploy --dry-run --json",
  redeploy: "marcel redeploy DEPLOYMENT_ID --no-cache --dry-run",
  inspect: "marcel inspect DEPLOYMENT_ID --wait --jsonl",
  deployments: "marcel deployments --env preview --limit 5",
  cancel: "marcel cancel DEPLOYMENT_ID --dry-run",
  production: "marcel production --limit 5",
  promote: "marcel promote DEPLOYMENT_ID --dry-run",
  rollback: "marcel rollback --dry-run",
  resume: "marcel resume --dry-run",
  "env list": "marcel env list production",
  "env add": "marcel env add API_KEY preview --dry-run",
  "env set": "marcel env set API_KEY preview --dry-run",
  "env import": "marcel env import .env.local preview --dry-run",
  "env remove": "marcel env remove API_KEY preview --dry-run",
  "domains list": "marcel domains list",
  "domains inspect": "marcel domains inspect blog.example.com",
  "domains add": "marcel domains add blog.example.com --dry-run",
  "domains verify": "marcel domains verify blog.example.com --wait",
  "domains remove": "marcel domains remove blog.example.com --dry-run",
  "domains primary": "marcel domains primary blog.example.com --dry-run",
  "domains redirect": "marcel domains redirect www.example.com on --dry-run",
  logs: "marcel logs --status 5xx --since 30m --limit 10",
  traces: "marcel traces --slow --since 1h",
  "traces inspect": "marcel traces inspect REQUEST_ID",
  metrics: "marcel metrics --period 1h --routes",
  "analytics setup": "marcel analytics setup --dry-run",
  "analytics verify": "marcel analytics verify --since 5m --wait",
  "analytics overview": "marcel analytics overview --period 7d --compare previous",
  "analytics pages": "marcel analytics pages --period 30d --limit 10",
  "analytics sources": "marcel analytics sources --period 7d --filter page=/",
  "analytics countries": "marcel analytics countries --period 30d --limit 5",
  "analytics devices": "marcel analytics devices --period 7d",
  "analytics goals": "marcel analytics goals --period 30d",
  "analytics funnels": "marcel analytics funnels --step page:/ --step goal:signup",
  "analytics bots": "marcel analytics bots --period 7d --filter group=indexing",
  "analytics revenue": "marcel analytics revenue --period 30d --compare previous",
  "analytics realtime": "marcel analytics realtime --limit 5",
};

export function exampleNote(example: string) {
  if (example.includes("DEPLOYMENT_ID")) return "Replace DEPLOYMENT_ID with an ID from marcel deployments.";
  if (example.includes("REQUEST_ID")) return "Replace REQUEST_ID with a request ID from marcel logs.";
  if (example.includes("TOKEN_ID")) return "Replace TOKEN_ID with an ID from marcel tokens list.";
  if (example.includes("PROJECT_ID")) return "Replace PROJECT_ID with the project UUID from marcel projects.";
  if (example.includes("example.com")) return "Replace the example hostname with your own.";
  if (example.includes("--dry-run")) return "This checks the proposed change without applying it.";
  return null;
}
