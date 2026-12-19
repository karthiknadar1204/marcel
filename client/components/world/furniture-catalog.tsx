"use client";

import { IconPlus, IconSearch } from "@tabler/icons-react";
import { useEffect, useState, type CSSProperties } from "react";
import { furnitureOptions } from "@/lib/world/interior/furniture";
import type { Furniture } from "@/lib/world/types";
import "@/styles/world-catalog.css";

type Props = {
  color: string;
  add: (kind: Furniture["kind"]) => void;
  disabled: boolean;
  drag: (kind: Furniture["kind"] | null) => void;
};

const side = Math.ceil(Math.sqrt(furnitureOptions.length));
const catalog = furnitureOptions.map(({ kind, name }, i) => ({
  kind,
  name,
  keywords: (kind + " " + name).toLowerCase(),
  position: `${((i % side) * 100) / (side - 1)}% ${(Math.floor(i / side) * 100) / (side - 1)}%`,
}));

export function FurnitureCatalog({ color, add, disabled, drag }: Props) {
  const [query, setQuery] = useState("");
  const [atlas, setAtlas] = useState<string | null>(null);
  const term = query.trim().toLowerCase();
  const results = catalog.filter((item) => item.keywords.includes(term));

  useEffect(() => {
    let active = true;
    import("@/lib/world/interior/furniture-thumbnails")
      .then(({ furnitureThumbnails }) => {
        if (active) setAtlas(furnitureThumbnails(color));
      })
      .catch(() => {
        if (active) setAtlas("");
      });
    return () => {
      active = false;
    };
  }, [color]);

  const images = {
    "--mw-gallery": atlas ? `url("${atlas}")` : "none",
    "--mw-atlas": side * 100 + "%",
  } as CSSProperties;

  return (
    <div className="mw-catalog" role="group" aria-label="Add furniture">
      <label className="mw-catalog-search">
        <IconSearch size={16} aria-hidden />
        <input
          type="search"
          aria-label="Search furniture"
          placeholder="Search furniture"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span aria-live="polite">{results.length}</span>
      </label>
      <div className="mw-catalog-grid" style={images}>
        {results.map(({ kind, name, position }) => (
          <button
            key={kind}
            type="button"
            title={"Add " + name.toLowerCase()}
            aria-label={"Add " + name.toLowerCase()}
            disabled={disabled}
            draggable={!disabled}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "copy";
              e.dataTransfer.setData("text/plain", name);
              drag(kind);
            }}
            onDragEnd={() => drag(null)}
            onClick={() => add(kind)}
          >
            {atlas !== "" && (
              <span className="mw-catalog-object" aria-hidden style={{ backgroundPosition: position }} />
            )}
            <span className="mw-catalog-name">{name}</span>
            <IconPlus size={13} aria-hidden />
          </button>
        ))}
        {!results.length && <p role="status">No matching furniture</p>}
      </div>
    </div>
  );
}
