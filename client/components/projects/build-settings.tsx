"use client";

import { useState, useTransition, type FormEvent } from "react";
import { IconRefresh } from "@tabler/icons-react";
import { changeBuild } from "@/actions/build";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import type { BuildChange, BuildSettings } from "@/types/build";
import type { SourceDetails } from "@/types/projects";

type Props = {
  workspace: string; id: string; initial: BuildSettings | null; updatedAt: string;
  source: Pick<SourceDetails, "installCommand" | "buildCommand" | "outputDirectory"> | null;
};
const machines = [{ value: "standard", label: "1 vCPU · 2 GB" }, { value: "large", label: "2 vCPU · 4 GB" }];
const versions = [{ value: "22", label: "Node.js 22" }, { value: "24", label: "Node.js 24" }];

function Choice({ label, name, initial, items }: {
  label: string; name: string; initial: string; items: { value: string; label: string }[];
}) {
  return <div className="build-field"><span>{label}</span>
    <Select name={name} items={items} defaultValue={initial}>
      <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{items.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

export function BuildConfiguration({ workspace, id, initial, updatedAt, source }: Props) {
  const [enabled, setEnabled] = useState(!!initial?.rollback);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [skip, setSkip] = useState(initial?.skipUnchanged ?? false);

  function apply(input: BuildChange) {
    setError("");
    setMessage("");
    start(async () => {
      const problem = await changeBuild(workspace, id, input);
      if (problem) setError(problem);
      else setMessage(input.action === "clear" ? "The next build will start with an empty cache." : "Settings saved.");
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    const settings: BuildSettings = {
      install: text("install") || undefined, build: text("build") || undefined, output: text("output") || undefined,
      machine: text("machine") === "large" ? "large" : "standard", node: text("node") === "24" ? "24" : "22",
      minutes: Number(text("minutes")), checks: text("checks").split(",").map(v => v.trim()).filter(Boolean),
      skipUnchanged: skip, rollback: enabled ? {
        threshold: Number(text("threshold")), minimum: Number(text("minimum")), minutes: Number(text("window")),
      } : null,
    };
    apply({ action: "save", settings, updatedAt });
  }

  return <form onSubmit={submit} className="workspace-panel build-config" onChange={() => setMessage("")}>
    <fieldset disabled={pending}>
      <section>
        <h2>Build and deployment</h2>
        <p>Leave fields empty to use the detected settings. Change the root directory in Edit setup.</p>
        <div className="build-fields">
          <label>Install command<Input name="install" maxLength={160} placeholder={source?.installCommand ?? "Auto"} defaultValue={initial?.install} /></label>
          <label>Build command<Input name="build" maxLength={160} placeholder={source?.buildCommand ?? "Auto"} defaultValue={initial?.build} /></label>
          <label>Output directory<Input name="output" maxLength={200} placeholder={source?.outputDirectory ?? "Auto"} defaultValue={initial?.output} /></label>
          <Choice label="Node.js version" name="node" initial={initial?.node ?? "22"} items={versions} />
          <Choice label="Build machine" name="machine" initial={initial?.machine ?? "standard"} items={machines} />
          <label>Timeout (minutes)<Input type="number" name="minutes" required min={1} max={30} defaultValue={initial?.minutes ?? 10} /></label>
        </div>
        <p>Use npm, pnpm, Yarn or Bun commands. Larger machines consume more compute.</p>
      </section>
      <section>
        <h2>Checks</h2>
        <p>Run package scripts in order before building. A failed check blocks publication.</p>
        <label>Required scripts<Input name="checks" maxLength={480} placeholder="lint, typecheck, test" defaultValue={initial?.checks.join(", ")} /></label>
        <label className="build-toggle">
          <span>Skip changes confined to sibling apps</span><Switch checked={skip} onCheckedChange={setSkip} />
        </label>
        <p>For roots like apps/web, pushes affecting only apps/server are skipped. Shared files still trigger builds.</p>
      </section>
      <section>
        <label className="build-toggle"><span>Automatic rollback</span><Switch checked={enabled} onCheckedChange={setEnabled} /></label>
        <p>Monitor the first 30 minutes of production. If errors persist, restore the previous release and pause automatic updates.</p>
        {enabled && <div className="build-fields">
          <label>Error rate per minute (%)<Input name="threshold" type="number" min={1} max={100} defaultValue={initial?.rollback?.threshold ?? 20} required /></label>
          <label>Consecutive minutes<Input name="window" type="number" min={2} max={15} defaultValue={initial?.rollback?.minutes ?? 3} required /></label>
          <label>Minimum total requests<Input name="minimum" type="number" min={10} max={10000} defaultValue={initial?.rollback?.minimum ?? 50} required /></label>
        </div>}
      </section>
      <footer>
        <Button type="button" variant="outline" onClick={() => apply({ action: "clear" })}><IconRefresh />Clear build cache</Button>
        {error ? <span className="setup-error" role="alert">{error}</span> : <span role="status">{message}</span>}
        <Button type="submit">{pending && <Spinner />}Save changes</Button>
      </footer>
    </fieldset>
  </form>;
}
