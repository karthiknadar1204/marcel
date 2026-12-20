"use client";

import { IconLayoutGrid, IconList, IconSearch, IconFilter, IconX } from "@tabler/icons-react";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { buildStatuses, type ListKind } from "@/lib/list-query";
import { AgentPrompt } from "./agent-prompt";

const status = { key: "status", label: "Status", values: [
  ["", "All statuses"], ...buildStatuses.map(value => [value, value[0].toUpperCase() + value.slice(1)]),
] };
const fields = {
  projects: [status, { key: "sort", label: "Sort by", values: [["", "Recent activity"], ["name", "Project name"]] }],
  deployments: [status,
    { key: "environment", label: "Environment", values: [["", "All environments"], ["production", "Production"], ["preview", "Preview"]] },
    { key: "days", label: "Created", values: [["", "Any time"], ["1", "Last 24 hours"], ["7", "Last 7 days"], ["30", "Last 30 days"]] },
  ],
};

type Props = { query: string } & ({ kind: "projects"; workspace: string } | { kind: Exclude<ListKind, "projects"> });

export function ListTools(props: Props) {
  const { kind, query } = props;
  const router = useRouter();
  const path = usePathname();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pending, transition] = useTransition();
  const params = new URLSearchParams(query);
  const search = params.get("q") ?? "";
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = search;
  }, [search]);

  const filters = fields[kind];
  const count = filters.filter(field => params.has(field.key)).length;
  const list = params.get("layout") === "list";
  const hint = kind === "projects" ? "Search projects" : "Search by commit or branch";

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input,textarea,[contenteditable],[role=dialog]")) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener("keydown", shortcut);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("keydown", shortcut);
    };
  }, []);

  function update(changes: Record<string, string>) {
    clearTimeout(timer.current);
    const next = new URLSearchParams(query);
    if (!("layout" in changes)) next.delete("page");
    for (const [key, value] of Object.entries({ q: input.current?.value.trim() ?? "", ...changes })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    transition(() => router.replace(next.size ? path + "?" + next : path, { scroll: false }));
  }

  return <div className="list-tools" aria-busy={pending}>
    <div className="list-search">
      <IconSearch aria-hidden="true" />
      <Input aria-label={hint} type="search" placeholder={hint} ref={input} maxLength={120}
        defaultValue={search} autoComplete="off"
        onChange={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(() => update({}), 300);
        }} onKeyDown={event => {
          if (event.key === "Enter") update({});
        }} />
      {pending ? <Spinner /> : <kbd>/</kbd>}
    </div>
    <Popover>
      <PopoverTrigger render={<Button size="lg" variant="outline" />} aria-label="Filters" title="Filters">
        <IconFilter />{count > 0 && count}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-3">
        {filters.map(({ key, label, values }) => {
          const items = values.map(([value, label]) => ({ value, label }));
          return <div className="grid gap-1.5" key={key}>
            <span className="text-xs text-muted-foreground">{label}</span>
            <Select items={items} value={params.get(key) ?? ""} onValueChange={value => update({ [key]: value ?? "" })}>
              <SelectTrigger className="w-full" aria-label={label}><SelectValue /></SelectTrigger>
              <SelectContent>{items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>;
        })}
        <Button variant="ghost" disabled={!count} onClick={() => update(Object.fromEntries(filters.map(f => [f.key, ""])))}>
          Reset filters
        </Button>
      </PopoverContent>
    </Popover>
    {kind === "projects" && <div role="group" aria-label="View projects" className="view-switch">
      <Button variant="ghost" size="icon-sm" aria-label="Grid view" aria-pressed={!list} onClick={() => update({ layout: "" })}><IconLayoutGrid /></Button>
      <Button variant="ghost" size="icon-sm" aria-label="List view" aria-pressed={list} onClick={() => update({ layout: "list" })}><IconList /></Button>
    </div>}
    {props.kind === "projects" && <AgentPrompt workspace={props.workspace} />}
    {count > 0 && <div className="filter-tags">{filters.map(({ key, values }) => {
      const value = params.get(key);
      return value && <Button key={key} variant="secondary" size="sm" onClick={() => update({ [key]: "" })}>
        {values.find(item => item[0] === value)?.[1]}<IconX />
      </Button>;
    })}</div>}
  </div>;
}
