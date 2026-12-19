import { IconFlipHorizontal, IconWand } from "@tabler/icons-react";
import { layouts } from "@/lib/world/interior/layouts";
import { mirror, palettes, projectDesign, recolour } from "@/lib/world/interior/design";
import type { Furniture, Studio } from "@/lib/world/types";
import { PlanIcon, position } from "./furniture-plan";

export type Proposal = { name: string; pieces: Furniture[] };

type Props = {
  studio: Studio;
  items: Furniture[];
  proposal: Proposal | null;
  disabled: boolean;
  preview: (design: Proposal | null) => void;
  apply: (pieces: Furniture[], keepSelection: boolean) => void;
};

function MiniPlan({ pieces }: { pieces: Furniture[] }) {
  return (
    <span className="mw-mini-plan" aria-hidden>
      {pieces.map((piece, index) => (
        <span key={index} data-kind={piece.kind} style={position(piece)}>
          <PlanIcon {...piece} />
        </span>
      ))}
    </span>
  );
}

export function FurnitureDesign({ studio, items, proposal, disabled, preview, apply }: Props) {
  const pieces = proposal?.pieces ?? items;
  const generated = projectDesign(studio);
  function update(next: Furniture[]) {
    if (proposal) preview({ ...proposal, pieces: next });
    else apply(next, true);
  }
  return (
    <div className="mw-design">
      {proposal ? (
        <div className="mw-design-preview">
          <MiniPlan pieces={pieces} />
          <div>
            <strong>{proposal.name} · Preview</strong>
            <p>Applying replaces all pieces, images and notes. You can undo this before saving.</p>
          </div>
        </div>
      ) : (
        <button className="mw-design-trigger" disabled={disabled} onClick={() => preview(generated)}>
          <IconWand size={19} />
          <span>
            <strong>Preview project design</strong>
            <small>
              {new URL(studio.url).hostname} · {generated.name}
            </small>
          </span>
        </button>
      )}
      <div className="mw-design-line">
        <strong>Room palette</strong>
        <button disabled={disabled || !pieces.length} onClick={() => update(mirror(pieces))}>
          <IconFlipHorizontal size={15} /> Mirror layout
        </button>
      </div>
      <div className="mw-palettes">
        {palettes(studio).map(({ name, tones }) => {
          const next = recolour(pieces, tones);
          const active = !!pieces.length && pieces.every((item, i) => item.color === next[i].color);
          return (
            <button
              key={name}
              aria-pressed={active}
              disabled={disabled || !pieces.length}
              onClick={() => {
                if (!active) update(next);
              }}
            >
              <span>
                {tones.map((color, i) => (
                  <i key={i} style={{ background: color }} />
                ))}
              </span>
              {name}
            </button>
          );
        })}
      </div>
      {!proposal && (
        <>
          <strong>Floor plans</strong>
          <div className="mw-layouts">
            {layouts.map(({ name, pieces: preset }) => (
              <button
                key={name}
                aria-pressed={items === preset}
                disabled={disabled}
                onClick={() => {
                  if (items !== preset) apply(preset, false);
                }}
              >
                <MiniPlan pieces={preset} />
                {name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
