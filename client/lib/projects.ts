export type VariableTarget = "both" | "production" | "preview";
export type Variable = { key: string; target: VariableTarget };
export type ProjectSummary = { id: string; name: string; root: string; repository: string };
export type ProjectList = { projects: ProjectSummary[]; hasMore: boolean };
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
export type Project = ProjectSummary & ProjectSource & {
  branch: string;
  source: SourceDetails | null;
  private: boolean;
  variables: Variable[];
};
export type ProjectSettings = {
  revision: Revision;
  name: string;
  root: string;
  variables: (Variable & { value?: string })[];
};

export const targetLabels = { both: "Both", production: "Production", preview: "Preview" };
