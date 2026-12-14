# Building a deployment platform in public

**Start date: Thursday, 10 December 2026.** A reading list for building a Vercel-style platform and writing about what we learn. The [implementation blueprint](./vercel-deployment-blueprint.md) has the architecture and acceptance tests.

## Day one · The landing page

Start the app locally. At `/`, put the product name, one sentence explaining what someone will be able to do with a GitHub repo, and a **Sign in** link to `/login`. Give that route a simple **Sign in** heading. Authentication is the next session.

The first session is done when a new visitor can open the landing page on a phone or laptop, understand its purpose, and reach the sign-in screen. Save a screenshot for the first build note and jot down why you chose that one action.

## From visitor to first deployment

Take one step per session, at whatever pace feels right.

| Step | What we build | How we know it works |
| --- | --- | --- |
| 1. Landing page | The public page and its sign-in link. | A visitor reaches `/login` from `/`. |
| 2. Authentication | Add **Continue with Google**, establish an app session, and show an empty dashboard. Set up the user, account, and session storage the auth library requires here. | Sign in, reload, and stay signed in. Sign out, then open the dashboard URL and return to sign-in. |
| 3. Connect GitHub repositories | From the dashboard, **Connect GitHub** links the account and returns to a searchable repository list in Marcel. Users select a repository in Marcel. GitHub manages additional private repository permissions. | Connect GitHub, search for a repository, select it, and reload its selection. Private repositories outside the grant stay out of the list. |
| 4. Project schema and import | Write a migration for a project with an owner, GitHub installation ID, stable repository ID, and default branch. **Import** saves the selection. | Reload and see the project. Importing the same selection twice gives one project. Another account cannot open it. |
| 5. First deployment record | Add a deployment table when the **Deploy** button needs it. Store a project ID, commit SHA, status, and creation time. | Click **Deploy** and open a persistent detail page that shows the exact commit and its queued status. |
| 6. First working preview | Have one worker build a small repo we own, capture its output, and serve the result at a preview URL. | Open the URL and see the change from that commit. Deliberately fail the next build and find the error on its detail page. |

