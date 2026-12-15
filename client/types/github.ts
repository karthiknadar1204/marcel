export type Repository = {
  id: number;
  fullName: string;
  defaultBranch: string;
  private: boolean;
};

export type GitHubAccount = { id: string; label: string };
export type GitHubSelection = { activeId: string; accounts: GitHubAccount[] };
export type RepositoryPage = { repositories: Repository[]; more: boolean };

export type RepositoryAccess =
  | { status: "unconfigured" | "connect" | "account_missing" }
  | { status: "unavailable" | "rate_limited" | "reconnect"; selection?: GitHubSelection }
  | ({ status: "ready"; selection: GitHubSelection } & RepositoryPage);
