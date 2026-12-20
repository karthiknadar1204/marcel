import Link from "next/link";
import { Snippet } from "@/components/docs/snippet";
import type { Guide } from "./guide";

export const automation: Guide = {
  slug: "automation", label: "CI & tokens", title: "Use Marcel in CI",
  description: "Give a workflow access to one project, review its deployment plan, and follow a build using structured output.",
  sections: [
    {
      id: "token", title: "Scope the token",
      body: <>
        <p>Run <code>marcel project</code> locally and replace <code>PROJECT_ID</code> with its UUID. Review the scopes for a workflow that can only read projects and deployments and deploy previews.</p>
        <Snippet>marcel tokens create preview-ci --project PROJECT_ID --scopes projects:read,deployments:read,deployments:preview --days 7 --dry-run</Snippet>
        <p>Remove <code>--dry-run</code> to create the token in a private terminal. Save the value directly in your CI secret store as <code>MARCEL_TOKEN</code>. Marcel prints it once. Never expose it to untrusted jobs.</p>
      </>,
    },
    {
      id: "plan", title: "Check the CI checkout",
      body: <>
        <p>Install the CLI in the job. Check out the pushed branch by name, with a clean working tree and a GitHub origin. Supply the project UUID explicitly because a fresh checkout has no local link.</p>
        <Snippet>{`marcel whoami --json
marcel deploy --project PROJECT_ID --dry-run --json`}</Snippet>
        <p>Compare the project, commit SHA, and environment against the expected target before submitting the job.</p>
      </>,
    },
    {
      id: "stream", title: "Submit once and watch",
      body: <>
        <p>Generate a UUID for this operation. Replace <code>REQUEST_UUID</code> with it and reuse that value on retries if you lose the response.</p>
        <Snippet>marcel deploy --project PROJECT_ID --request-id REQUEST_UUID --no-wait --json</Snippet>
        <p>Pass the returned deployment ID to <code>inspect</code>. Parse each line separately and check the final deployment status.</p>
        <Snippet>marcel inspect DEPLOYMENT_ID --project PROJECT_ID --wait --jsonl</Snippet>
        <p>Keep stderr separate from stdout. Use <Link href="/docs/troubleshooting#exit-codes">exit codes</Link> to decide whether to retry.</p>
      </>,
    },
    {
      id: "revoke", title: "Revoke access",
      body: <p>From your own signed-in terminal, find the token with <code>marcel tokens list</code>. Verify its project and name, then run <code>marcel tokens revoke TOKEN_ID</code> with the token ID. Remove the old secret from CI.</p>,
    },
  ],
};

export const troubleshooting: Guide = {
  slug: "troubleshooting", label: "Troubleshooting", title: "Troubleshooting",
  description: "Start with the error code from the CLI. Check the workspace and project before you retry an operation.",
  sections: [
    {
      id: "login", title: "Login or permission denied",
      body: <>
        <Snippet>{`marcel doctor
marcel whoami`}</Snippet>
        <p>Check which workspace and scopes the CLI uses. An injected <code>MARCEL_TOKEN</code> takes precedence over saved sign-ins. If a workflow lacks access, check the approved project and scopes with its owner.</p>
        <p>If GitHub access fails, reconnect GitHub from <Link href="/dashboard">Import project</Link> and verify the app can read the repository.</p>
      </>,
    },
    {
      id: "checkout", title: "Local changes or the wrong project",
      body: <>
        <p>For <code>DIRTY_TREE</code>, check <code>git status</code> and push the intended changes. For <code>DETACHED_HEAD</code>, check out the branch by name.</p>
        <p>For <code>PROJECT_MISMATCH</code>, compare <code>marcel project</code> with <code>git remote get-url origin</code>. Check the root directory and <Link href="/docs/projects#root">review the link</Link> before changing it.</p>
      </>,
    },
    {
      id: "timeout", title: "Build timed out or failed",
      body: <p>For <code>WAIT_TIMEOUT</code>, resume with <code>marcel inspect DEPLOYMENT_ID --wait</code>. For a failed deployment, <Link href="/docs/observability#build">check the build logs</Link>. If production is paused, <Link href="/docs/production#resume">check the rollback status</Link>.</p>,
    },
    {
      id: "exit-codes", title: "Exit codes",
      body: <>
        <p>With <code>--json</code>, read <code>error.code</code>, <code>error.hint</code>, and <code>error.retryable</code>. Run <code>marcel schema</code> to check the installed version&apos;s catalog.</p>
        <dl className="docs-options">
          {["Success", "Operation failed", "Invalid command or arguments", "Authentication required", "Permission denied", "Temporary failure"].map((label, code) =>
            <div key={code}><dt><code>{code}</code></dt><dd>{label}</dd></div>)}
        </dl>
      </>,
    },
  ],
};
