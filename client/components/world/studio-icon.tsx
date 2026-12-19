import Image from "next/image";
import { useMemo, useState } from "react";
import { studioLogo } from "@/lib/world/identity";
import type { Studio } from "@/lib/world/types";

export function StudioIcon({ studio }: { studio: Pick<Studio, "name" | "color" | "banner" | "url"> }) {
  const { url, banner } = studio;
  const mark = useMemo(() => studioLogo({ url, banner }), [url, banner]);
  const [broken, setBroken] = useState<string>();
  return (
    <span className="mw-tile" aria-hidden="true" style={{ backgroundColor: studio.color }}>
      {mark && mark !== broken ? (
        <Image unoptimized loading="lazy" alt="" width={48} height={48} src={mark} onError={() => setBroken(mark)} />
      ) : (
        Array.from(studio.name)[0]?.toUpperCase()
      )}
    </span>
  );
}
