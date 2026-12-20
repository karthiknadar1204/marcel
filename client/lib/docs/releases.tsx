import Link from "next/link";
import { Snippet } from "@/components/docs/snippet";
import type { Guide } from "./guide";

export const releases: Guide[] = [
  {
    slug: "deployments", label: "Deployments", title: "Preview deployments",
    description: "A preview gives a pushed commit its own URL. Use it to test a change before it reaches your production domain.",
    sections: [
      {
        id: "plan", title: "Check the source",
        body: <>
          <p>From the <Link href="/docs/projects">linked repository</Link>, verify the Git branch and the commit that Marcel found on GitHub.</p>
          <Snippet>{`git status --short --branch
marcel project
marcel deploy --dry-run --json`}</Snippet>
          <p>Check <code>commitSha</code>, <code>root</code>, and <code>environment</code>. The CLI rejects local edits and detached checkouts.</p>
        </>,
      },
      {
        id: "watch", title: "Start and follow a build",
        body: <>
          <p>Run <code>marcel deploy</code> to follow the build in this terminal. If you want the terminal back immediately, run the following instead.</p>
          <Snippet>marcel deploy --no-wait</Snippet>
          <p>Copy the ID from the result. Replace <code>DEPLOYMENT_ID</code> below with that value to reconnect to the same build.</p>
          <Snippet>marcel inspect DEPLOYMENT_ID --wait</Snippet>
          <p>Look for <code>ready</code> and the preview URL. A timeout only ends the wait. Check the deployment before starting another build.</p>
        </>,
      },
      {
        id: "history", title: "Find an earlier deployment",
        body: <>
          <Snippet>marcel deployments --env preview --limit 5</Snippet>
          <p>Each row includes the deployment ID, status, branch, and commit. To stop an unfinished build, review <code>marcel cancel DEPLOYMENT_ID --dry-run</code>, then remove <code>--dry-run</code> to confirm.</p>
        </>,
      },
      {
        id: "rebuild", title: "Rebuild the same commit",
        body: <>
          <p>Marcel can reuse an existing deployment for the same revision. After changing a variable, use <code>redeploy</code> to request a fresh build of a finished deployment.</p>
          <Snippet>marcel redeploy DEPLOYMENT_ID</Snippet>
          <p>The default target is preview. Add <code>--no-cache</code> to skip restoring the build cache, or <code>--prod</code> to request production.</p>
        </>,
      },
    ],
  },
  {
    slug: "production", label: "Promote & roll back", title: "Promote and roll back",
    description: "The production domain serves one release at a time. Check the current release before you change where traffic goes.",
    sections: [
      {
        id: "current", title: "Find the live release",
        body: <>
          <Snippet>{`marcel production
marcel deployments --limit 5`}</Snippet>
          <p>Check the current deployment, pending build, rollback target, and revision number. Production changes require the production permission in <code>marcel whoami</code>.</p>
        </>,
      },
      {
        id: "promote", title: "Promote a preview",
        body: <>
          <p>Replace <code>DEPLOYMENT_ID</code> with the ready preview you tested. Inspect the plan and confirm the commit.</p>
          <Snippet>marcel promote DEPLOYMENT_ID --dry-run</Snippet>
          <p>Marcel rebuilds a preview with production variables. The existing release keeps serving visitors while the new build runs.</p>
          <Snippet>marcel promote DEPLOYMENT_ID</Snippet>
          <p>Check <code>marcel production</code> again and visit the live URL. To build the current pushed commit directly for production, use <code>marcel deploy --prod</code>.</p>
        </>,
      },
      {
        id: "rollback", title: "Restore a previous release",
        body: <>
          <p>For example, if the new checkout page fails, review the previous production deployment and restore it without a rebuild.</p>
          <Snippet>{`marcel rollback --dry-run
marcel rollback`}</Snippet>
          <p>For a specific earlier production build, pass its ID to <code>marcel rollback</code>. Verify the live commit and test the affected page. A rollback pauses automatic production assignment.</p>
        </>,
      },
      {
        id: "resume", title: "Resume production updates",
        body: <>
          <p>After testing your fix in preview, allow future production builds to receive traffic again.</p>
          <Snippet>marcel resume</Snippet>
          <p>Check <code>marcel production</code> for the assignment status. For concurrent releases, pass the revision number you reviewed with <code>--revision</code> so a stale request fails.</p>
        </>,
      },
    ],
  },
  {
    slug: "environment-variables", label: "Environment variables", title: "Environment variables",
    description: "Keep test credentials in preview and live credentials in production. Changes apply to future builds.",
    sections: [
      {
        id: "set", title: "Set a variable",
        body: <>
          <p>Use <code>add</code> to create a new variable or <code>set</code> to create or replace it. Confirm the target and enter the value at the hidden prompt.</p>
          <Snippet>marcel env set API_KEY preview</Snippet>
          <p>Use <code>both</code> only when both environments should share a value. Writing to production or both environments requires production permission.</p>
        </>,
      },
      {
        id: "import", title: "Import a dotenv file",
        body: <>
          <p>Keep secret files out of Git. Review the proposed keys and conflicts before importing.</p>
          <Snippet>{`marcel env import .env.local preview --dry-run
marcel env import .env.local preview`}</Snippet>
          <p>Import preserves unrelated keys. Add <code>--force</code> only if you intend to replace matching keys. For automation, pass values through standard input and keep them out of shell arguments.</p>
        </>,
      },
      {
        id: "apply", title: "Check and apply changes",
        body: <>
          <Snippet>marcel env list preview</Snippet>
          <p>The list shows names and targets. To remove a key for previews, use <code>marcel env remove API_KEY preview</code>. <Link href="/docs/deployments#rebuild">Rebuild the deployment</Link> to pick up your changes.</p>
        </>,
      },
    ],
  },
];
