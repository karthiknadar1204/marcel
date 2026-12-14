"use client";

import { useMemo, useSyncExternalStore } from "react";

export type ProjectDraft = {
  id: string;
  name: string;
  root: string;
  githubAccountId?: string;
  repositoryId: number;
  repository: string;
  branch: string;
  variableNames: string[];
};

const eventName = "marcel-project-drafts";

function storageKey(workspace: string) {
  return `marcel.drafts.${workspace}`;
}

function readStored(workspace: string) {
  try {
    return window.sessionStorage.getItem(storageKey(workspace));
  } catch {
    return null;
  }
}

function parseDrafts(raw: string | null): ProjectDraft[] {
  if (!raw) return [];
  try {
    const drafts: unknown = JSON.parse(raw);
    if (!Array.isArray(drafts)) return [];
    return drafts.filter((item): item is ProjectDraft => item && typeof item.id === "string"
      && typeof item.name === "string" && typeof item.root === "string" && Number.isSafeInteger(item.repositoryId)
      && (item.githubAccountId === undefined || typeof item.githubAccountId === "string")
      && typeof item.repository === "string" && typeof item.branch === "string"
      && Array.isArray(item.variableNames) && item.variableNames.every((key: unknown) => typeof key === "string"));
  } catch {
    return [];
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(eventName, notify);
  return () => window.removeEventListener(eventName, notify);
}

export function useProjectDrafts(workspace: string) {
  const raw = useSyncExternalStore(subscribe, () => readStored(workspace) ?? "[]", () => null);
  return useMemo(() => raw === null ? null : parseDrafts(raw), [raw]);
}

export function saveProjectDraft(workspace: string, input: Omit<ProjectDraft, "id">, editingId: string | undefined) {
  const drafts = parseDrafts(readStored(workspace));
  const sameSource = drafts.find(draft => draft.repositoryId === input.repositoryId && draft.root === input.root);
  if (editingId && sameSource && sameSource.id !== editingId) {
    throw new Error("Another draft already uses this repository and root directory.");
  }
  if (drafts.some(draft => draft.id !== (editingId ?? sameSource?.id) && draft.name.toLowerCase() === input.name.toLowerCase())) {
    throw new Error("This workspace already has a draft with that name.");
  }
  const draft = { ...input, id: editingId ?? sameSource?.id ?? crypto.randomUUID() };
  try {
    window.sessionStorage.setItem(storageKey(workspace), JSON.stringify([draft, ...drafts.filter(item => item.id !== draft.id)]));
  } catch {
    throw new Error("This tab could not save the draft. Check that browser storage is available and try again.");
  }
  window.dispatchEvent(new Event(eventName));
  return draft.id;
}
