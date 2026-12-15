"use client";

import { IconChevronDown, IconEye, IconEyeOff, IconFileImport, IconPlus, IconTrash } from "@tabler/icons-react";
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { targetLabels, type Variable, type VariableTarget } from "@/types/projects";
import { Textarea } from "@/components/ui/textarea";
import { parseEnv } from "@/lib/env-import";

export type VariableRow = Variable & { id: string; value: string; saved?: boolean };

const targets = Object.entries(targetLabels).map(([value, label]) => ({ value, label }));

export function EnvironmentFields({ rows, setRows, standalone }: { standalone: boolean; rows: VariableRow[]; setRows: Dispatch<SetStateAction<VariableRow[]>> }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function importText(source: string) {
    try {
      if (new Blob([source]).size > 512 * 1024) throw new Error("Choose an environment file smaller than 512 KB.");
      const imported = parseEnv(source);
      for (const key of imported.keys()) {
        if (rows.filter(row => row.key === key).length > 1) {
          throw new Error(`${key} has different environments. Update those values individually.`);
        }
      }
      const importedRows = Array.from(imported, ([key, value]) => ({ id: crypto.randomUUID(), key, value, target: "both" as const }));
      setRows(current => {
        const updated = current.filter(row => row.key || row.value).map(row => imported.has(row.key) ? { ...row, saved: false, value: imported.get(row.key)! } : row);
        const keys = new Set(updated.map(row => row.key));
        return [...updated, ...importedRows.filter(row => !keys.has(row.key))];
      });
      setPaste(null);
      setError("");
      setNotice(`Imported ${imported.size} variable${imported.size === 1 ? "" : "s"}.`);
    } catch (cause) {
      setNotice("");
      setError(cause instanceof Error ? cause.message : "The variables could not be imported.");
    }
  }

  function update(id: string, field: "key" | "value", value: string) {
    setRows(current => current.map(row => row.id === id ? { ...row, [field]: value } : row));
    setNotice("");
  }

  const fields = <div className="env-body">
    <div className="env-actions">
      <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><IconFileImport />Import .env</Button>
      <Button type="button" variant="ghost" aria-expanded={paste !== null} onClick={() => { setPaste(paste === null ? "" : null); setError(""); }}>Paste variables</Button>
      <input ref={fileInput} type="file" className="sr-only" tabIndex={-1} aria-label="Import environment file" onChange={async event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (file.size > 512 * 1024) return setError("Choose an environment file smaller than 512 KB.");
        try { importText(await file.text()); }
        catch { setError("This file could not be read. Choose it again."); }
      }} />
    </div>
    {paste !== null && <div className="env-paste"><label htmlFor="env-paste">Paste KEY=value pairs</label>
      <Textarea id="env-paste" name="pendingVariables" autoComplete="off" spellCheck={false} value={paste} placeholder={"API_URL=https://example.com\nLOG_LEVEL=info"} onChange={event => setPaste(event.target.value)} />
      <Button type="button" variant="outline" onClick={() => importText(paste)}>Import variables</Button>
    </div>}
    {error && <p role="alert" className="setup-error">{error}</p>}
    {notice && <p role="status" className="env-note">{notice}</p>}
    {rows.length > 0 && <div className="env-rows">
      {rows.map((row, index) => <div className="env-row" key={row.id}>
        <Input aria-label={`Variable ${index + 1} name`} autoComplete="off" spellCheck={false} value={row.key} readOnly={row.saved} maxLength={255} placeholder="KEY" onChange={event => update(row.id, "key", event.target.value)} />
        {visible ? <Textarea aria-label={`Variable ${index + 1} value`} rows={1} autoComplete="off" spellCheck={false} value={row.value} placeholder={row.saved ? "Saved securely" : "Value"} onChange={event => update(row.id, "value", event.target.value)} /> :
          <Input aria-label={`Variable ${index + 1} value`} type="password" autoComplete="new-password" value={row.value} placeholder={row.saved ? "Saved securely" : "Value"} onChange={event => update(row.id, "value", event.target.value)} />}
        <Select items={targets} value={row.target} disabled={row.saved} onValueChange={target => {
          if (target) setRows(current => current.map(item => item.id === row.id ? { ...item, target: target as VariableTarget } : item));
        }}>
          <SelectTrigger aria-label={`Variable ${index + 1} environment`}><SelectValue /></SelectTrigger>
          <SelectContent>{targets.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="button" variant="ghost" size="icon" aria-label={`Remove variable ${index + 1}`} onClick={() => { setRows(current => current.filter(item => item.id !== row.id)); setNotice(""); }}><IconTrash /></Button>
      </div>)}
    </div>}
    <div className="env-actions">
      <Button type="button" variant="ghost" onClick={() => setRows(current => [...current, { id: crypto.randomUUID(), key: "", value: "", target: "both" }])}><IconPlus />Add variable</Button>
      {rows.length > 0 && <Button type="button" variant="ghost" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <IconEyeOff /> : <IconEye />}{visible ? "Hide values" : "Show values"}</Button>}
    </div>
    <p className="env-note">Marcel encrypts values when you save. Select “Both” to use a variable in production and preview.
      {rows.some(row => row.saved) && " Leave a saved value blank to keep it, or enter a replacement."}</p>
  </div>;
  if (standalone) return <div className="setup-env py-4">{fields}</div>;
  return <details className="setup-env">
    <summary><span>Environment variables</span><span className="env-total">{rows.filter(row => row.key).length || "Optional"}</span><IconChevronDown aria-hidden="true" /></summary>
    {fields}
  </details>;
}
