import { useRef } from "react";
import {
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconPhoto,
  IconMessageCirclePlus,
  IconRotateClockwise,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { frameFor } from "@/lib/world/interior/artwork";
import type { Furniture } from "@/lib/world/types";

type Props = {
  selected: Furniture | undefined;
  name: string;
  color: string;
  saving: boolean;
  full: boolean;
  change: (item: Furniture, join: boolean) => boolean;
  select: (offset: number) => void;
  upload: (file: File) => void;
  exhibit: () => void;
  rotate: () => void;
  remove: () => void;
  duplicate: () => void;
};

export function FurnitureInspector({
  selected,
  name,
  color,
  saving,
  full,
  change,
  select,
  upload,
  exhibit,
  rotate,
  remove,
  duplicate,
}: Props) {
  const changing = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const size = Math.round((selected?.scale ?? 1) * 100);
  const artwork = selected && frameFor(selected.kind);
  const accent = selected?.color ?? color;

  function endChange() {
    changing.current = false;
  }

  function modify(patch: Partial<Furniture>) {
    if (selected && change({ ...selected, ...patch }, changing.current)) changing.current = true;
  }

  return (
    <fieldset
      className="mw-inspector"
      aria-label="Selected furniture"
      disabled={saving || !selected}
      onBlur={endChange}
      onPointerUp={endChange}
      onPointerCancel={endChange}
      onKeyUp={endChange}
    >
      <div className="mw-furnish-tools">
        <button aria-label="Previous piece" onClick={() => select(-1)}>
          <IconChevronLeft size={16} />
        </button>
        <strong aria-live="polite">{name}</strong>
        <button aria-label="Next piece" onClick={() => select(1)}>
          <IconChevronRight size={16} />
        </button>
        <button
          title="Add or edit a public note or link"
          aria-label="Note or link"
          data-exhibit={!!(selected?.note || selected?.url)}
          onClick={exhibit}
        >
          <IconMessageCirclePlus size={17} /> <span>Note</span>
        </button>
        <button title="Rotate (R)" onClick={rotate} aria-label="Rotate">
          <IconRotateClockwise size={17} />
        </button>
        <button title="Duplicate" aria-label="Duplicate piece" disabled={full} onClick={duplicate}>
          <IconCopy size={16} />
        </button>
        <button title="Remove (Delete)" aria-label="Remove piece" onClick={remove}>
          <IconTrash size={16} />
        </button>
      </div>
      {selected && (
        <div className="mw-inspector-row">
          <label className="mw-piece-size">
            Size
            <input
              aria-label="Furniture size"
              type="range"
              min={50}
              max={150}
              step={5}
              value={size}
              aria-valuetext={size + "%"}
              onChange={(e) => modify({ scale: e.currentTarget.valueAsNumber / 100 })}
            />
            <span>{size}%</span>
          </label>
          <label className="mw-piece-color" title="Change color" style={{ backgroundColor: accent }}>
            <input
              type="color"
              aria-label="Furniture color"
              value={accent}
              onChange={(e) => modify({ color: e.currentTarget.value })}
            />
          </label>
          {artwork && (
            <>
              <input
                type="file"
                ref={fileInput}
                aria-label="Choose artwork"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (file) upload(file);
                }}
              />
              <button
                onClick={() => fileInput.current?.click()}
                className="mw-piece-upload"
                aria-label={selected.image ? "Replace image" : "Add image"}
                title={selected.image ? "Replace image" : "Add image"}
              >
                {selected.image ? (
                  <i style={{ backgroundImage: 'url("' + selected.image + '")' }} />
                ) : (
                  <IconPhoto size={16} />
                )}
                <span>Image</span>
              </button>
              {selected.image && (
                <button
                  onClick={() => change({ ...selected, image: undefined }, false)}
                  aria-label="Remove image"
                >
                  <IconX size={15} />
                </button>
              )}
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
