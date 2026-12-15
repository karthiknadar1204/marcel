"use client";

import { IconArrowUp } from "@tabler/icons-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { targetLabels, type DeploymentEnvironment } from "@/lib/projects";
import { deployProject } from "../../project-actions";

const targets = (["preview", "production"] as const).map(value => ({ value, label: targetLabels[value] }));

type DeployProps = { workspace: string; id: string; commitSha: string; projectUpdatedAt: string };

export function DeployProject({ workspace, id, commitSha, projectUpdatedAt }: DeployProps) {
  const [environment, setEnvironment] = useState<DeploymentEnvironment>("preview");
  const [error, setError] = useState("");
  const [pending, startDeploy] = useTransition();
  const requestId = useRef<string | null>(null);

  function deploy() {
    if (pending) return;
    const key = requestId.current ??= crypto.randomUUID();
    setError("");
    startDeploy(async () => {
      setError(await deployProject(workspace, id, { requestId: key, environment, commitSha, projectUpdatedAt }));
    });
  }

  return <div className="deploy-controls" aria-busy={pending}>
    <Select items={targets} disabled={pending} value={environment} onValueChange={value => {
      if (!value || value === environment) return;
      requestId.current = null;
      setError("");
      setEnvironment(value);
    }}>
      <SelectTrigger aria-label="Deployment environment"><SelectValue /></SelectTrigger>
      <SelectContent>{targets.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
    </Select>
    <Button disabled={pending} onClick={deploy}>
      {pending ? <><Spinner />Queuing…</> : <>Deploy<IconArrowUp aria-hidden="true" /></>}
    </Button>
    {error && <p role="alert" className="setup-error">{error}</p>}
  </div>;
}
