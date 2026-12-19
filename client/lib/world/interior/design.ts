import type { Furniture, Studio } from "../types";
import { studioColor } from "../identity";
import { layouts } from "./layouts";

type Identity = Pick<Studio, "color" | "url" | "category">;
type Palette = readonly [string, string, string];

export function palettes({ url, color }: Identity) {
  const host = studioColor(url);
  return [
    { name: "Project", tones: [color, host === color ? "#43645f" : host, "#e8ac55"] },
    { name: "Seaside", tones: ["#377c96", "#63a794", "#e8ba80"] },
    { name: "Terracotta", tones: ["#b45e48", "#663f45", "#edaf63"] },
    { name: "Twilight", tones: ["#63569c", "#384361", "#e27787"] },
  ] satisfies { name: string; tones: Palette }[];
}

export function recolour(items: Furniture[], tones: Palette) {
  const accents = ["lamp", "plant", "pedestal", "poster", "planter"];
  const neutrals = ["rug", "shelf", "speaker", "chair", "table"];
  return items.map((item) => ({
    ...item,
    color: tones[accents.includes(item.kind) ? 2 : neutrals.includes(item.kind) ? 1 : 0],
  }));
}

export function projectDesign(studio: Identity) {
  const template = layouts.find((layout) => layout.category === studio.category) ?? layouts[0];
  const pieces = recolour(template.pieces, palettes(studio)[0].tones);
  return { name: template.name, pieces };
}

export function mirror(items: Furniture[]) {
  return items.map((item) => ({ ...item, x: -item.x, turn: (4 - item.turn) % 4 }));
}
