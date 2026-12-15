import { IconArrowLeft, IconBrandGithub, IconCircleCheck } from "@tabler/icons-react";
import Image from "next/image";
import Link from "next/link";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { getLinkedProviders, requireWorkspaceUser } from "@/lib/api/session";

export const metadata = { title: "Connections | Marcel" };

export default async function Account({ params }: PageProps<"/[workspaceSlug]/account">) {
  const { workspaceSlug } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const providers = await getLinkedProviders();

  return <Workspace user={user}>
    <div className="repo-import">
      <Link className="guide-link" href={`/${workspaceSlug}`}><IconArrowLeft />Projects</Link>
      <h1>Connections</h1>
      <ul className="connection-list workspace-panel">
        {["Google", "GitHub"].map(name => <li key={name}>
          <span className="provider-symbol">{name === "Google"
            ? <Image src="/google.svg" width={18} height={18} alt="" /> : <IconBrandGithub />}</span>
          <div><h3>{name}</h3><p>{name === "Google" ? "Account sign-in"
            : <Link className="underline" href={`/${workspaceSlug}/import`}>Repository access</Link>}</p></div>
          <span className="connection-state">{!providers ? "Unavailable" : providers.includes(name.toLowerCase())
            ? <><IconCircleCheck />Connected</> : "Not connected"}</span>
        </li>)}
      </ul>
    </div>
  </Workspace>;
}
