import { useEffect, useEffectEvent, useRef, useState, type DragEvent, type PointerEvent } from "react";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconCube,
  IconLayoutGrid,
  IconMinus,
  IconPlus,
  IconX,
} from "@tabler/icons-react";
import type { Game } from "@/lib/world/engine";
import { FurnitureInspector } from "./furniture-inspector";
import { useLayoutDraft } from "./layout-draft";
import { frameFor } from "@/lib/world/interior/artwork";
import { prepareArtwork } from "@/lib/world/interior/prepare-artwork";
import { FurnitureCatalog } from "./furniture-catalog";
import { FurnitureDesign, type Proposal } from "./furniture-design";
import { FurnitureInventory } from "./furniture-inventory";
import { FurnitureExhibit } from "./furniture-exhibit";
import { emptySpot, placementIssue } from "@/lib/world/interior/placement";
import { PlanIcon, labels, position } from "./furniture-plan";
import { maxExhibits, type Furniture, type Studio } from "@/lib/world/types";
import "@/styles/world-furnish.css";
import "@/styles/world-furnish-design.css";

type Kind = Furniture["kind"];
type Props = {
  owner: string;
  game: Game | null;
  studio: Studio;
  initial: Furniture[];
  onSave: (items: Furniture[]) => Promise<void>;
  onPreview: (items: Furniture[]) => void;
  close: () => void;
};
type Drag = { id: number; index: number; dx: number; dz: number; changed: boolean; resize?: number };
type Snapshot = { items: Furniture[]; index: number };

