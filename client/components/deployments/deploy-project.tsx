"use client";

import { IconArrowUp } from "@tabler/icons-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { targetLabels, type DeploymentEnvironment } from "@/types/projects";
import { deployProject } from "@/actions/deployments";

type Target = DeploymentEnvironment | "staged";
const options: { value: Target; label: string }[] = [
  { value: "preview", label: targetLabels.preview },
  { value: "production", label: targetLabels.production },
  { value: "staged", label: "Stage production" },
];

type DeployProps = { workspace: string; id: string; commitSha: string; projectUpdatedAt: string; autoAssign: boolean };

export function DeployProject({ workspace, id, commitSha, projectUpdatedAt, autoAssign }: DeployProps) {
  const targets = autoAssign ? options : options.filter(item => item.value !== "production");
  const [target, setTarget] = useState<Target>("preview");
  const [error, setError] = useState("");
  const [pending, startDeploy] = useTransition();
  const requestId = useRef<string | null>(null);

  function deploy() {
    if (pending) return;
    const key = requestId.current ??= crypto.randomUUID();
    setError("");
    startDeploy(async () => {
      setError(await deployProject(workspace, id, {
        requestId: key, commitSha, projectUpdatedAt,
        environment: target === "staged" ? "production" : target,
        stageOnly: target === "staged" ? true : undefined,
      }));
    });
  }

  return <div className="deploy-controls" aria-busy={pending}>
    <Select items={targets} disabled={pending} value={target} onValueChange={value => {
      if (!value || value === target) return;
      requestId.current = null;
      setError("");
      setTarget(value);
    }}>
      <SelectTrigger aria-label="Deployment environment"><SelectValue /></SelectTrigger>
      <SelectContent>{targets.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
    </Select>
    <Button disabled={pending} onClick={deploy}>
      {pending ? <><Spinner />Queuing…</> : <>{target === "staged" ? "Stage" : "Deploy"}<IconArrowUp aria-hidden="true" /></>}
    </Button>
    {error && <p role="alert" className="setup-error">{error}</p>}
  </div>;
}
