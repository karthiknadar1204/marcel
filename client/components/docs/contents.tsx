"use client";

import { useEffect, useState } from "react";

export function Contents({ sections }: { sections: { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(sections[0].id);

  useEffect(() => {
    const headings = sections.map(({ id }) => document.getElementById(id));
    function update() {
      const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const index = bottom && window.scrollY > 0 ? sections.length - 1 :
        headings.findLastIndex(node => node && node.getBoundingClientRect().top <= 148);
      setCurrent(sections[Math.max(0, index)].id);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [sections]);

  return <nav className="docs-toc" aria-label="On this page">
    <h2>On this page</h2>
    {sections.map(({ id, title }) => <a key={id} href={"#" + id}
      aria-current={current === id ? "location" : undefined}>{title}</a>)}
  </nav>;
}
