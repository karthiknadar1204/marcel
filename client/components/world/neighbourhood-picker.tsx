import { IconCheck } from "@tabler/icons-react";
import { neighbourhoods } from "@/lib/world/layout";
import { categoryLabels, areaForSlot, plotsPerArea, type Category } from "@/lib/world/weekly";
import type { Studio } from "@/lib/world/types";

type Props = { studios: Studio[]; category: Category; choose: (category: Category) => void };
export function NeighbourhoodPicker({ studios, category, choose }: Props) {
  const counts = new Map<string, number>();
  for (const studio of studios) {
    const id = areaForSlot(studio.slot)?.id;
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return (
    <fieldset>
      <legend>Project category</legend>
      <div className="mw-area-options">
        {neighbourhoods.map((area) => (
          <button type="button" key={area.id} aria-pressed={category === area.id} onClick={() => choose(area.id)}>
            <strong>
              <i style={{ background: area.color }} />
              {area.name}
              {category === area.id && <IconCheck size={15} />}
            </strong>
            <small>{categoryLabels[area.id]}</small>
          </button>
        ))}
      </div>
      {(counts.get(category) ?? 0) >= plotsPerArea && studios.length < neighbourhoods.length * plotsPerArea && (
        <p>These plots are full. Your studio will take the next open plot in another neighbourhood.</p>
      )}
    </fieldset>
  );
}
