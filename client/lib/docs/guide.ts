import type { ReactNode } from "react";

export type Section = { id: string; title: string; body: ReactNode };
export type Guide = {
  slug: string;
  label: string;
  title: string;
  description: string;
  sections: Section[];
};
