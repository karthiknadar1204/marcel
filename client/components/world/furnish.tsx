import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconChevronLeft,
  IconChevronRight,
  IconRotateClockwise,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import type { Game } from "@/lib/world/engine";
import { FurnitureCatalog } from "./furniture-catalog";
import { layouts } from "@/lib/world/interior/layouts";
import { emptySpot, placementIssue } from "@/lib/world/interior/placement";
import { footprint } from "@/lib/world/interior/furniture";
import type { Furniture, Studio } from "@/lib/world/types";
import "@/styles/world-furnish.css";

type Kind = Furniture["kind"];
type Props = {
  owner?: string;
  game: Game | null;
  studio: Studio;
  initial: Furniture[];
  onSave: (items: Furniture[]) => Promise<void>;
  onPreview: (items: Furniture[]) => void;
  close: () => void;
};
type Drag = { id: number; index: number; dx: number; dz: number; changed: boolean };
type Snapshot = { items: Furniture[]; index: number };

const labels = {
  bed: "Daybed",
  arcade: "Arcade",
  planter: "Planter",
  screen: "Cinema",
  poster: "Poster",
  speaker: "Speaker",
  counter: "Coffee bar",
  bench: "Bench",
  pedestal: "Sculpture",
  desk: "Desk",
  sofa: "Sofa",
  plant: "Plant",
  shelf: "Shelf",
  lamp: "Lamp",
  table: "Table",
  rug: "Rug",
  chair: "Chair",
};

function position(item: Furniture) {
  const { w, d } = footprint({ ...item, turn: 0 });
  return {
    left: ((item.x + 6 - w / 2) / 12) * 100 + "%",
    top: (item.z + 5 - d / 2) * 10 + "%",
    width: (w / 12) * 100 + "%",
    height: d * 10 + "%",
    rotate: item.turn * 90 + "deg",
  };
}

