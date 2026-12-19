import Image from "next/image";
import { studioLogo } from "@/lib/world/identity";
import type { Studio } from "@/lib/world/types";

export function StudioIcon({ studio }: { studio: Pick<Studio, "name" | "color" | "banner" | "url"> }) {
  const mark = studioLogo(studio);
  return (
    <span className="mw-tile" aria-hidden="true" style={{ backgroundColor: studio.color }}>
      {mark ? (
        <Image unoptimized loading="lazy" alt="" width={48} height={48} src={mark} />
      ) : (
        Array.from(studio.name)[0]?.toUpperCase()
      )}
    </span>
  );
}

