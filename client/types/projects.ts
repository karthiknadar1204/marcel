import type { BuildSettings } from "./build";

export type VariableTarget = "both" | "production" | "preview";
export type Variable = { key: string; target: VariableTarget };
export type ProjectSummary = {
  id: string;
  name: string;
  root: string;
  repository: string;
  deletionRequestedAt: string | null;
  deletionError: string | null;
};
export type ProjectCard = ProjectSummary & {
  framework: string | null;
  productionUrl: string | null;
  currentId: string | null;
  latestId: string | null;
  latestStatus: DeploymentSummary["status"] | null;
  environment: DeploymentEnvironment | null;
  branch: string | null;
  commitMessage: string | null;
  createdAt: string | null;
};
export type ProjectList = { projects: ProjectCard[]; hasMore: boolean };
export type ProjectSource = { repositoryId: number; githubAccountId: string };
export type Revision = { branch: string; sha: string };
export type Commit = { sha: string; message: string; author: string | null; date: string | null };
export type SourceDetails = Revision & Commit & {
  framework: string;
  packageManager: string | null;
  installCommand: string | null;
  buildCommand: string | null;
  outputDirectory: string | null;
};
export type DeploymentEnvironment = Exclude<VariableTarget, "both">;
export type DeploymentRequest = {
  requestId: string;
  environment: DeploymentEnvironment;
  stageOnly?: true;
  commitSha: string;
  projectUpdatedAt: string;
};
export type DeploymentSummary = {
  buildDurationMs?: number;
  id: string;
  status: "queued" | "preparing" | "building" | "publishing" | "ready" | "failed" | "canceled";
  environment: DeploymentEnvironment;
  branch: string;
  commitSha: string;
  commitMessage: string;
  createdAt: string;
};
export type ReadyDeployment = Omit<DeploymentSummary, "status"> & {
  commitAuthor: string | null;
  previewUrl: string | null;
};
export type Production = {
  url: string;
  generatedUrl: string;
  current: ReadyDeployment | null;
  pendingId: string | null;
  autoAssign: boolean;
  revision: number;
};
export type ProductionAction =
  | { action: "promote"; deploymentId: string; revision: number; requestId: string }
  | { action: "rollback"; deploymentId: string; revision: number }
  | { action: "resume"; revision: number };
export type Release = {
  revision: number;
  action: "deploy" | "promote" | "rollback" | "resume";
  actor: string;
  reason: string | null;
  previousId: string | null;
  deploymentId: string;
  commitSha: string;
  commitMessage: string;
  createdAt: string;
  autoAssign: boolean;
};
export type ProjectHistory = {
  project: Pick<ProjectSummary, "id" | "name">;
  production: Production;
  hasMore: boolean;
} & ({ view: "deployments"; items: DeploymentSummary[] } | { view: "releases"; items: Release[] });
export type Deployment = DeploymentSummary & Pick<SourceDetails, "framework" | "installCommand" | "buildCommand" | "outputDirectory"> & {
  projectName: string;
  repository: string;
  root: string;
  sourcePrepared: boolean;
  buildStartedAt: string | null;
  buildFinishedAt: string | null;
  finishedAt: string | null;
  previewUrl: string | null;
  branchUrl: string | null;
  pullRequest: number | null;
  trigger: "push" | "pull_request" | "manual" | "redeploy";
  rebuiltFromId: string | null;
  buildSettings: (BuildSettings & { restoreCache: boolean }) | null;
  promotedFromId: string | null;
  previouslyLive: boolean;
  production: Production;
  buildLog: string;
  outputBytes: number | null;
  failureReason: string | null;
};
export type Project = ProjectSummary & ProjectSource & {
  customDomains: string[];
  buildSettings: BuildSettings | null;
  automaticBuilds: boolean;
  fallback: ReadyDeployment | null;
  rollback: Pick<ReadyDeployment, "id" | "commitSha"> | null;
  branch: string;
  source: SourceDetails | null;
  private: boolean;
  variables: Variable[];
  updatedAt: string;
  deployments: DeploymentSummary[];
  production: Production;
};
export type ProjectSettings = {
  revision: Revision;
  name: string;
  root: string;
  variables: (Variable & { value?: string })[];
};

export const targetLabels = { both: "Both", production: "Production", preview: "Preview" };