export function Furnish({ game, owner, studio, initial, onPreview, onSave, close }: Props) {
  const [source] = useState(initial);
  const draft = useLayoutDraft(owner, studio, source);
  const { items, setItems, edited } = draft;
  const [index, select] = useState(0);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [redoStack, setRedo] = useState<Snapshot[]>([]);
  const [mode, setMode] = useState("Furniture");
  const [plan, setPlan] = useState(false);
  const [grid, setGrid] = useState(true);
  const snap = (n: number) => (grid ? Math.round(n * 4) / 4 : Math.round(n * 100) / 100);
  const [issue, warn] = useState("");
  const [busy, setBusy] = useState<"saving" | "uploading" | null>(null);
  const saving = busy !== null;
  const drag = useRef<Drag | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [editingExhibit, setEditingExhibit] = useState(false);
  const visible = proposal?.pieces ?? items;
  const selected = proposal ? undefined : items[index];
  const exhibits = items.filter((item) => item.url || item.note).length;
  const [preview, setPreview] = useState<Furniture | null>(null);
  const draggingKind = useRef<Kind | null>(null);
  useEffect(() => {
    game?.highlight(selected);
  }, [game, selected]);
  useEffect(() => {
    game?.layout(draft.initial);
  }, [game, draft.initial]);

  function apply(next: Furniture[], active: number, remember: boolean) {
    if (remember) setRedo([]);
    if (remember) setHistory((old) => [...old.slice(-29), { items, index }]);
    select(active);
    setItems(next);
    warn("");
    onPreview(next);
  }

  function previewDesign(design: Proposal | null) {
    setProposal(design);
    onPreview(design?.pieces ?? items);
    warn("");
  }

  function cancel() {
    if (saving) return;
    draft.discard();
    if (edited || proposal) onPreview(source);
    close();
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;
    setRedo((old) => [...old, { items, index }]);
    setHistory(history.slice(0, -1));
    apply(previous.items, previous.index, false);
  }

  function redo() {
    const next = redoStack.at(-1);
    if (!next) return;
    setHistory((old) => [...old, { items, index }]);
    setRedo(redoStack.slice(0, -1));
    apply(next.items, next.index, false);
  }

  function add(piece: Kind | Furniture) {
    if (typeof piece !== "string" && piece.image && imageCount >= 3)
      return warn("Remove an image first. Each studio holds three.");
    if (typeof piece !== "string" && (piece.url || piece.note) && exhibits >= maxExhibits)
      return warn("Remove another exhibit before duplicating this piece.");
    const next = emptySpot(piece, items);
    if (!next) return warn("Move or remove a piece to make room.");
    apply([...items, next], items.length, true);
    board.current?.focus({ preventScroll: true });
  }

  function remove() {
    if (!selected) return;
    apply(
      items.filter((_, i) => i !== index),
      Math.max(0, Math.min(index, items.length - 2)),
      true,
    );
  }

  function replace(i: number, item: Furniture, join = false) {
    const reason = placementIssue(item, items, i);
    if (reason) {
      warn(reason);
      return false;
    }
    const current = items[i];
    if (
      current.x === item.x &&
      current.z === item.z &&
      current.turn === item.turn &&
      current.color === item.color &&
      current.scale === item.scale &&
      current.note === item.note &&
      current.url === item.url &&
      current.image === item.image
    ) {
      warn("");
      return false;
    }
    apply(
      items.map((p, j) => (i === j ? item : p)),
      i,
      !join && !drag.current?.changed,
    );
    if (drag.current) drag.current.changed = true;
    return true;
  }

  function rotate() {
    if (selected) replace(index, { ...selected, turn: (selected.turn + 1) % 4 });
  }

  function cancelDrag() {
    const active = drag.current;
    drag.current = null;
    if (active?.changed) undo();
    warn("");
  }

  const key = useEffectEvent((event: KeyboardEvent) => {
    if (saving || editingExhibit || event.altKey || (drag.current && event.key !== "Escape")) return;
    if (proposal && event.key !== "Escape") return;
    const modifier = event.metaKey || event.ctrlKey;
    if (
      event.target instanceof HTMLInputElement &&
      event.key !== "Escape" &&
      (!modifier || event.target.type === "search")
    )
      return;
    const delta = event.shiftKey ? 0.5 : grid ? 0.25 : 0.05;
    if (event.key === "Escape") {
      if (drag.current) cancelDrag();
      else if (proposal) previewDesign(null);
      else if (!event.repeat) cancel();
    } else if (modifier && event.code === "KeyZ" && !event.repeat) {
      if (event.shiftKey) redo();
      else undo();
    } else if (!selected || modifier) return;
    else if (event.code === "KeyR" && !event.repeat) rotate();
    else if (["Delete", "Backspace"].includes(event.key) && !event.repeat) remove();
    else if (event.key === "ArrowUp") replace(index, { ...selected, z: snap(selected.z - delta) });
    else if (event.key === "ArrowDown") replace(index, { ...selected, z: snap(selected.z + delta) });
    else if (event.key === "ArrowLeft") replace(index, { ...selected, x: snap(selected.x - delta) });
    else if (event.key === "ArrowRight") replace(index, { ...selected, x: snap(selected.x + delta) });
    else return;
    event.stopImmediatePropagation();
    event.preventDefault();
  });

  const paste = useEffectEvent((event: ClipboardEvent) => {
    if (editingExhibit || proposal || saving || drag.current || !selected) return;
    if (event.target instanceof HTMLInputElement && event.target.type === "search") return;
    const file = event.clipboardData?.files[0];
    if (!file?.type.startsWith("image/")) return;
    event.preventDefault();
    void upload(file, index);
  });

  useEffect(() => {
    board.current?.focus({ preventScroll: true });
    const controller = new AbortController();
    window.addEventListener("keydown", (event) => key(event), { capture: true, signal: controller.signal });
    window.addEventListener("paste", (event) => paste(event), { signal: controller.signal });
    return () => controller.abort();
  }, []);

  function point(e: PointerEvent<HTMLDivElement> | DragEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (12 * (e.clientX - rect.left)) / rect.width - 6,
      z: (10 * (e.clientY - rect.top)) / rect.height - 5,
    };
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || saving || proposal || drag.current) return;
    const { x, z } = point(e);
    const hit = e.target instanceof Element && e.target.closest<HTMLButtonElement>("[data-piece]");
    const i = hit ? Number(hit.dataset.piece) : index;
    const item = items[i];
    if (!item) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      index: i,
      changed: false,
      dx: hit ? x - item.x : 0,
      dz: hit ? z - item.z : 0,
      resize:
        e.target instanceof Element && e.target.hasAttribute("data-resize") ? (item.scale ?? 1) : undefined,
    };
    select(i);
    warn("");
    if (!hit) replace(i, { ...item, x: snap(x), z: snap(z) });
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const p = drag.current;
    if (!p || p.id !== e.pointerId || saving) return;
    const { x, z } = point(e);
    const item = items[p.index];
    if (p.resize && (p.dx || p.dz)) {
      const projection = ((x - item.x) * p.dx + (z - item.z) * p.dz) / (p.dx ** 2 + p.dz ** 2);
      const scale = Math.min(1.5, Math.max(0.5, Math.round(20 * p.resize * projection) / 20));
      if (scale !== (item.scale ?? 1)) replace(p.index, { ...item, scale });
      return;
    }
    replace(p.index, { ...item, x: snap(x - p.dx), z: snap(z - p.dz) });
  }

  function grab(e: PointerEvent<HTMLDivElement>) {
    if (saving || drag.current || !game) return;
    const hit = game.editorPoint(e.clientX, e.clientY);
    const active = !proposal && hit && e.button === 0 ? hit.index : -1;
    const item = items[active];
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    drag.current = {
      id: e.pointerId,
      index: active,
      dx: item && hit ? hit.x - item.x : e.clientX,
      dz: item && hit ? hit.z - item.z : e.clientY,
      changed: false,
    };
    if (item) select(active);
    warn("");
  }
  function dragView(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!game || saving) return;
    if (!current) {
      if (e.pointerType === "mouse")
        e.currentTarget.style.cursor =
          !proposal && (game.editorPoint(e.clientX, e.clientY)?.index ?? -1) >= 0 ? "move" : "grab";
      return;
    }
    if (current.id !== e.pointerId) return;
    if (current.index === -1) {
      game.orbit(e.clientX - current.dx, e.clientY - current.dz);
      current.dx = e.clientX;
      current.dz = e.clientY;
      return;
    }
    const hit = game.editorPoint(e.clientX, e.clientY);
    if (hit)
      replace(current.index, {
        ...items[current.index],
        x: snap(hit.x - current.dx),
        z: snap(hit.z - current.dz),
      });
  }

  function dropArtwork(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (proposal || saving) return;
    const hit = e.target instanceof Element && e.target.closest<HTMLButtonElement>("[data-piece]");
    const planIndex = hit ? Number(hit.dataset.piece) : -1;
    const target = plan ? planIndex : game?.editorPoint(e.clientX, e.clientY)?.index;
    const i = target !== undefined && target >= 0 ? target : index;
    const piece = items[i];
    if (!piece || !frameFor(piece.kind)) {
      e.dataTransfer.dropEffect = "none";
      return warn("Drop an image on a desk, screen, rug or poster.");
    }
    e.dataTransfer.dropEffect = "copy";
    warn("");
    if (e.type !== "drop") return;
    if (e.dataTransfer.files.length !== 1) return warn("Drop one image at a time.");
    void upload(e.dataTransfer.files[0], i);
  }

  function placeFromCatalog(e: DragEvent<HTMLDivElement>) {
    if (e.dataTransfer.types.includes("Files")) return dropArtwork(e);
    const kind = draggingKind.current;
    if (!kind || saving || proposal || items.length >= 24) return;
    e.preventDefault();
    const hit = plan ? point(e) : game?.editorPoint(e.clientX, e.clientY);
    if (!hit) return;
    const item = { kind, x: snap(hit.x), z: snap(hit.z), turn: 0 };
    const reason = placementIssue(item, items, -1);
    e.dataTransfer.dropEffect = reason ? "none" : "copy";
    if (e.type === "drop") {
      draggingKind.current = null;
      setPreview(null);
      if (!reason) apply([...items, item], items.length, true);
      return;
    }
    warn(reason);
    if (plan) setPreview(item);
    else game?.highlight(reason ? undefined : item);
  }

  const imageCount = items.reduce((count, piece) => count + Number(!!piece.image), 0);
  async function upload(file: File, i: number) {
    const item = items[i];
    if (!item || saving) return;
    if (!item.image && imageCount >= 3) return warn("Remove an image first. Each studio holds three.");
    setBusy("uploading");
    try {
      const image = await prepareArtwork(file, item.kind);
      replace(i, { ...item, image });
    } catch (error) {
      warn(error instanceof Error ? error.message : "Couldn't read this image.");
    } finally {
      setBusy(null);
    }
  }

  function editStatus() {
    if (busy === "uploading") return "Preparing image…";
    if (draft.status) return draft.status;
    if (!selected) return "Add a piece or choose a layout.";
    if (plan) return "Drag the corner to resize. Use arrows to move.";
    if (frameFor(selected.kind)) return "Drop or paste an image onto the selected piece.";
    return "Drag a piece or use the arrows to move it.";
  }

  async function save() {
    if (saving) return;
    setBusy("saving");
    try {
      await onSave(items);
      draft.discard();
    } catch (error) {
      warn(error instanceof Error ? error.message : "Couldn't save this layout. Try again.");
      setBusy(null);
    }
  }

  return (
    <>
      <div
        className="mw-orbit"
        hidden={plan}
        onDragOver={placeFromCatalog}
        onDrop={placeFromCatalog}
        role="group"
        aria-label="3D studio editor"
        tabIndex={0}
        onPointerDown={grab}
        onPointerMove={dragView}
        onContextMenu={(e) => e.preventDefault()}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerCancel={cancelDrag}
        onWheel={(e) => game?.zoomEditor(e.deltaY)}
      >
        <div className="mw-glass mw-orbit-info">
          {proposal ? "Preview · Drag to rotate" : "Drag furniture to move it · Drag empty space to rotate"}
        </div>
      </div>
      <div className="mw-plan-stage" hidden={!plan}>
        <div className="mw-floor-frame">
          <div
            className="mw-floor"
            data-grid={grid}
            role="group"
            aria-label="Studio floor plan"
            aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight R Delete"
            tabIndex={0}
            ref={board}
            onDragOver={placeFromCatalog}
            onDrop={placeFromCatalog}
            onPointerDown={start}
            onPointerMove={move}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <div className="mw-entry" aria-hidden />
            {preview && (
              <div className="mw-drop-preview" aria-hidden data-blocked={!!issue} style={position(preview)}>
                <PlanIcon {...preview} />
              </div>
            )}
            {visible.map((item, i) => {
              return (
                <button
                  key={i}
                  data-piece={i}
                  data-kind={item.kind}
                  disabled={saving || !!proposal}
                  aria-label={labels[item.kind] + " " + (i + 1)}
                  aria-pressed={!proposal && i === index}
                  onClick={() => {
                    select(i);
                    warn("");
                  }}
                  style={position(item)}
                >
                  <PlanIcon {...item} />
                  {!proposal && i === index && <span data-resize title="Drag to resize" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mw-editor-views mw-glass" role="group" aria-label="Editor view">
        <button aria-pressed={!plan} onClick={() => setPlan(false)}>
          <IconCube size={15} /> 3D view
        </button>
        <button aria-pressed={plan} onClick={() => setPlan(true)}>
          <IconLayoutGrid size={15} /> Floor plan
        </button>
        <label className="mw-grid-choice">
          <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Snap to grid
        </label>
      </div>
      {!plan && (
        <div className="mw-editor-zoom mw-glass">
          <button aria-label="Zoom out" onClick={() => game?.zoomEditor(130)}>
            <IconMinus size={16} />
          </button>
          <button aria-label="Zoom in" onClick={() => game?.zoomEditor(-130)}>
            <IconPlus size={16} />
          </button>
        </div>
      )}
      <aside
        className="mw-furnish"
        aria-label="Arrange furniture"
        aria-busy={saving}
        data-preview={!!proposal}
        aria-keyshortcuts="Escape Control+Z Meta+Z"
      >
        <header>
          <div>
            <h2>{proposal ? "Preview design" : "Arrange furniture"}</h2>
            <p>{studio.name}</p>
          </div>
          <div className="mw-item-count">{visible.length} / 24</div>
          <button
            className="mw-icon"
            onClick={() => (proposal ? previewDesign(null) : cancel())}
            disabled={saving}
            aria-label={proposal ? "Close preview" : "Close without saving"}
          >
            <IconX />
          </button>
        </header>

        <div className="mw-tabs">
          {["Furniture", "In room", "Layouts"].map((tab) => (
            <button
              key={tab}
              aria-pressed={mode === tab}
              onClick={() => {
                if (proposal && tab !== mode) previewDesign(null);
                setMode(tab);
                if (tab === "Furniture") setPlan(false);
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="mw-furnish-content">
          {mode === "Layouts" && (
            <FurnitureDesign
              studio={studio}
              items={items}
              proposal={proposal}
              disabled={saving}
              preview={previewDesign}
              apply={(pieces, keepSelection) => apply(pieces, keepSelection ? index : 0, true)}
            />
          )}
          {mode === "In room" && (
            <FurnitureInventory items={items} index={index} disabled={saving} select={select} />
          )}
          {mode === "Furniture" && (
            <FurnitureCatalog
              color={studio.color}
              add={add}
              disabled={saving || items.length >= 24}
              drag={(kind) => {
                if (!kind && draggingKind.current) {
                  setPreview(null);
                  game?.highlight(selected);
                  warn("");
                }
                draggingKind.current = kind;
              }}
            />
          )}
        </div>
        {proposal ? (
          <>
            <p className="mw-edit-status" role="status">
              Your layout is unchanged until you apply this design.
            </p>
            <footer>
              <button className="mw-secondary" onClick={() => previewDesign(null)}>
                Cancel preview
              </button>
              <button
                className="mw-primary"
                onClick={() => {
                  setProposal(null);
                  apply(proposal.pieces, 0, true);
                }}
              >
                Apply design
              </button>
            </footer>
          </>
        ) : (
          <>
            <FurnitureInspector
              selected={selected}
              name={selected ? labels[selected.kind] : "Empty"}
              color={studio.color}
              saving={saving}
              full={items.length >= 24}
              change={(item, join) => replace(index, item, join)}
              select={(offset) => {
                select((index + items.length + offset) % items.length);
                warn("");
              }}
              exhibit={() => setEditingExhibit(true)}
              upload={(file) => upload(file, index)}
              rotate={rotate}
              remove={remove}
              duplicate={() => selected && add(selected)}
            />
            {issue ? (
              <p role="alert">{issue}</p>
            ) : (
              <p className="mw-edit-status" role="status">
                {editStatus()}
              </p>
            )}
            <footer>
              <button
                className="mw-icon"
                disabled={saving || !history.length}
                aria-label="Undo"
                title="Undo"
                onClick={undo}
              >
                <IconArrowBackUp size={18} />
              </button>
              <button
                className="mw-icon"
                aria-label="Redo"
                disabled={saving || !redoStack.length}
                onClick={redo}
              >
                <IconArrowForwardUp size={18} />
              </button>
              <button
                className="mw-secondary"
                disabled={saving || !edited}
                onClick={() => apply(source, 0, true)}
              >
                Reset
              </button>
              <button className="mw-primary" disabled={saving || !edited} onClick={save}>
                {busy === "saving" ? "Saving…" : "Save layout"}
              </button>
            </footer>
          </>
        )}
        {editingExhibit && selected && (
          <FurnitureExhibit
            item={selected}
            count={exhibits}
            close={() => setEditingExhibit(false)}
            apply={(change) => {
              replace(index, change);
              setEditingExhibit(false);
            }}
          />
        )}
      </aside>
    </>
  );
}
