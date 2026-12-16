"use client";

import { IconArrowRight, IconBrandGithub, IconFolder, IconGitBranch } from "@tabler/icons-react";
import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { variableName } from "@/lib/env-import";
import type { Project } from "@/types/projects";
import type { Repository } from "@/types/github";
import { SourcePicker, useSource } from "@/components/github/source-picker";
import { saveProject } from "@/actions/projects";
import { EnvironmentFields, type VariableRow } from "./environment-fields";

type SetupProps = { workspace: string } & (
  | { project: Project; variablesOnly?: boolean }
  | { repo: Repository; accountId: string; onChangeRepo: () => void }
);

export function ProjectSetup(props: SetupProps) {
  const { workspace } = props;
  const project = "project" in props ? props.project : null;
  const repo = "repo" in props ? props.repo : {
    fullName: props.project.repository, defaultBranch: props.project.branch, private: props.project.private,
  };
  const [name, setName] = useState(project?.name ?? repo.fullName.split("/")[1]);
  const [directory, setDirectory] = useState(project?.root ?? "./");
  const variablesOnly = "project" in props && !!props.variablesOnly;
  const selection = useSource({
    enabled: !variablesOnly,
    directory, saved: project?.source ?? null, defaultBranch: repo.defaultBranch,
    accountId: "accountId" in props ? props.accountId : props.project.githubAccountId,
    repositoryId: "repo" in props ? props.repo.id : props.project.repositoryId,
  });
  const revision = variablesOnly ? project?.source : selection.details;
  const [rows, setRows] = useState<VariableRow[]>(() => project?.variables.map(item => ({
    ...item, id: `${item.key}:${item.target}`, saved: true, value: "",
  })) ?? []);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const paste = new FormData(event.currentTarget).get("pendingVariables");
    if (typeof paste === "string" && paste.trim()) return setError("Import or clear your pasted variables before saving.");
    const root = directory.trim();
    if (!name.trim()) return setError("Enter a project name.");
    if (!root || root.startsWith("/") || root.includes("\\") || /^[A-Za-z]:/.test(root) || root.split("/").includes("..")) {
      return setError("Enter a directory inside the repository, such as ./ or client/.");
    }
    const variables = rows.filter(row => row.key || row.value).map(row => ({
      key: row.key.trim(), target: row.target, value: row.saved && !row.value ? undefined : row.value,
    }));
    if (variables.length > 200) return setError("A project can have up to 200 environment variables.");
    if (variables.some(row => (row.value?.length ?? 0) > 65536)) return setError("Each variable value must be 65,536 characters or fewer.");
    if (variables.some(row => !variableName.test(row.key))) return setError("Each variable needs a valid name, such as API_URL.");
    const keys = variables.flatMap(({ key, target }) => target === "both" ? [key + ":production", key + ":preview"] : [key + ":" + target]);
    if (new Set(keys).size !== keys.length) return setError("Use each variable name only once per environment.");
    const source = "repo" in props ? { githubAccountId: props.accountId, repositoryId: props.repo.id } : {};
    if (!revision) return setError("Select a valid source before saving.");
    const { branch, sha } = revision;
    const input = { ...source, name: name.trim(), root, variables, revision: { branch, sha } };
    if (new Blob([JSON.stringify(input)]).size > 512 * 1024) return setError("Project settings must fit within 512 KB.");
    setError("");
    startSaving(async () => {
      setError(await saveProject(workspace, project?.id ?? null, input));
    });
  }

  return <form className="workspace-panel setup-panel" onSubmit={submit} aria-busy={saving}>
    <fieldset disabled={saving}>
      {!variablesOnly && <>
        <div className="setup-source">
          <span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span>
          <div className="source-details"><strong>{repo.fullName}</strong><span><IconGitBranch aria-hidden="true" />{selection.branch}<span aria-hidden="true">·</span>{repo.private ? "Private" : "Public"}</span></div>
          {"onChangeRepo" in props && <Button type="button" variant="outline" aria-label="Change repository" onClick={props.onChangeRepo}>Change</Button>}
        </div>
        <div className="setup-fields">
          <label htmlFor="project-name">Project name</label>
          <Input id="project-name" value={name} maxLength={100} autoComplete="off" required onChange={event => setName(event.target.value)} />
          <label htmlFor="project-root">Root directory</label>
          <div className="root-input"><IconFolder aria-hidden="true" /><Input id="project-root" value={directory} maxLength={1024} required spellCheck={false} autoComplete="off" aria-describedby="root-help" onChange={event => setDirectory(event.target.value)} /></div>
          <p id="root-help">Use <code>./</code> for the repository root, or enter an app folder.</p>
        </div>
        <SourcePicker source={selection} />
      </>}
      {(!project || variablesOnly) && <EnvironmentFields rows={rows} setRows={setRows} standalone={variablesOnly} />}
      {error && <p className="setup-error form-error" role="alert">{error}</p>}
      <footer className="setup-footer">
        {project ? <Link className={buttonVariants({ variant: "ghost" })} href={`/${workspace}/projects/${project.id}`}>Cancel</Link> : <span>The selected commit will deploy to production.</span>}
        <Button type="submit" disabled={saving || !revision}>{saving ? <><Spinner />{project ? "Saving…" : "Importing…"}</> : <>{project ? "Save changes" : "Import and deploy"}<IconArrowRight aria-hidden="true" /></>}</Button>
      </footer>
    </fieldset>
  </form>;
}
