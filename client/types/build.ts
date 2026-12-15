import type { DeploymentEnvironment } from "./projects";

export type BuildSettings = {
  install?: string;
  build?: string;
  output?: string;
  node: "22" | "24";
  machine: "standard" | "large";
  minutes: number;
  checks: string[];
  skipUnchanged: boolean;
  rollback: { threshold: number; minimum: number; minutes: number } | null;
};

export type BuildChange = { action: "clear" } | { action: "save"; settings: BuildSettings; updatedAt: string };
export type Rebuild = {
  deploymentId: string;
  requestId: string;
  environment: DeploymentEnvironment;
  stageOnly: boolean;
  restoreCache: boolean;
};
