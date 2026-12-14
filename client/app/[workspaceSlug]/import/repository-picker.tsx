"use client";

import { IconBrandGithub, IconCheck, IconExternalLink, IconGitBranch, IconLock, IconSearch } from "@tabler/icons-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openSocialAuth } from "@/lib/social-auth";
import type { Repository } from "../../../../shared/github";

export function ConnectGitHub({ path, reconnect }: { path: string; reconnect: boolean }) {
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
    <Button onClick={connect} disabled={pending}><IconBrandGithub aria-hidden="true" />
      {pending ? "Opening GitHub…" : reconnect ? "Reconnect GitHub" : "Connect GitHub"}
    </Button>
    {failed && <p role="alert">GitHub could not open. Refresh the page and try again.</p>}
  </>;
}

const pageSize = 10;

export function RepositoryPicker({ repositories, path, installURL }: { repositories: Repository[]; path: string; installURL: string }) {
  const selectedId = useSearchParams().get("repository");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const selected = repositories.find(repo => String(repo.id) === selectedId);
  const filtered = repositories.filter(repo => repo.fullName.toLowerCase().includes(query.trim().toLowerCase()));

  if (selected) return <div className="selected-repo">
    <span className="selection-label" role="status"><IconCheck aria-hidden="true" /> Repository selected</span>
    <h2>{selected.fullName}</h2>
    <p><IconGitBranch aria-hidden="true" />{selected.defaultBranch} <span>·</span> {selected.private ? "Private" : "Public"}</p>
    <Button variant="link" onClick={() => window.history.pushState(null, "", path)}>Change repository</Button>
  </div>;

  return <>
    {selectedId && <p role="status" className="repo-notice">This repository is unavailable. Choose another repository.</p>}
    {repositories.length > 0 && <div className="picker-tools">
      <label className="repo-search">
        <IconSearch aria-hidden="true" />
        <Input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} aria-label="Search repositories" placeholder="Search repositories…" />
      </label>
    </div>}
    <ul className="repository-list" aria-label="GitHub repositories">
      {filtered.slice(0, limit).map(repo => <li key={repo.id}>
        <div className="repo-identity">
          <strong>{repo.fullName} {repo.private && <IconLock aria-label="Private repository" />}</strong>
          <span><IconGitBranch aria-hidden="true" />{repo.defaultBranch}</span>
        </div>
        <Button variant="outline" aria-label={`Select ${repo.fullName}`} onClick={() => window.history.pushState(null, "", `${path}?repository=${repo.id}`)}>Select</Button>
      </li>)}
    </ul>
    {filtered.length > limit && <div className="repo-more"><Button variant="ghost" onClick={() => setLimit(limit + pageSize)}>Show more repositories</Button></div>}
    {!filtered.length && <p role="status" className="repo-no-results">{repositories.length ? "No repositories match your search." : "No repositories are available for this GitHub account."}</p>}
    <footer className="picker-footer"><span>Missing a repository?</span><a className="guide-link" href={installURL}>Manage GitHub access <IconExternalLink aria-hidden="true" /></a></footer>
  </>;
}
