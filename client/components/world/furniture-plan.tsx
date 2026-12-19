import { footprint } from "@/lib/world/interior/furniture";
import type { Furniture } from "@/lib/world/types";

type Kind = Furniture["kind"];

export const labels = {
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

export function position(item: Furniture) {
  const { w, d } = footprint({ ...item, turn: 0 });
  return {
    left: ((item.x + 6 - w / 2) / 12) * 100 + "%",
    top: (item.z + 5 - d / 2) * 10 + "%",
    width: (w / 12) * 100 + "%",
    height: d * 10 + "%",
    rotate: item.turn * 90 + "deg",
  };
}

export function PlanIcon({ kind }: { kind: Kind }) {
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
            <rect
              key={c}
              x={7 + i * 12}
              y={i % 2 ? 10 : 6}
              width="10"
              height={i % 2 ? 16 : 20}
              rx="1"
              fill={c}
            />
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
      return (
        <svg viewBox="0 0 64 18" aria-hidden>
          <rect width="64" height="18" rx="4" fill="#c68b61" />
          <rect x="4" y="5" width="56" height="8" rx="2" fill="#fef4da" />
        </svg>
      );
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
