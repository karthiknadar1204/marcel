"use client";

import { IconBrandGithub, IconExternalLink, IconGitBranch, IconLock, IconSearch } from "@tabler/icons-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { RepositoryPanel } from "./github-account-menu";
import { ProjectSetupSkeleton } from "../workspace-skeletons";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ProjectSetup } from "./project-setup";
import { Input } from "@/components/ui/input";
import { useProjectDrafts } from "@/lib/project-drafts";
import { openSocialAuth } from "@/lib/social-auth";
import type { GitHubSelection, Repository } from "../../../../shared/github";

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

const pageSize = 10;

export function RepositoryPicker({ repositories, workspace, installURL, selection }: { repositories: Repository[]; workspace: string; installURL: string; selection: GitHubSelection }) {
  const path = `/${workspace}/import`;
  const accountPath = `${path}?account=${encodeURIComponent(selection.activeId)}`;
  const [owner, setOwner] = useState("");
  const owners = [...new Set(repositories.map(repo => repo.fullName.split("/")[0]))].sort();
  const params = useSearchParams();
  const selectedId = params.get("repository");
  const draftId = params.get("draft");
  const drafts = useProjectDrafts(workspace);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const selected = repositories.find(repo => String(repo.id) === selectedId);
  const filtered = repositories.filter(repo => (!owner || repo.fullName.split("/")[0] === owner) &&
    repo.fullName.toLowerCase().includes(query.trim().toLowerCase()));

  if (selected && draftId && !drafts) return <ProjectSetupSkeleton />;
  const draft = drafts?.find(item => item.id === draftId && item.repositoryId === selected?.id);
  if (selected) return <ProjectSetup key={draft?.id ?? selected.id} draft={draft} repo={selected} workspace={workspace} accountId={selection.activeId} onChangeRepo={() => window.history.pushState(null, "", accountPath)} />;

  return <RepositoryPanel path={path} selection={selection}>
    {selectedId && <p role="status" className="repo-notice">This repository is unavailable. Choose another repository.</p>}
    {repositories.length > 0 && <div className="picker-tools">
      {owners.length > 1 && <NativeSelect aria-label="Repository owner" value={owner} onChange={event => { setOwner(event.target.value); setLimit(pageSize); }}>
        <NativeSelectOption value="">All owners</NativeSelectOption>
        {owners.map(login => <NativeSelectOption key={login} value={login}>{login}</NativeSelectOption>)}
      </NativeSelect>}
      <label className="repo-search">
        <IconSearch aria-hidden="true" />
        <Input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} aria-label="Search repositories" placeholder="Search repositories…" />
      </label>
    </div>}
    <ul className="repository-list" aria-label="GitHub repositories">
      {filtered.slice(0, limit).map(repo => <li key={repo.id}>
        <div className="repo-identity">
          <strong><span className="repo-owner">{repo.fullName.split("/")[0]}/</span>{repo.fullName.split("/")[1]} {repo.private && <IconLock aria-label="Private repository" />}</strong>
          <span><IconGitBranch aria-hidden="true" />{repo.defaultBranch}</span>
        </div>
        <Button variant="outline" aria-label={`Select ${repo.fullName}`} onClick={() => window.history.pushState(null, "", `${accountPath}&repository=${repo.id}`)}>Select</Button>
      </li>)}
    </ul>
    {filtered.length > limit && <div className="repo-more"><Button variant="ghost" onClick={() => setLimit(limit + pageSize)}>Show more repositories</Button></div>}
    {!filtered.length && <p role="status" className="repo-no-results">{repositories.length ? "No repositories match your search." : "No repositories are available for this GitHub account."}</p>}
    <footer className="picker-footer"><span>Missing a repository?</span><a className="guide-link" href={installURL}>Manage GitHub access <IconExternalLink aria-hidden="true" /></a></footer>
  </RepositoryPanel>;
}