function PlanIcon({ kind }: { kind: Kind }) {
  switch (kind) {
    case "bench":
    case "counter":
    case "desk":
      return (
        <svg viewBox="0 0 96 42" aria-hidden>
          <rect width="96" height="42" rx="4" fill="#d09560" />
          <rect x="3" y="1" width="90" height="38" rx="3" fill="#f2c995" />
          <rect x="32" y="7" width="32" height="9" rx="2" fill="#966744" />
          <rect x="24" y="7" width="48" height="5" rx="2" fill="#324557" />
          <rect x="29" y="23" width="35" height="11" rx="2" fill="#fafaf4" />
          <path d="M32 26h29m-29 3h29m-22 3h14" stroke="#9ba9ac" strokeWidth="1.3" />
          <rect x="68" y="23" width="7" height="10" rx="3" fill="#f6f4ea" />
          <circle cx="12" cy="12" r="6" fill="#298575" />
        </svg>
      );
    case "bed":
    case "sofa":
      return (
        <svg viewBox="0 0 100 39" aria-hidden>
          <rect width="100" height="39" rx="6" fill="#326a77" />
          <rect x="11" y="4" width="78" height="32" rx="4" fill="#70b9ba" />
          <path d="M38 4V35M62 4V35" stroke="#478b93" strokeWidth="2" />
          <rect x="6" y="2" width="88" height="10" rx="5" fill="#4d9296" />
          <rect x="2" y="5" width="10" height="30" rx="4" fill="#66a7a8" />
          <rect x="88" y="5" width="10" height="30" rx="4" fill="#66a7a8" />
          <rect x="13" y="11" width="14" height="14" rx="3" transform="rotate(17 20 18)" fill="#fff0b9" />
          <rect x="73" y="11" width="14" height="14" rx="3" transform="rotate(-20 80 18)" fill="#ffa987" />
        </svg>
      );
    case "planter":
    case "plant":
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <circle cx="20" cy="20" r="13" fill="#ae704d" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <ellipse
              key={a}
              cx="20"
              cy="10"
              rx="6.6"
              ry="10"
              transform={"rotate(" + a + " 20 20)"}
              fill={a % 120 ? "#569553" : "#286852"}
            />
          ))}
          <circle cx="20" cy="20" r="5" fill="#a7cc62" />
        </svg>
      );
    case "shelf":
      return (
        <svg viewBox="0 0 96 30" aria-hidden>
          <rect width="96" height="30" rx="2" fill="#97613d" />
          <rect x="5" y="4" width="86" height="22" fill="#613e33" />
          {["#fcc37d", "#65b29f", "#f5ede2", "#7691ad", "#d56c56", "#ffe3b7", "#4d8185"].map((c, i) => (
            <rect key={c} x={7 + i * 12} y={i % 2 ? 10 : 6} width="10" height={i % 2 ? 16 : 20} rx="1" fill={c} />
          ))}
        </svg>
      );
    case "pedestal":
    case "lamp":
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <circle cx="20" cy="20" r="19" fill="#a87738" />
          <circle cx="20" cy="20" r="16" fill="#ffcf70" />
          <circle cx="20" cy="20" r="9" fill="#fff8cf" />
          <circle cx="20" cy="20" r="3" fill="#a87738" />
        </svg>
      );
    case "table":
      return (
        <svg viewBox="0 0 80 40" aria-hidden>
          <rect width="80" height="40" rx="14" fill="#b67b4f" />
          <rect x="2" y="1" width="76" height="35" rx="14" fill="#edb57d" />
          <rect x="20" y="6" width="18" height="25" transform="rotate(-12 29 18)" rx="1" fill="#fff6cf" />
          <rect x="24" y="11" width="13" height="18" rx="1" fill="#537687" />
          <circle cx="55" cy="20" r="8" fill="#fffaef" />
          <circle cx="55" cy="20" r="5" fill="#864b33" />
        </svg>
      );
    case "rug":
      return (
        <svg viewBox="0 0 90 74" aria-hidden>
          <rect width="90" height="74" rx="3" fill="#de8273" />
          <rect x="4" y="4" width="82" height="66" rx="2" stroke="#fcd0a1" strokeWidth="2" fill="#f4a893" />
          <path d="M12 37L45 8L78 37L45 66ZM22 37L45 17L68 37L45 57Z" fill="#f4cc98" fillRule="evenodd" />
          <circle cx="45" cy="37" r="11" fill="#dd8373" />
        </svg>
      );
    case "poster":
      return <svg viewBox="0 0 64 18" aria-hidden>
        <rect width="64" height="18" rx="4" fill="#c68b61" />
        <rect x="4" y="5" width="56" height="8" rx="2" fill="#fef4da" />
      </svg>;
    case "screen":
    case "speaker":
    case "arcade":
    case "chair":
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <rect x="4" y="5" width="32" height="33" rx="7" fill="#263948" />
          <rect x="7" y="8" width="26" height="25" rx="6" fill="#6692a1" />
          <rect x="2" y="1" width="36" height="11" rx="5" fill="#3f596c" />
          <path d="M3 15V28M37 15V28" stroke="#243744" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function Furnish({ game, studio, initial, onPreview, onSave, close }: Props) {
  const [source] = useState(initial);
  const [items, setItems] = useState(source);
  const [index, select] = useState(0);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [redoStack, setRedo] = useState<Snapshot[]>([]);
  const [mode, setMode] = useState("Furniture");
  const [grid, setGrid] = useState(true);
  const snap = (n: number) => (grid ? Math.round(n * 4) / 4 : Math.round(n * 100) / 100);
  const [issue, warn] = useState("");
  const [saving, setSaving] = useState(false);
  const drag = useRef<Drag | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const selected = items[index];
  const edited = items !== source;
  useEffect(() => {
    game?.highlight(selected);
  }, [game, selected]);
  useEffect(() => {
    game?.layout(source);
  }, [game, source]);

  function apply(next: Furniture[], active: number, remember: boolean) {
    if (remember) setRedo([]);
    if (remember) setHistory((old) => [...old.slice(-29), { items, index }]);
    select(active);
    setItems(next);
    warn("");
    onPreview(next);
  }

  function cancel() {
    if (saving) return;
    if (edited) onPreview(source);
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

  function add(kind: Kind) {
    const next = emptySpot(kind, items);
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

  function replace(i: number, item: Furniture) {
    const reason = placementIssue(item, items, i);
    if (reason) return warn(reason);
    const current = items[i];
    if (current.x === item.x && current.z === item.z && current.turn === item.turn) return warn("");
    apply(
      items.map((p, j) => (i === j ? item : p)),
      i,
      !drag.current?.changed,
    );
    if (drag.current) drag.current.changed = true;
  }

  function rotate() {
    if (selected) replace(index, { ...selected, turn: (selected.turn + 1) % 4 });
  }

  const key = useEffectEvent((event: KeyboardEvent) => {
    if (saving || event.altKey || (drag.current && event.key !== "Escape")) return;
    if (event.target instanceof HTMLInputElement && event.key !== "Escape") return;
    const modifier = event.metaKey || event.ctrlKey;
    const delta = event.shiftKey ? 0.5 : 0.25;
    if (event.key === "Escape") cancel();
    else if (modifier && event.code === "KeyZ" && !event.repeat) {
      if (event.shiftKey) redo();
      else undo();
    } else if (!selected || modifier) return;
    else if (event.code === "KeyR" && !event.repeat) rotate();
    else if (["Delete", "Backspace"].includes(event.key) && !event.repeat) remove();
    else if (event.key === "ArrowUp") replace(index, { ...selected, z: selected.z - delta });
    else if (event.key === "ArrowDown") replace(index, { ...selected, z: selected.z + delta });
    else if (event.key === "ArrowLeft") replace(index, { ...selected, x: selected.x - delta });
    else if (event.key === "ArrowRight") replace(index, { ...selected, x: selected.x + delta });
    else return;
    event.stopImmediatePropagation();
    event.preventDefault();
  });

  useEffect(() => {
    board.current?.focus({ preventScroll: true });
    const listener = (event: KeyboardEvent) => key(event);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (12 * (e.clientX - rect.left)) / rect.width - 6,
      z: (10 * (e.clientY - rect.top)) / rect.height - 5,
    };
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || saving || drag.current) return;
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
    };
    select(i);
    warn("");
    if (!hit) replace(i, { ...item, x: snap(x), z: snap(z) });
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const p = drag.current;
    if (!p || p.id !== e.pointerId || saving) return;
    const { x, z } = point(e);
    replace(p.index, { ...items[p.index], x: snap(x - p.dx), z: snap(z - p.dz) });
  }

  function grab(e: PointerEvent<HTMLDivElement>) {
    if (saving || drag.current || !game) return;
    const hit = game.editorPoint(e.clientX, e.clientY);
    const active = hit && e.button === 0 ? hit.index : -1;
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
          (game.editorPoint(e.clientX, e.clientY)?.index ?? -1) >= 0 ? "move" : "grab";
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

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await onSave(items);
    } catch (error) {
      warn(error instanceof Error ? error.message : "Couldn't save this layout. Try again.");
      setSaving(false);
    }
  }

  return (
    <>
      <div
        className="mw-orbit"
        role="group"
        aria-label="3D studio editor"
        tabIndex={0}
        onPointerDown={grab}
        onPointerMove={dragView}
        onContextMenu={(e) => e.preventDefault()}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onWheel={(e) => game?.zoomEditor(e.deltaY)}
      >
        <div className="mw-glass mw-orbit-info">Drag furniture to move it · Drag empty space to rotate</div>
      </div>
      <aside
        className="mw-furnish"
        aria-label="Arrange furniture"
        aria-busy={saving}
        aria-keyshortcuts="Escape Control+Z Meta+Z"
      >
        <header>
          <div>
            <h2>Arrange furniture</h2>
            <p>{studio.name}</p>
          </div>
          <button className="mw-icon" onClick={cancel} disabled={saving} aria-label="Close without saving">
            <IconX />
          </button>
        </header>

        <div className="mw-tabs">
          {["Furniture", "In room", "Floor plan", "Layouts"].map((tab) => (
            <button key={tab} aria-pressed={mode === tab} onClick={() => setMode(tab)}>
              {tab}
            </button>
          ))}
        </div>
        <div className="mw-furnish-content">
          {mode === "Layouts" && (
            <div className="mw-layouts">
              {layouts.map(({ name, pieces }) => (
                <button
                  key={name}
                  aria-pressed={items === pieces}
                  disabled={saving}
                  onClick={() => {
                    if (items !== pieces) apply(pieces, 0, true);
                  }}
                >
                  <span className="mw-mini-plan" aria-hidden>
                    {pieces.map((piece, i) => (
                      <span key={i} data-kind={piece.kind} style={position(piece)}>
                        <PlanIcon kind={piece.kind} />
                      </span>
                    ))}
                  </span>
                  {name}
                </button>
              ))}
            </div>
          )}
          {mode === "In room" && (
            <div className="mw-inventory">
              {items.map((piece, i) => (
                <button className="mw-row" key={i} aria-pressed={i === index} onClick={() => select(i)}>
                  <PlanIcon kind={piece.kind} />
                  <span>{labels[piece.kind]}</span>
                  <small>{i + 1}</small>
                </button>
              ))}
              {!items.length && <p>Add a piece from Furniture to begin.</p>}
            </div>
          )}
          <div className="mw-floor-frame" hidden={mode !== "Floor plan"}>
            <div
              className="mw-floor"
              role="group"
              aria-label="Studio floor plan"
              aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight R Delete"
              tabIndex={0}
              ref={board}
              onPointerDown={start}
              onPointerMove={move}
              onPointerCancel={() => {
                drag.current = null;
              }}
              onLostPointerCapture={() => {
                drag.current = null;
              }}
            >
              <div className="mw-entry" aria-hidden />
              {items.map((item, i) => {
                return (
                  <button
                    key={i}
                    data-piece={i}
                    data-kind={item.kind}
                    disabled={saving}
                    aria-label={labels[item.kind] + " " + (i + 1)}
                    aria-pressed={i === index}
                    onClick={() => {
                      select(i);
                      warn("");
                    }}
                    style={position(item)}
                  >
                    <PlanIcon kind={item.kind} />
                  </button>
                );
              })}
            </div>
          </div>

          {mode === "Furniture" && (
            <FurnitureCatalog color={studio.color} add={add} disabled={saving || items.length >= 24} />
          )}
        </div>
        <label className="mw-grid-choice">
          <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Snap to grid
        </label>
        <fieldset disabled={saving || !selected} className="mw-furnish-tools">
          <button
            aria-label="Previous piece"
            onClick={() => {
              select((index + items.length - 1) % items.length);
              warn("");
            }}
          >
            <IconChevronLeft size={16} />
          </button>
          <strong aria-live="polite">{selected ? labels[selected.kind] : "Empty"}</strong>
          <button
            aria-label="Next piece"
            onClick={() => {
              select((index + 1) % items.length);
              warn("");
            }}
          >
            <IconChevronRight size={16} />
          </button>
          <button title="Rotate (R)" onClick={rotate}>
            <IconRotateClockwise size={17} />
            Rotate
          </button>
          <button title="Remove (Delete)" aria-label="Remove piece" onClick={remove}>
            <IconTrash size={17} />
          </button>
        </fieldset>

        {issue ? (
          <p role="alert">{issue}</p>
        ) : (
          <p>
            {items.length} / 24 ·{" "}
            {items.length === 0 ? (
              "Choose a piece to add it."
            ) : items.length === 24 ? (
              "Remove a piece to add another."
            ) : (
              <>
                <span className="mw-desktop">Drag or use arrow keys to move. R rotates.</span>
                <span className="mw-mobile">Drag a piece or tap the floor to move it.</span>
              </>
            )}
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
          <button className="mw-icon" aria-label="Redo" disabled={saving || !redoStack.length} onClick={redo}>
            <IconArrowForwardUp size={18} />
          </button>
          <button className="mw-secondary" disabled={saving || !edited} onClick={() => apply(source, 0, true)}>
            Reset
          </button>
          <button className="mw-primary" disabled={saving || !edited} onClick={save}>
            {saving ? "Saving…" : "Save layout"}
          </button>
        </footer>
      </aside>
    </>
  );
}
