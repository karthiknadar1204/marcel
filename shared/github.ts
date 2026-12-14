export type Repository = {
  id: number;
  fullName: string;
  defaultBranch: string;
  private: boolean;
};

export type GitHubAccount = { id: string; label: string };
export type GitHubSelection = { activeId: string; accounts: GitHubAccount[] };

export type RepositoryAccess =
  | { status: "unconfigured" | "connect" | "account_missing" }
  | { status: "unavailable" | "rate_limited" | "reconnect"; selection?: GitHubSelection }
  | { status: "ready"; installURL: string; repositories: Repository[]; selection: GitHubSelection };
