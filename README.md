# Marcel

Deploy a GitHub commit to a preview URL, check the build logs, and decide when it goes live. Marcel hosts static sites and server-rendered Next.js apps. You can use the dashboard, the CLI, or your coding agent.

**[Open Marcel](https://deploymarcel.space)** · [CLI docs](https://deploymarcel.space/docs) · [npm](https://www.npmjs.com/package/@karthiknadar1204/marcel-cli) · [Agent setup](https://deploymarcel.space/get-started.md) · [How it works](#how-a-deployment-works)

![Marcel showing the production deployment of kitkat.blog, its Git commit, domains, and request metrics](docs/project-overview.png)

I built Marcel because I kept clicking **Deploy** on Vercel and wanted to understand what happened between choosing a commit and opening a live URL. [kitkat.blog](https://kitkat.blog) runs on Marcel. The [source for the blog](https://github.com/karthiknadar1204/blog) and the [articles about building Marcel](#engineering-notes) are public.

## Deploy a project

### From the dashboard

1. [Sign in](https://deploymarcel.space/login), select **Import project**, and connect GitHub. For a private repository, grant the Marcel GitHub App access to it.
2. Choose a repository and branch. Check the commit, project root, and detected build settings. Add any environment variables the app needs.
3. Submit the import to start the first deployment. Follow the build logs and open the URL when the status changes to **Ready**.

### From the terminal

With GitHub connected, open a clean checkout of a branch you've pushed. Use Node.js 22.14 or later.

```sh
npm install -g @karthiknadar1204/marcel-cli
marcel login
marcel link
marcel deploy
```

`marcel link` matches the repository to a project or asks to create one. `marcel deploy` builds a **preview**. To put it on your production domain, review the target with `marcel promote <id> --dry-run`, then run `marcel promote <id>` with the preview's deployment ID.

[Read the CLI guide](cli/README.md) for monorepos, production releases, DNS, analytics, and CI.

### From a coding agent

Click **Paste to Your Agent** in the [workspace dashboard](https://deploymarcel.space/dashboard). Paste the prompt into Codex, Claude Code, or Cursor and approve the sign-in through your browser. The [setup instructions](https://deploymarcel.space/get-started.md) check the workspace and install the [Marcel skill](skills/marcel/SKILL.md). You choose what to deploy next.

> Deploy the current commit as a preview. Check that the homepage loads and send me the URL. If the build fails, show me the first error.

## After the first deployment

| Task | What to check | CLI |
| --- | --- | --- |
| Review a build | Find its commit, status, and preview URL. | `marcel inspect <id>` |
| Roll back | Check the live release and previous production target before switching traffic. | `marcel rollback --dry-run` |
| Connect a domain | Follow the DNS records for ownership, HTTPS, and routing. | `marcel domains inspect <hostname>` |
| Separate preview and production | Check which variables apply to each environment without printing values. | `marcel env list` |
| Debug a slow page | Find requests over one second, then inspect the spans for a request ID. | `marcel traces --slow` |
| Measure traffic | Install the tracker and check which pages people visit. | `marcel analytics pages --period 7d` |

<details>
<summary>View the observability dashboard for the blog</summary>

![Marcel showing CDN requests, function invocations, runtime errors and latency over twelve hours](docs/observability.png)

</details>

## How a deployment works

Follow one commit from the CLI to production.

| Stage | What Marcel does | Code |
| --- | --- | --- |
| Queue | The API verifies the GitHub revision and records the deployment in PostgreSQL. SQS delivers the deployment ID to a worker. | [Deployment service](server/src/services/cli-deployment.ts) · [Queue](server/src/integrations/aws/deployment-queue.ts) |
| Prepare | The worker reserves capacity and fetches the source for that commit. It packages the files and build settings for transfer through S3. | [Worker](server/src/workers/cloud-build.ts) · [Build input](server/src/workers/build-input.ts) |
| Build | An isolated ECS Fargate task installs dependencies and runs the project's build command. | [Task launcher](server/src/workers/execute-build.ts) · [Builder](server/builder/run.mjs) |
| Publish | Marcel packages the output, publishes a Lambda version, and checks the site before marking it ready. | [Publisher](server/src/workers/publish.ts) · [Runtime](server/src/workers/host-site.ts) |
| Serve | CloudFront routes requests for a custom domain to the project. Marcel tracks which release serves production. | [Domain routing](server/src/integrations/aws/domain-routing.ts) · [Production](server/src/repositories/production.ts) |

**Promotion and rollback take different paths.** Promoting a preview rebuilds the commit with production variables. Rolling back restores a previous production build and pauses automatic assignment until you resume it.

[View the full architecture diagram](docs/marcel-infrastructure.excalidraw.png) · [Open the editable Excalidraw file](docs/marcel-infrastructure.excalidraw)

<details>
<summary>Show the deployment and custom domain diagram</summary>

![GitHub import, queue, isolated build, preview, production routing, and DNS verification for kitkat.blog](docs/marcel-infrastructure.excalidraw.png)

</details>

## Explore the repository

| Directory | Contents |
| --- | --- |
| [client/](client/) | Next.js dashboard, project imports, deployment views, and analytics |
| [server/src/](server/src/) | Bun and Hono API, Drizzle models, GitHub integration, workers, and analytics ingestion |
| [server/builder/](server/builder/) | Docker image and build runner for user projects |
| [server/infra/](server/infra/) | Infrastructure definitions for builds, hosting, and analytics |
| [cli/](cli/) | TypeScript CLI, command schema, and integration tests |
| [skills/marcel/](skills/marcel/) | Instructions bundled with the CLI for coding agents |

The client, server, and CLI have separate dependencies. To work on the CLI locally, run the following from the repository root with Node.js 22.14 or later.

```sh
cd cli
npm ci
npm run check
npm test
node dist/index.js --help
```

The default tests run locally. [Live integration tests](cli/tests/live.test.mjs) require an explicitly configured Marcel project.

## Engineering notes

1. [What happens when you click Deploy?](https://kitkat.blog/writing/what-happens-when-you-click-deploy) follows the blog from an exact GitHub commit to a live release.
2. [What happens when 500 users click Deploy at the same time?](https://kitkat.blog/writing/what-happens-when-500-users-click-deploy) looks at queueing, build limits, and fairness between workspaces.
3. [What happens when you add a custom domain?](https://kitkat.blog/writing/how-marcel-connects-a-custom-domain) follows a hostname through DNS verification, HTTPS, and routing.

## Credits

[Vercel](https://vercel.com) inspired the deployment workflow. [Piyush Garg's Vercel clone](https://github.com/piyushgarg-dev/vercel-clone) and [Sargam's Aether](https://github.com/devsargam/aether) helped me understand build workers and request routing. [Surendra Pandar's Minilytics](https://github.com/surendrapandar/minilytics) was the reference for Marcel's web analytics.

[Report an issue](https://github.com/karthiknadar1204/marcel/issues) with the steps to reproduce it. Remove credentials and environment values from logs before sharing them.
