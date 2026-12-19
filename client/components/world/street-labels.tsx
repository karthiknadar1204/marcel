import { memo, type RefObject } from "react";
import { isPreview } from "@/lib/world/directory";
import { lots } from "@/lib/world/layout";
import type { Studio } from "@/lib/world/types";
import { StudioIcon } from "./studio-icon";
import "@/styles/world-street.css";

export const StreetLabels = memo(function StreetLabels({ layer, studios, district, hidden, open }: {
  layer: RefObject<HTMLDivElement | null>;
  studios: Studio[];
  district: number;
  hidden: boolean;
  open: (studio: Studio) => void;
}) {
  return <div ref={layer} hidden={hidden} className="mw-street">
    {studios.map(s => isPreview(s) || Math.floor(s.slot / lots.length) !== district ? null :
      <button key={s.slug} data-slot={s.slot % lots.length} hidden aria-label={"Explore " + s.name}
        title={s.description || s.name} onClick={() => open(s)}>
        <StudioIcon studio={s}/>
        <strong>{s.name}</strong>
        <small>#{s.slot + 1}</small>
      </button>)}
  </div>;
});
