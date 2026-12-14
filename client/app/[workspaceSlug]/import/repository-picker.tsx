"use client";

import { IconBrandGithub, IconExternalLink, IconGitBranch, IconLock, IconBook2, IconUser } from "@tabler/icons-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { RepositoryPanel } from "./github-account-menu";
import { ProjectSetupSkeleton } from "../workspace-skeletons";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem,
  ComboboxList, ComboboxTrigger, ComboboxValue,
} from "@/components/ui/combobox";
import { ProjectSetup } from "./project-setup";
import { useProjectDrafts } from "@/lib/project-drafts";
import { openSocialAuth } from "@/lib/social-auth";
import type { GitHubSelection, Repository } from "@/lib/github-types";

export function ConnectGitHub({ path, mode }: { path: string; mode: "connect" | "reconnect" }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function connect() {
    setPending(true);
    setFailed(false);
    try {
      await openSocialAuth("github", path, path);
    } catch {
      setFailed(true);
      setPending(false);
    }
  }
  return <>
    <Button type="button" onClick={connect} disabled={pending}>{pending ? <Spinner aria-hidden="true" /> : <IconBrandGithub aria-hidden="true" />}
      {mode === "reconnect" ? "Reconnect GitHub" : "Connect GitHub"}
    </Button>
    {failed && <p role="alert">GitHub could not open. Refresh the page and try again.</p>}
  </>;
}

const allOwners = "All owners";
const batchSize = 40;

export function RepositoryPicker({ repositories, workspace, installURL, selection }: { repositories: Repository[]; workspace: string; installURL: string; selection: GitHubSelection }) {
  const path = `/${workspace}/import`;
  const accountPath = `${path}?account=${encodeURIComponent(selection.activeId)}`;
  const [owner, setOwner] = useState(allOwners);
  const owners = [...new Set(repositories.map(repo => repo.fullName.split("/")[0]))].sort();
  const params = useSearchParams();
  const selectedId = params.get("repository");
  const draftId = params.get("draft");
  const drafts = useProjectDrafts(workspace);
  const [limit, setLimit] = useState(batchSize);
  const selected = repositories.find(repo => String(repo.id) === selectedId);
  const ownerRepos = owner === allOwners ? repositories : repositories.filter(repo => repo.fullName.startsWith(owner + "/"));

  if (selected && draftId && !drafts) return <ProjectSetupSkeleton />;
  const draft = drafts?.find(item => item.id === draftId && item.repositoryId === selected?.id);
  if (selected) return <ProjectSetup key={draft?.id ?? selected.id} draft={draft} repo={selected} workspace={workspace} accountId={selection.activeId} onChangeRepo={() => window.history.pushState(null, "", accountPath)} />;

  return <RepositoryPanel path={path} selection={selection}>
    {selectedId && <p role="status" className="repo-notice">This repository is unavailable. Choose another repository.</p>}
    {repositories.length === 0 ? (
      <p role="status" className="repo-no-results">No repositories are available for this GitHub account.</p>
    ) : (
      <div className="picker-tools">
        {owners.length > 1 && (
          <div className="picker-field picker-owner">
            <label htmlFor="repository-owner">Owner</label>
            <Combobox items={[allOwners, ...owners]} value={owner} onValueChange={value => setOwner(value ?? allOwners)} autoHighlight>
              <ComboboxTrigger id="repository-owner" render={<Button variant="outline" type="button" />}>
                <IconUser aria-hidden="true" /><span><ComboboxValue /></span>
              </ComboboxTrigger>
              <ComboboxContent className="repo-options" aria-label="Choose an owner">
                <ComboboxInput aria-label="Search owners" placeholder="Search owners…" showTrigger={false} />
                <ComboboxEmpty>No matching owners.</ComboboxEmpty>
                <ComboboxList>
                  {(login: string) => <ComboboxItem key={login} value={login}>{login}</ComboboxItem>}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        )}
        <div className="picker-field">
          <label htmlFor="repository">Repository</label>
          <Combobox<Repository>
            items={ownerRepos}
            itemToStringLabel={repo => repo.fullName}
            limit={limit}
            autoHighlight
            onInputValueChange={() => setLimit(batchSize)}
            onOpenChange={open => { if (!open) setLimit(batchSize); }}
            onValueChange={repo => {
              if (repo) window.history.pushState(null, "", `${accountPath}&repository=${repo.id}`);
            }}
          >
            <ComboboxTrigger id="repository" render={<Button variant="outline" type="button" />}>
              <IconBook2 aria-hidden="true" /><span>Select a repository</span>
            </ComboboxTrigger>
            <ComboboxContent className="repo-options" aria-label="Choose a repository">
              <ComboboxInput aria-label="Search repositories" placeholder="Search repositories…" showTrigger={false} />
              <ComboboxEmpty>No matching repositories.</ComboboxEmpty>
              <ComboboxList onScroll={event => {
                const list = event.currentTarget;
                if (list.childElementCount >= limit && list.scrollTop + list.clientHeight >= list.scrollHeight - 16) {
                  setLimit(limit + batchSize);
                }
              }}>
                {(repo: Repository) => (
                  <ComboboxItem key={repo.id} value={repo}>
                    <div className="repo-option">
                      <span>{repo.fullName}{repo.private && <IconLock aria-label="Private repository" />}</span>
                      <small><IconGitBranch aria-hidden="true" />{repo.defaultBranch}</small>
                    </div>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
      </div>
    )}
    <footer className="picker-footer"><span>Missing a repository?</span><a className="guide-link" href={installURL}>Manage GitHub access <IconExternalLink aria-hidden="true" /></a></footer>
  </RepositoryPanel>;
}
