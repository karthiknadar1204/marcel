export type ProjectRevision = {
  branch: string;
  sha: string;
  message: string;
  author: string | null;
  date: string | null;
  framework: string;
  packageManager: string | null;
  installCommand: string | null;
  buildCommand: string | null;
  outputDirectory: string | null;
};
