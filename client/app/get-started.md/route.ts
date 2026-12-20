import { workspaceSlugPattern } from "@/lib/workspace-slug";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const workspace = params.get("workspace");
  if (workspace !== null && (workspace.length > 128 || !workspaceSlugPattern.test(workspace) || params.getAll("workspace").length !== 1)) {
    return new Response("Invalid workspace.", { status: 400 });
  }

  const target = workspace
    ? `The requested workspace is \`${workspace}\`. Verify that exact slug in the CLI response. If it differs, stop and ask the user to select the right account.`
    : "Confirm the active workspace with the user.";

  return new Response(`# Set up Marcel for your coding agent

Set up the CLI and agent guidance only. Leave repositories, project links, deployments, DNS and environment variables unchanged.

## Install the CLI

Use Node.js 22.14 or later and npm. Check \`node --version\`, \`npm --version\` and \`marcel --version\`.
If Marcel is missing, install it with \`npm install --global @karthiknadar1204/marcel-cli@latest\`.
Verify \`marcel schema skill\`. If an older Marcel CLI lacks this command, update it with the same install command. Leave unrelated executables untouched.

## Connect the workspace

${target}
Use the production endpoint \`https://deploymarcel.space\`. If MARCEL_API_ORIGIN targets a different server, stop and ask before changing it.
Run \`marcel whoami --json\` first. If login is required, run \`marcel login --no-browser\` and show the device URL and one-time code to the user. Keep the command running while the user approves in their browser. Leave optional permissions off unless the user requested them.
Never request or display tokens. If MARCEL_TOKEN is set, respect its scope and stop on an authentication failure.
Verify \`marcel whoami --json\` and \`marcel doctor --json\` before proceeding.

## Install the skill

Use the command for the current agent only.

- Codex — \`marcel skill --install codex\`
- Claude Code — \`marcel skill --install claude\`
- Cursor — \`marcel skill --install cursor\`
- Agents using ~/.agents/skills — \`marcel skill --install agents\`

For other clients, read \`marcel skill\` in the current session. Preserve existing custom skills.
Report the CLI version, verified workspace, permissions and skill status. Wait for an explicit project task before linking or deploying.
`, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
