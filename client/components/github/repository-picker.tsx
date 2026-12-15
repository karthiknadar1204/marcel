"use client";

import { IconBrandGithub, IconExternalLink, IconGitBranch, IconLock, IconBook2, IconUser } from "@tabler/icons-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { RepositoryPanel } from "./github-account-menu";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem,
  ComboboxList, ComboboxTrigger, ComboboxValue,
} from "@/components/ui/combobox";
import { ProjectSetup } from "@/components/projects/project-setup";
import { ProjectSetupSkeleton } from "@/components/workspace/workspace-skeletons";
import { connectGitHub } from "@/lib/social-auth";
import type { GitHubSelection, Repository, RepositoryPage } from "@/types/github";

export function ConnectGitHub({ path, mode }: { path: string; mode: "connect" | "reconnect" }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function connect() {
    setPending(true);
    setFailed(false);
    try {
      await connectGitHub(path);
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

function useRepositories(initial: RepositoryPage, account: string, selectedId: string | null) {
  const [pages, setPages] = useState([initial]);
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const repositories = useMemo(() => {
    const unique = new Map<string, Repository>();
    for (const page of pages) {
      for (const repo of page.repositories) unique.set(String(repo.id), repo);
    }
    return unique;
  }, [pages]);
  const selected = selectedId ? repositories.get(selectedId) : undefined;
  const next = pages.length + 1;
  const loading = !!pages.at(-1)?.more && !failed && !selected && (opened || !!selectedId);

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(`/api/github/repositories/${next}?account=${encodeURIComponent(account)}`, {
        signal: controller.signal, cache: "no-store",
      });
      if (!response.ok) throw new Error("Repository request failed");
      const batch = await response.json();
      if (batch.status !== "ready") throw new Error("Could not load repositories");
      if (!controller.signal.aborted) setPages(current => [...current, batch]);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [account, loading, next]);

  return {
    repositories: [...repositories.values()], selected, loading, failed,
    start: () => setOpened(true), retry: () => setFailed(false),
  };
}

export function RepositoryPicker({ initial, workspace, selection }: { initial: RepositoryPage; workspace: string; selection: GitHubSelection }) {
  const path = `/${workspace}/import`;
  const accountPath = `${path}?account=${encodeURIComponent(selection.activeId)}`;
  const managePath = `/dashboard/import?github=manage&account=${encodeURIComponent(selection.activeId)}`;
  const [owner, setOwner] = useState(allOwners);
  const selectedId = useSearchParams().get("repository");
  const { repositories, selected, loading, failed, start, retry } = useRepositories(initial, selection.activeId, selectedId);
  const owners = [...new Set(repositories.map(repo => repo.fullName.split("/")[0]))].sort();
  const [limit, setLimit] = useState(batchSize);
  const ownerRepos = owner === allOwners ? repositories : repositories.filter(repo => repo.fullName.startsWith(owner + "/"));

  if (selected) return <ProjectSetup key={selected.id} repo={selected} workspace={workspace} accountId={selection.activeId} onChangeRepo={() => window.history.pushState(null, "", accountPath)} />;
  if (selectedId && loading) return <ProjectSetupSkeleton />;

  return <RepositoryPanel path={path} selection={selection}>
    {failed && <div role="alert" className="repo-notice">Some repositories couldn’t load. <Button variant="link" size="sm" onClick={retry}>Retry</Button></div>}
    {selectedId && !failed && <p role="status" className="repo-notice">This repository is unavailable. Choose another repository.</p>}
    {repositories.length === 0 ? (
      <p role="status" className="repo-no-results">No repositories are available for this GitHub account.</p>
    ) : (
      <div className="picker-tools">
        {(owners.length > 1 || initial.more) && (
          <div className="picker-field picker-owner">
            <label htmlFor="repository-owner">Owner</label>
            <Combobox
              items={[allOwners, ...owners]} value={owner} autoHighlight
              onValueChange={value => setOwner(value ?? allOwners)}
              onOpenChange={open => { if (open) start(); }}
            >
              <ComboboxTrigger id="repository-owner" render={<Button variant="outline" type="button" />}>
                <IconUser aria-hidden="true" /><span><ComboboxValue /></span>
              </ComboboxTrigger>
              <ComboboxContent className="repo-options" aria-label="Choose an owner">
                <ComboboxInput aria-label="Search owners" placeholder="Search owners…" showTrigger={false} />
                <ComboboxEmpty>{loading ? "Loading owners…" : failed ? "Some owners are unavailable." : "No matching owners."}</ComboboxEmpty>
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
            onOpenChange={open => {
              if (open) start();
              else setLimit(batchSize);
            }}
            onValueChange={repo => {
              if (repo) window.history.pushState(null, "", `${accountPath}&repository=${repo.id}`);
            }}
          >
            <ComboboxTrigger id="repository" render={<Button variant="outline" type="button" />}>
              <IconBook2 aria-hidden="true" /><span>Select a repository</span>
            </ComboboxTrigger>
            <ComboboxContent className="repo-options" aria-label="Choose a repository">
              <ComboboxInput aria-label="Search repositories" placeholder="Search repositories…" showTrigger={false} />
              <ComboboxEmpty>{loading ? "Searching repositories…" : failed ? "Some repositories are unavailable." : "No matching repositories."}</ComboboxEmpty>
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
    <footer className="picker-footer">
      <span>Missing a repository?</span>
      <a className="guide-link" href={managePath}>Manage GitHub access <IconExternalLink aria-hidden="true" /></a>
    </footer>
  </RepositoryPanel>;
}
