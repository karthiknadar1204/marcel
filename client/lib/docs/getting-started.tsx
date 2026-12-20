import Link from "next/link";
import { Snippet } from "@/components/docs/snippet";
import type { Guide } from "./guide";

export const gettingStarted: Guide[] = [
  {
    slug: "", label: "Quickstart", title: "Marcel CLI",
    description: "Deploy a GitHub commit from your terminal and open a preview without changing what visitors see in production.",
    sections: [
      {
        id: "install", title: "Install the CLI",
        body: <>
          <p>Use Node.js 22.14 or later, npm, and Git. Install Marcel once, then check that your terminal can find it.</p>
          <Snippet>npm install -g @karthiknadar1204/marcel-cli</Snippet>
          <Snippet>marcel --version</Snippet>
          <p>Working in Codex, Claude Code, or Cursor? <Link href="/docs/agents">Set up your coding agent</Link> instead.</p>
        </>,
      },
      {
        id: "sign-in", title: "Sign in to Marcel",
        body: <>
          <Snippet>marcel login</Snippet>
          <p>Match the code in your terminal with the one in your browser and approve the sign-in. The default permissions cover preview deployments.</p>
          <p>In the <Link href="/dashboard">dashboard</Link>, open <strong>Import project</strong> and connect GitHub. For a private repository, grant the Marcel GitHub App access to that repository. Return to your terminal after connecting.</p>
        </>,
      },
      {
        id: "link", title: "Link your repository",
        body: <>
          <p>Open a local checkout of a site you&apos;ve pushed to GitHub. Run the following commands from the repository root.</p>
          <Snippet>{`marcel whoami
marcel link`}</Snippet>
          <p>Check the workspace name. Marcel finds a matching project or asks to create one. Linking saves the selection on this machine and leaves the build queue unchanged.</p>
          <p>If your app lives in a subdirectory, <Link href="/docs/projects#root">choose the project root</Link> when you link it.</p>
        </>,
      },
      {
        id: "preview", title: "Deploy a preview",
        body: <>
          <p>Check that your branch is pushed and your working tree is clean. If the build needs an API key, <Link href="/docs/environment-variables">set the preview variable</Link> first.</p>
          <Snippet>marcel deploy --dry-run</Snippet>
          <p>Compare the commit SHA with <code>git rev-parse HEAD</code>. When the commit and project match, start the build.</p>
          <Snippet>marcel deploy</Snippet>
          <p>Marcel prints the deployment ID and follows the build. When the status reaches <code>ready</code>, open the preview URL and check your changes.</p>
        </>,
      },
      {
        id: "next", title: "Go live",
        body: <p>Use the deployment ID to <Link href="/docs/production">promote the preview</Link>. If the build failed, <Link href="/docs/observability#build">read its build logs</Link> before retrying.</p>,
      },
    ],
  },
  {
    slug: "agents", label: "Coding agents", title: "Connect a coding agent",
    description: "Let your agent set up the CLI and confirm its workspace. You choose the first task after setup.",
    sections: [
      {
        id: "prompt", title: "Copy the setup prompt",
        body: <>
          <p>Open your <Link href="/dashboard">workspace</Link> and click <strong>Paste to Your Agent</strong>. Paste the text into a coding agent that can read URLs and run terminal commands. The dashboard includes the workspace name in the prompt.</p>
          <p>For setup without a preselected workspace, use this prompt.</p>
          <Snippet prompt>Set up Marcel for me. Fetch https://deploymarcel.space/get-started.md and follow it.</Snippet>
          <p>Review the <a href="/get-started.md">setup instructions</a> to see which commands the agent will run.</p>
        </>,
      },
      {
        id: "approve", title: "Approve access",
        body: <>
          <p>If the CLI needs a login, open the device link the agent provides. Confirm the code and workspace in your browser. Keep production, domain changes, and revenue access off unless the task needs them.</p>
          <p>The agent checks the workspace, CLI version, and permissions. Setup leaves your project files and deployments unchanged.</p>
        </>,
      },
      {
        id: "tasks", title: "Give the agent a task",
        body: <>
          <p>Start with a linked checkout. Ask the agent to check the target before it creates a preview.</p>
          <Snippet prompt>Check the linked Marcel project and show me the branch and commit you would deploy. Wait for my approval before creating a preview.</Snippet>
          <p>For a project with analytics, try a read-only request.</p>
          <Snippet prompt>Which pages got the most visits in the last 7 days? Compare them with the previous week and include the site timezone.</Snippet>
        </>,
      },
      {
        id: "skill", title: "Install the skill manually",
        body: <>
          <p>If the CLI is already installed, choose one target. Replace <code>codex</code> with <code>claude</code>, <code>cursor</code>, or <code>agents</code> for clients that use the shared skills directory.</p>
          <Snippet>marcel skill --install codex</Snippet>
          <p>Run <code>marcel skill</code> to print the instructions. The installer preserves local edits and reports a conflict if the file differs.</p>
        </>,
      },
    ],
  },
  {
    slug: "projects", label: "Projects & workspaces", title: "Projects and workspaces",
    description: "A workspace holds your projects. A local link tells the CLI which project to use for this checkout.",
    sections: [
      {
        id: "account", title: "Check the active workspace",
        body: <>
          <Snippet>{`marcel doctor
marcel whoami
marcel projects --limit 10`}</Snippet>
          <p>Check the API connection, sign-in expiry, permissions, and project IDs. Run <code>marcel switch</code> to list saved sign-ins. Use <code>marcel switch my-team-1000</code> with your workspace slug to change accounts.</p>
          <p>On a machine without a browser, run <code>marcel login --no-browser</code> and open the displayed URL on another device. <code>marcel logout</code> revokes the active sign-in and removes it from the system keychain.</p>
        </>,
      },
      {
        id: "root", title: "Select the project root",
        body: <>
          <p>For a repository with a frontend in <code>apps/web</code>, use the path relative to the Git root. The dry run checks for a matching project before you save the link.</p>
          <Snippet>{`marcel link --root apps/web --dry-run
marcel link --root apps/web
marcel project`}</Snippet>
          <p>Check the repository, directory, framework, and production branch. The CLI stores the link in <code>.marcel/project.json</code> and adds the folder to Git&apos;s local exclude file.</p>
        </>,
      },
      {
        id: "select", title: "Choose an existing project",
        body: <>
          <p>Supply the project ID from <code>marcel projects</code> if several projects use the same repository. The repository and root must match. Replace <code>PROJECT_ID</code> with the project UUID.</p>
          <Snippet>marcel link --project PROJECT_ID --root apps/web</Snippet>
          <p>For a single lookup without relinking, run <code>marcel project --project PROJECT_ID</code>. After switching workspaces, check the saved link before deploying.</p>
        </>,
      },
    ],
  },
];
