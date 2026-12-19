import { layoutSchema, type Furniture, type Studio } from "../types";
import { placementIssue } from "./placement";

export function studioDraft(owner: string, studio: Studio, initial: Furniture[]) {
  const key = "marcel:world:layout:" + JSON.stringify([owner, studio.slug, studio.url]);
  const base = JSON.stringify(initial);

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved?.base !== base) return;
      const pieces = layoutSchema.parse(saved.pieces);
      if (pieces.some((piece, i) => placementIssue(piece, pieces, i))) return;
      return pieces;
    } catch {
      return;
    }
  }

  function update(pieces: Furniture[] | null) {
    try {
      if (pieces) localStorage.setItem(key, JSON.stringify({ base, pieces }));
      else localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }
  return { restore, update };
}
