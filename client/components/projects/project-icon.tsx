import {
  IconBrandAngular, IconBrandAstro, IconBrandNextjs, IconBrandNuxt, IconBrandReact,
  IconBrandSvelte, IconBrandVite, IconBrandVue, IconCube, type Icon,
} from "@tabler/icons-react";

const icons: Record<string, Icon> = {
  "Next.js": IconBrandNextjs, Nuxt: IconBrandNuxt, Astro: IconBrandAstro,
  SvelteKit: IconBrandSvelte, Angular: IconBrandAngular, "Create React App": IconBrandReact,
  "Vue CLI": IconBrandVue, Vite: IconBrandVite,
};

export function ProjectIcon({ framework }: { framework: string | null }) {
  const Symbol = icons[framework ?? ""] ?? IconCube;
  return <span className="project-icon" title={framework ?? undefined}><Symbol aria-hidden="true" /></span>;
}
