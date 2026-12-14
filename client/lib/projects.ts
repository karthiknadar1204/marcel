export type VariableTarget = "both" | "production" | "preview";
export type Variable = { key: string; target: VariableTarget };
export type ProjectSummary = { id: string; name: string; root: string; repository: string };
export type ProjectList = { projects: ProjectSummary[]; hasMore: boolean };
export type ProjectSource = { repositoryId: number; githubAccountId: string };
export type Project = ProjectSummary & ProjectSource & {
  branch: string;
  private: boolean;
  variables: Variable[];
};
export type ProjectSettings = {
  name: string;
  root: string;
  variables: (Variable & { value?: string })[];
};

export const targetLabels = { both: "Both", production: "Production", preview: "Preview" };
