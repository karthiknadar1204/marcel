# Marcel CLI

Deploy a GitHub commit to [Marcel](https://deploymarcel.space), open a preview, and promote it when you're ready. The same commands work in your terminal and in a coding agent.

[Dashboard](https://deploymarcel.space/dashboard) · [Agent setup](https://deploymarcel.space/get-started.md) · [Source](https://github.com/karthiknadar1204/marcel/tree/main/cli) · [Report an issue](https://github.com/karthiknadar1204/marcel/issues)

## Deploy your first preview

You'll need **Node.js 22.14 or later**, npm, Git, and a project pushed to GitHub. In the [Marcel dashboard](https://deploymarcel.space/dashboard), open **Import project** and connect GitHub. For a private repository, give the Marcel GitHub App access to that repository.

### 1. Install and sign in

```sh
npm install -g @karthiknadar1204/marcel-cli
marcel login
marcel whoami
```

Confirm the code in your browser. Check the workspace and permissions printed by `whoami`. Production deployments, domain changes, and revenue reports each require separate approval.

### 2. Link your checkout

From your repository, run these commands on a branch you've pushed to GitHub.

```sh
marcel link --dry-run
marcel link
```

Marcel matches your GitHub `origin` and project directory to an existing project. If there's no match, it asks before creating one. Linking saves `.marcel/project.json` locally and excludes it from Git. It doesn't start a build.

For a monorepo, use `marcel link --root apps/web` to select the app inside the repository.

### 3. Check the commit and deploy

```sh
marcel deploy --dry-run
marcel deploy
```

The dry run checks the commit on GitHub. The second command follows the build and prints the preview URL when the deployment is ready. **Production stays on its current release.**

If you close the terminal, run `marcel deployments --limit 5`. Copy the deployment ID and use `marcel inspect <id> --wait` to continue watching.

## Use a coding agent

Click **Paste to Your Agent** in the [dashboard](https://deploymarcel.space/dashboard) and paste the copied prompt into your coding agent. The prompt includes your workspace name. You approve sign-in in the browser. Setup stops after checking the workspace and installing the [Marcel skill](https://github.com/karthiknadar1204/marcel/blob/main/skills/marcel/SKILL.md).

Try asking your agent to do one of these tasks.

> Show me which GitHub commit Marcel would deploy from this checkout. Wait for me to confirm before starting a preview.

> Find the first error in the last failed build and show me the relevant log lines.

If you've already installed the CLI, run `marcel skill` to read the instructions or `marcel skill --install codex` to install them. Other targets are `claude`, `cursor`, and `agents`.

## Manage a release

Use `marcel deployments` to find a deployment ID. Replace `<id>` below with that ID.

| Task | Command |
| --- | --- |
| Check the current release and rollback target | `marcel production` |
| Review a promotion | `marcel promote <id> --dry-run` |
| Promote the selected deployment | `marcel promote <id>` |
| Build the current commit directly for production | `marcel deploy --prod` |
| Restore the previous production release | `marcel rollback` |
| Resume automatic assignment for future builds | `marcel resume` |

Promoting a preview rebuilds its commit with production variables. A rollback restores a previous production build and pauses automatic assignment so the next build won't replace it unexpectedly.

### Environment variables

```sh
marcel env set API_KEY preview
marcel env list
```

Enter the value at the hidden prompt. Choose `preview`, `production`, or `both`. Variables apply to future builds. To rebuild the same commit with updated variables, use `marcel redeploy <id>` for a preview or add `--prod` for production.

### Custom domains

Replace `blog.example.com` with a hostname you control.

```sh
marcel domains add blog.example.com
```

Add the displayed records at your DNS provider. Run `marcel domains verify blog.example.com` after each change. Use `marcel domains inspect blog.example.com` to see the next required records and HTTPS status.

### Web analytics

Review the tracker change for the production site before applying it.

```sh
marcel analytics setup --dry-run
marcel analytics setup
```

Marcel can edit a Next.js layout, a custom document, or an HTML entry point. Use `--manual` to get the snippet instead. Review the change, commit it, push it, and deploy the updated site. Visit a page on the tracked domain, then check the reports.

```sh
marcel analytics verify --since 5m --wait
marcel analytics overview --period 7d --compare previous
marcel analytics pages --period 7d
marcel analytics sources --period 7d
```

## Troubleshoot a deployment

| Problem | First check |
| --- | --- |
| Sign-in failed or the workspace looks wrong | Run `marcel doctor` and `marcel whoami`. Use `marcel switch` to list saved workspaces. |
| The CLI rejects the checkout | Check `git status` and `git remote -v`. Commit local changes and push the branch before deploying. |
| The build failed | Read `marcel logs --build --deployment <id>`. |
| A page returns a server error | Run `marcel logs --status 5xx --since 1h`, then `marcel traces inspect <request-id>`. |
| A route feels slow | Run `marcel metrics --period 1h --routes` and `marcel traces --slow`. |

## Scripts and CI

Use `marcel schema` for the command catalog, permissions, and exit codes. Pass a command path to narrow the output.

```sh
marcel schema analytics overview
marcel project --json
marcel deploy --dry-run --json
```

- **Credentials** — Store a project-scoped `MARCEL_TOKEN` in your CI secret store. It takes precedence over the local keychain. See `marcel tokens create --help`.
- **Output** — Use `--json` for one result or `marcel inspect <id> --wait --jsonl` for an event stream. Keep stderr separate.
- **Retries** — Generate one UUID per intended deployment and pass it as `--request-id`. Reuse it if the same submission loses its response.
- **Confirmation** — Use `--yes` only for actions you've approved. Run `marcel <command> --help` to check available flags.
