import { IconArrowUpRight } from "@tabler/icons-react";

export function BlogLink() {
  return (
    <a href="https://kitkat.blog/" target="_blank" rel="noopener noreferrer" className="blog-link">
      Blog <IconArrowUpRight size={15} aria-hidden="true" />
    </a>
  );
}
