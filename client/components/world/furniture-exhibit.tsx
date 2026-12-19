import { useEffect, useRef, useState } from "react";
import { IconX } from "@tabler/icons-react";
import { exhibitUrl, furnitureSchema, maxExhibits, type Furniture } from "@/lib/world/types";
import { labels, PlanIcon } from "./furniture-plan";

type Props = {
  item: Furniture;
  count: number;
  close: () => void;
  apply: (piece: Furniture) => void;
};

export function FurnitureExhibit({ item, count, close, apply }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [caption, setCaption] = useState(item.note ?? "");
  const [link, setLink] = useState(item.url ?? "");
  const [error, setError] = useState("");
  const existing = !!(item.note || item.url);
  const full = !existing && count >= maxExhibits;
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function submit() {
    const note = caption.trim().replace(/\s+/g, " ") || undefined;
    const url = link.trim() || undefined;
    if (full || (!note && !url)) return;
    if (url && !exhibitUrl.safeParse(url).success)
      return setError("Use a public https:// link without a login or a custom port.");
    const change = furnitureSchema.safeParse({ ...item, url, note });
    if (!change.success) return setError("Use plain text for the note.");
    apply(change.data);
  }

  return (
    <dialog className="mw-exhibit-editor" aria-labelledby="edit-exhibit" ref={dialog} onCancel={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <header>
          <PlanIcon {...item} />
          <div>
            <h2 id="edit-exhibit">{labels[item.kind]} exhibit</h2>
            <p>
              {count} of {maxExhibits} pieces on display
            </p>
          </div>
          <button className="mw-icon" aria-label="Close exhibit" type="button" onClick={close}>
            <IconX size={18} />
          </button>
        </header>
        {full ? (
          <p>Remove another exhibit first to make space.</p>
        ) : (
          <>
            <p>Visitors can select this piece to read your note or open a link in a new tab.</p>
            <label>
              Note
              <textarea
                rows={3}
                maxLength={160}
                value={caption}
                placeholder="What should visitors know?"
                onChange={(event) => {
                  setCaption(event.target.value);
                  setError("");
                }}
              />
            </label>
            <label>
              Link
              <input
                inputMode="url"
                placeholder="https://example.org/demo"
                autoComplete="off"
                value={link}
                maxLength={512}
                onChange={(event) => {
                  setLink(event.target.value);
                  setError("");
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <footer>
              {existing && (
                <button
                  type="button"
                  className="mw-secondary"
                  onClick={() => apply({ ...item, note: undefined, url: undefined })}
                >
                  Remove exhibit
                </button>
              )}
              <button className="mw-primary" disabled={!caption.trim() && !link.trim()}>
                {existing ? "Update exhibit" : "Add exhibit"}
              </button>
            </footer>
          </>
        )}
      </form>
    </dialog>
  );
}
