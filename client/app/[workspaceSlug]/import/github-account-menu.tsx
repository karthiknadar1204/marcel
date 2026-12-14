"use client";

import { IconBrandGithub, IconChevronDown, IconExternalLink, IconPlus } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { openSocialAuth } from "@/lib/social-auth";
import type { GitHubSelection } from "../../../../shared/github";
import { RepositoryRowsSkeleton } from "../workspace-skeletons";

export function RepositoryPanel({ selection, path, children }: { selection: GitHubSelection; path: string; children: ReactNode }) {
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(false);
  const current = selection.accounts.find(account => account.id === selection.activeId);
  const accountPath = (id: string) => `${path}?account=${encodeURIComponent(id)}`;

  async function connectAnother() {
    setError(false);
    setConnecting(true);
    try {
      await openSocialAuth("github", path, accountPath(selection.activeId));
    } catch {
      setConnecting(false);
      setError(true);
    }
  }

  return <section className="workspace-panel repo-panel" aria-label="GitHub repository selection">
    <header className="picker-heading">
      <span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span><h2>Import Git repository</h2>
      <div className="picker-account">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" variant="outline" />} disabled={connecting || switching}
            aria-label={`Switch GitHub account, current account ${current?.label}`} title="Switch GitHub account">
            {connecting || switching ? <Spinner aria-hidden="true" /> : <IconBrandGithub aria-hidden="true" />}
            <span>{current?.label}</span><IconChevronDown aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="github-account-menu">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Connected GitHub accounts</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={selection.activeId} onValueChange={id => {
                if (id !== selection.activeId) startSwitch(() => router.push(accountPath(id), { scroll: false }));
              }}>
                {selection.accounts.map(account => <DropdownMenuRadioItem key={account.id} value={account.id} closeOnClick>
                  <IconBrandGithub aria-hidden="true" />{account.label}
                </DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={connectAnother}><IconPlus aria-hidden="true" />Connect another account<IconExternalLink className="ml-auto" aria-hidden="true" /></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
    {error && <p role="alert" className="repo-notice">GitHub couldn’t open. Try connecting the account again.</p>}
    {switching ? <RepositoryRowsSkeleton /> : children}
  </section>;
}
