export type Repository = {
  id: number;
  fullName: string;
  defaultBranch: string;
  private: boolean;
};

export type RepositoryAccess =
  | { status: "unconfigured" | "connect" | "reconnect" | "unavailable" | "rate_limited" }
  | { status: "ready"; installURL: string; repositories: Repository[] };
