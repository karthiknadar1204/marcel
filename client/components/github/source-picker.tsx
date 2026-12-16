"use client";

import { IconGitBranch, IconGitCommit, IconRefresh } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";
import { Button } from "@/components/ui/button";
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger,
} from "@/components/ui/combobox";
import { Skeleton } from "@/components/ui/skeleton";
import type { Commit, SourceDetails } from "@/types/projects";

type Page<T> = { items: T[]; more: boolean };
const options = { revalidateOnFocus: false, shouldRetryOnError: false, revalidateFirstPage: false };

async function load<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Couldn’t load GitHub data.");
  return data;
}

function usePages<T>(url: string | null) {
  const { data, error, size, setSize, mutate, isValidating } = useSWRInfinite<Page<T>, Error>(
    (index, previous) => !url || (previous && !previous.more) ? null : `${url}&page=${index + 1}`,
    load<Page<T>>, options,
  );
  return {
    items: data?.flatMap(page => page.items) ?? [],
    more: !!data?.at(-1)?.more,
    loading: !data || size > data.length,
    loadMore: () => setSize(count => count + 1),
    retry: () => mutate(), error, isValidating,
  };
}

type SourceInput = {
  enabled: boolean;
  accountId: string;
  repositoryId: number;
  defaultBranch: string;
  saved: SourceDetails | null;
  directory: string;
};

export function useSource(input: SourceInput) {
  const [branch, setBranch] = useState(input.saved?.branch ?? input.defaultBranch);
  const [selected, setSelected] = useState<Commit | null>(input.saved);
  const root = input.directory.trim();
  const [stableRoot, setStableRoot] = useState(root);
  useEffect(() => {
    const timer = setTimeout(() => setStableRoot(root), 350);
    return () => clearTimeout(timer);
  }, [root]);

  const params = new URLSearchParams({ account: input.accountId, repository: String(input.repositoryId) });
  const branches = usePages<string>(input.enabled ? `/api/github/source/branches?${params}` : null);
  params.set("branch", branch);
  const commits = usePages<Commit>(input.enabled ? `/api/github/source/commits?${params}` : null);
  const commit = selected ?? commits.items[0];
  const ready = input.enabled && commit && root && root === stableRoot;
  params.set("root", root);
  params.set("sha", commit?.sha ?? "");
  const detection = useSWR<SourceDetails, Error>(ready ? `/api/github/source/detect?${params}` : null, load<SourceDetails>, options);
  const problem = branches.error ? branches : commits.error ? commits : null;
  const error = problem?.error ?? detection.error;
  const empty = !commits.loading && !commits.items.length;
  return {
    branch, branches, commit, commits,
    chooseBranch(value: string) {
      setBranch(value);
      setSelected(null);
    },
    chooseCommit: setSelected,
    details: ready && !error && !empty ? detection.data : undefined,
    issue: error?.message ?? (empty ? "This branch has no commits yet." : null),
    retry: problem?.retry ?? (() => detection.mutate()),
  };
}

function More({ page }: { page: Pick<ReturnType<typeof usePages>, "more" | "loading" | "loadMore"> }) {
  if (!page.more) return null;
  return <Button type="button" variant="ghost" size="sm" className="w-full" onClick={page.loadMore} disabled={page.loading}>
    {page.loading ? "Loading…" : "Load more"}
  </Button>;
}

export function SourcePicker({ source }: { source: ReturnType<typeof useSource> }) {
  const { branches, branch, commits, commit, details, issue } = source;
  return <div className="source-picker">
    <div className="source-selectors">
      <div className="picker-field">
        <label htmlFor="source-branch">Branch</label>
        <Combobox items={branches.items} value={branch} autoHighlight onValueChange={value => {
          if (value && value !== branch) source.chooseBranch(value);
        }}>
          <ComboboxTrigger id="source-branch" render={<Button type="button" variant="outline" />}>
            <IconGitBranch /><span title={branch}>{branch}</span>
          </ComboboxTrigger>
          <ComboboxContent className="repo-options">
            <ComboboxInput aria-label="Search branches" placeholder="Search branches…" showTrigger={false} />
            <ComboboxEmpty>{branches.loading ? "Loading branches…" : "No matching branches."}</ComboboxEmpty>
            <ComboboxList>{(value: string) => <ComboboxItem key={value} value={value}><span className="truncate" title={value}>{value}</span></ComboboxItem>}</ComboboxList>
            <More page={branches} />
          </ComboboxContent>
        </Combobox>
      </div>
      <div className="picker-field">
        <label htmlFor="source-commit">Commit</label>
        <Combobox<Commit> items={commits.items} value={commit ?? null} autoHighlight
          itemToStringLabel={item => `${item.sha} ${item.message} ${item.author ?? ""}`}
          isItemEqualToValue={(a, b) => a.sha === b.sha}
          onValueChange={value => { if (value) source.chooseCommit(value); }}>
          <ComboboxTrigger id="source-commit" render={<Button type="button" variant="outline" />}>
            <IconGitCommit />{commit ? <><code>{commit.sha.slice(0, 7)}</code><span title={commit.message}>{commit.message}</span></> :
              commits.loading && !issue ? <Skeleton className="sk-name" /> : <span>Choose a commit</span>}
          </ComboboxTrigger>
          <ComboboxContent className="repo-options">
            <ComboboxInput aria-label="Search commits" placeholder="Search by SHA, message or author…" showTrigger={false} />
            <ComboboxEmpty>{commits.loading ? "Loading commits…" : "No matching commits."}</ComboboxEmpty>
            <ComboboxList>{(item: Commit) => <ComboboxItem key={item.sha} value={item}>
              <div className="repo-option"><span>{item.message}</span><small><code>{item.sha.slice(0, 7)}</code>{item.author}</small></div>
            </ComboboxItem>}</ComboboxList>
            <More page={commits} />
          </ComboboxContent>
        </Combobox>
      </div>
    </div>
    {issue ? <div role="alert" className="setup-error">{issue} <Button type="button" variant="ghost" size="sm" onClick={source.retry}><IconRefresh />Retry</Button></div>
      : !details ? <div role="status" className="detected-build"><span className="sr-only">Checking build settings</span>
        <Skeleton className="sk-name" /><Skeleton className="sk-name" /></div>
      : <div className="detected-build" aria-live="polite">
        <strong>{details.framework === "Other" ? "No framework detected" : details.framework}</strong>
        {details.packageManager && <span>{details.packageManager}</span>}
        {details.buildCommand && <code>{details.buildCommand}</code>}
        {details.outputDirectory && <code>{details.outputDirectory}</code>}
        {details.framework === "Other" && <small>For a monorepo, enter the folder that contains your app.</small>}
      </div>}
  </div>;
}
