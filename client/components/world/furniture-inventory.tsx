import { IconMessageCircle, IconPhoto, IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { furnitureOptions } from "@/lib/world/interior/furniture";
import type { Furniture } from "@/lib/world/types";
import { labels, PlanIcon } from "./furniture-plan";

type Props = {
  items: Furniture[];
  index: number;
  disabled: boolean;
  select: (i: number) => void;
};

export function FurnitureInventory({ items, index, disabled, select }: Props) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const matches = items
    .map((piece, i) => ({ piece, i }))
    .filter(({ piece, i }) => {
      const name = furnitureOptions.find(({ kind }) => kind === piece.kind)?.name;
      return [
        name,
        labels[piece.kind],
        piece.kind,
        piece.note,
        piece.url,
        piece.image && "image",
        piece.note && "note",
        piece.url && "link",
        i + 1,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search);
    });
  return (
    <div className="mw-inventory">
      <label className="mw-catalog-search">
        <IconSearch size={16} aria-hidden />
        <input
          type="search"
          aria-label="Search room"
          placeholder="Find a piece, note or link"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span aria-live="polite">{matches.length}</span>
      </label>
      <div>
        {matches.map(({ piece, i }) => (
          <button
            className="mw-row"
            key={i}
            aria-pressed={i === index}
            disabled={disabled}
            onClick={() => select(i)}
          >
            <PlanIcon {...piece} />
            <span>
              {labels[piece.kind]}
              {(piece.note || piece.url) && <small>{piece.note || piece.url}</small>}
            </span>
            {piece.image && <IconPhoto aria-label="Image" />}
            {(piece.note || piece.url) && <IconMessageCircle aria-label="Exhibit" />}
            <small>{i + 1}</small>
          </button>
        ))}
        {!matches.length && (
          <p>{items.length ? "No matching pieces" : "Add a piece from Furniture to begin."}</p>
        )}
      </div>
    </div>
  );
}
