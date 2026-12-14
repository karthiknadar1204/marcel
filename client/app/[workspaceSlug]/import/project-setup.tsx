"use client";

import { IconArrowRight, IconBrandGithub, IconFolder, IconGitBranch } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { variableName } from "@/lib/env-import";
import { saveProjectDraft, type ProjectDraft } from "@/lib/project-drafts";
import type { Repository } from "../../../../shared/github";
import { EnvironmentFields, type VariableRow } from "./environment-fields";

export function ProjectSetup({ repo, draft, workspace, accountId, onChangeRepo }: { repo: Repository; accountId: string; draft: ProjectDraft | undefined; workspace: string; onChangeRepo: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(draft?.name ?? repo.fullName.split("/")[1]);
  const [directory, setDirectory] = useState(draft?.root ?? "./");
  const [rows, setRows] = useState<VariableRow[]>(() => draft?.variableNames.map(key => ({ id: key, key, value: "" })) ?? []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const root = directory.trim();
    if (!name.trim()) return setError("Enter a project name.");
    if (!root || root.startsWith("/") || root.includes("\\") || /^[A-Za-z]:/.test(root) || root.split("/").includes("..")) {
      return setError("Enter a directory inside the repository, such as ./ or client/.");
    }
    const keys = rows.filter(row => row.key || row.value).map(row => row.key.trim());
    if (keys.some(key => !variableName.test(key))) return setError("Each variable needs a valid name, such as API_URL.");
    if (new Set(keys).size !== keys.length) return setError("Use each variable name only once.");
    try {
      const draftId = saveProjectDraft(workspace, {
        name: name.trim(), root: root.split("/").filter(part => part && part !== ".").join("/") || "./",
        githubAccountId: accountId, repositoryId: repo.id, repository: repo.fullName, branch: repo.defaultBranch, variableNames: keys,
      }, draft?.id);
      setSaving(true);
      router.push(`/${workspace}/projects/${draftId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The project draft could not be saved.");
    }
  }

  return <form className="workspace-panel setup-panel" onSubmit={submit}>
    <div className="setup-source">
      <span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span>
      <div className="source-details"><strong>{repo.fullName}</strong><span><IconGitBranch aria-hidden="true" />{repo.defaultBranch}<span aria-hidden="true">·</span>{repo.private ? "Private" : "Public"}</span></div>
      <Button type="button" variant="outline" aria-label="Change repository" onClick={onChangeRepo}>Change</Button>
    </div>
    <div className="setup-fields">
      <label htmlFor="project-name">Project name</label>
      <Input id="project-name" value={name} autoComplete="off" required onChange={event => setName(event.target.value)} />
      <label htmlFor="project-root">Root directory</label>
      <div className="root-input"><IconFolder aria-hidden="true" /><Input id="project-root" value={directory} required spellCheck={false} autoComplete="off" aria-describedby="root-help" onChange={event => setDirectory(event.target.value)} /></div>
      <p id="root-help">Use <code>./</code> for the repository root, or enter an app folder.</p>
    </div>
    <EnvironmentFields rows={rows} setRows={setRows} />
    {error && <p className="setup-error form-error" role="alert">{error}</p>}
    <footer className="setup-footer"><span>Drafts are saved in this tab.</span><Button type="submit" disabled={saving}>{draft ? "Save changes" : "Save project draft"}{saving ? <Spinner aria-label="Saving draft" /> : <IconArrowRight aria-hidden="true" />}</Button></footer>
  </form>;
}
