"use client";

import { IconChevronRight, IconTerminal2 } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import type { DeploymentSummary } from "@/types/projects";

type Progress = { projectId: string; deploymentId: string };
type Event = { status: DeploymentSummary["status"]; message: string | null };

function useDeploymentStream({ projectId, deploymentId }: Progress, active: boolean) {
  const router = useRouter();
  const [log, setLog] = useState("");
  const [disconnected, setDisconnected] = useState(false);

  useEffect(() => {
    if (!active) return;
    const source = new EventSource(`/api/projects/${projectId}/deployments/${deploymentId}/events`);
    const lines: string[] = [];
    let last = "";
    source.onopen = () => setDisconnected(false);
    source.onerror = () => setDisconnected(true);
    source.onmessage = ({ data }) => {
      const { status, message }: Event = JSON.parse(data);
      if (status === "building" && message) {
        lines.push(message);
        setLog(lines.join("\n"));
      }
      if (["ready", "failed", "canceled"].includes(status)) {
        source.close();
        router.refresh();
        return;
      }
      if (last && last !== status) router.refresh();
      last = status;
    };
    return () => source.close();
  }, [active, deploymentId, projectId, router]);

  return { log, disconnected };
}

export function PendingBuild(props: Progress) {
  const { disconnected } = useDeploymentStream(props, true);
  return <><Spinner aria-hidden="true" />{disconnected ? "Reconnecting…" : "Pending production build"} · {props.deploymentId.slice(0, 8)}</>;
}

export function BuildLogs(props: Progress & { active: boolean; initial: string; expanded: boolean }) {
  const { log, disconnected } = useDeploymentStream(props, props.active);
  const output = props.active && log.length >= props.initial.length ? log : props.initial;
  return <details className="workspace-panel build-section" open={props.expanded}>
    <summary><IconChevronRight /><IconTerminal2 />Build logs</summary>
    {props.active && disconnected && <p role="status">Reconnecting to the build…</p>}
    <pre className="build-log" tabIndex={0} role="log">{output || (props.active ? "Waiting for build output…" : "No build output recorded.")}</pre>
  </details>;
}