**Continue with Google** opens the Marcel workspace. **Connect GitHub** authorizes Marcel to list repositories available to the linked GitHub account. Repository search and selection happen in Marcel. Private repositories require access for the GitHub App. [GitHub authorization and installation](https://docs.github.com/en/apps/using-github-apps/authorizing-github-apps) · [Installing a GitHub App](https://docs.github.com/en/apps/using-github-apps/installing-a-github-app-from-a-third-party)

## Repositories to keep open

| When we reach… | What to read |
| --- | --- |
| Our first static deployment | Follow a single build through Piyush Garg’s tutorial, then try serving two builds at separate URLs. [API handler](https://github.com/piyushgarg-dev/vercel-clone/blob/8a69988450aefef68ebf8704caa6718ec666d3b4/api-server/index.js) → [Build and upload](https://github.com/piyushgarg-dev/vercel-clone/blob/8a69988450aefef68ebf8704caa6718ec666d3b4/build-server/script.js) → [Request proxy](https://github.com/piyushgarg-dev/vercel-clone/blob/8a69988450aefef68ebf8704caa6718ec666d3b4/s3-reverse-proxy/index.js) · [Vercel’s deployment URL model](https://vercel.com/docs/deployments/generated-urls) |
| A running Next.js preview | Aether connects a Git import to a queue, a Docker worker, and a preview hostname. Follow the first request from the browser back to the container. [Import endpoint](https://github.com/devsargam/aether/blob/f5895ce7ac628bab6de86a9af0dc49a6dc796e22/apps/nexus/app/api/projects/import/route.ts) → [Forge worker](https://github.com/devsargam/aether/blob/f5895ce7ac628bab6de86a9af0dc49a6dc796e22/apps/forge/index.ts) → [Hostname router](https://github.com/devsargam/aether/blob/f5895ce7ac628bab6de86a9af0dc49a6dc796e22/apps/forge/proxy-server.ts) |
| Pull-request previews | Coolify shows what to create when a PR opens, update when it changes, and clean up when it closes. [Webhook handler](https://github.com/coollabsio/coolify/blob/de0744c2582cc299555c33456ed4655fc61b666f/app/Jobs/ProcessGithubPullRequestWebhook.php) · [Preview workflow](https://coolify.io/docs/applications/deployments/preview-deployments) |
| A dashboard backed by real deployments | Compare how Appwrite Sites handles preview and production with the controls its dashboard exposes. [Git deployment flow](https://appwrite.io/docs/products/sites/deploy-from-git) · [Sites backend](https://github.com/appwrite/appwrite/tree/main/src/Appwrite/Platform/Modules/Sites) · [Console](https://github.com/appwrite/console) |
| Moving builds onto another machine | devpush shows both sides of the handoff between a dashboard and a deployment agent. [Architecture](https://github.com/hunvreus/devpush/blob/aa38135d4bfc88af3447816627c45bd3bcdb3eea/docs/development.md) · [Go agent](https://github.com/hunvreus/devpush/blob/aa38135d4bfc88af3447816627c45bd3bcdb3eea/agent/internal/agent/deployment.go) |
| Framework adapters and the CLI | Compare what Vercel’s CLI produces with what OpenNext packages for AWS. [Vercel Build Output API](https://vercel.com/docs/build-output-api) · [Example outputs](https://github.com/vercel/examples/tree/main/build-output-api) · [CLI build command](https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/cli/src/commands/build/index.ts) · [OpenNext internals](https://opennext.js.org/aws/inner_workings) |

## Seven dashboard features

| Feature | Question for a build or blog post | Reference and implementation |
| --- | --- | --- |
| CDN | Can a second request for the same asset be served without reaching our server? | [Vercel CDN dashboard](https://vercel.com/changelog/vercels-cdn-gets-a-new-dashboard-experience) · [Apache Traffic Server](https://trafficserver.apache.org/) · [Cloudflare cache purging](https://developers.cloudflare.com/cache/how-to/purge-cache/) |
| Web analytics | If one page loads twenty assets, how many page views should we record? | [Vercel Web Analytics](https://vercel.com/docs/analytics) · [Umami source](https://github.com/umami-software/umami) |
| Traces | Which part of a slow request took the longest, and how do we see it? | [Vercel tracing](https://vercel.com/docs/tracing) · [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/) · [Jaeger architecture](https://www.jaegertracing.io/docs/latest/architecture/) |
| Domains | What has to happen between adding a customer’s domain and serving its first HTTPS request? | [Vercel domain setup](https://vercel.com/docs/domains/working-with-domains/add-a-domain) · [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) · [Cloudflare for SaaS](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/) |
| Logs | Where do we look when a build fails versus when a deployed app returns a 500? | [Vercel build and runtime logs](https://vercel.com/docs/logs) · [Grafana Alloy](https://grafana.com/docs/alloy/latest/) · [Grafana Loki](https://grafana.com/docs/loki/latest/) |
| CI | Can we keep a preview available for debugging while a failed test blocks production? | [Vercel CI](https://vercel.com/docs/ci) · [Woodpecker CI](https://woodpecker-ci.org/docs/intro) · [GitHub Checks API](https://docs.github.com/en/rest/checks/runs) |
| Environment variables | How can the same commit use a test database in preview and a different one in production? | [Vercel environment variables](https://vercel.com/docs/environment-variables) · [OpenBao versioned secrets](https://openbao.org/docs/secrets/kv/kv-v2/) · [Next.js build-time and runtime behavior](https://nextjs.org/docs/app/guides/environment-variables) |

## Vercel references for the user experience

- **Dashboard and navigation.** Use the published dashboard visuals and interface guidelines when sketching the team overview and deployment inspector. [Dashboard redesign](https://vercel.com/changelog/dashboard-navigation-redesign-rollout) · [Web interface guidelines](https://vercel.com/design/guidelines)
- **Promotion and rollback.** Check which actions rebuild code and which move a domain to an existing release. [Promoting deployments](https://vercel.com/docs/deployments/promoting-a-deployment) · [Instant Rollback](https://vercel.com/docs/instant-rollback)
- **Under the hood.** Use Vercel’s engineering write-ups when explaining its infrastructure in a post. [Hive build machines](https://vercel.com/blog/a-deep-dive-into-hive-vercels-builds-infrastructure) · [Fluid compute](https://vercel.com/blog/fluid-compute-takes-any-shape) · [How the CDN serves a request](https://vercel.com/docs/how-vercel-cdn-works)

## Build journal

Copy this block for each session. A failing experiment is worth recording if it explains how the system behaves.

```markdown
### YYYY-MM-DD · Question we tried to answer

- What we expected:
- What we built or changed (commit or diff):
- What we observed (command output, screenshot, or trace):
- What surprised us, and what explains it:
- Source we used:
- Next question:
- Published post:
```
