import { memo, useId } from "react";
import {
  IconAnchor,
  IconBolt,
  IconBuildingBank,
  IconTrophy,
  IconBuildingSkyscraper,
  IconCactus,
  IconMapPin,
  IconPlane,
  IconSailboat,
  IconTrees,
  IconUmbrella,
  IconWind,
  IconBeach,
  IconHelicopter,
  IconSkateboarding,
  IconCoffee,
  IconMusic,
  IconPalette,
  IconDeviceGamepad2,
  IconTower,
} from "@tabler/icons-react";
import { places } from "@/lib/world/activities";
import {
  alpine,
  bridges,
  desert,
  downtown,
  highways,
  marina,
  northwest,
  regions,
  southwest,
} from "@/lib/world/region";
import type { Obstacle } from "@/lib/world/types";

export const mapWidth = 1080;
export type Place = (typeof places)[number];

const markers = new Map([
  [downtown.name, { short: "City", icon: IconBuildingSkyscraper, color: "#48598e" }],
  [alpine.name, { short: "Pines", icon: IconTrees, color: "#12654c" }],
  [desert.name, { short: "Canyon", icon: IconCactus, color: "#a14c24" }],
  [marina.name, { short: "Keys", icon: IconUmbrella, color: "#ae4559" }],
  [northwest.name, { short: "Wind Pt.", icon: IconWind, color: "#356980" }],
  [southwest.name, { short: "Sail", icon: IconSailboat, color: "#25689b" }],
  ["Fountain Square", { short: "Port", icon: IconAnchor, color: "#123d52" }],
  ["Marcel Airport", { short: "Airport", icon: IconPlane, color: "#3360b8" }],
]);

const icons: Record<string, typeof IconMapPin> = {
  Runway: IconPlane,
  Helipad: IconHelicopter,
  "Stunt park": IconSkateboarding,
  "North Arcade": IconDeviceGamepad2,
  "Vinyl Club": IconMusic,
  Atelier: IconPalette,
  "Marcel Café": IconCoffee,
  Lighthouse: IconTower,
  "West Gardens": IconTrees,
  "Neon District": IconBolt,
  "Creative Quarter": IconPalette,
  "Arcade District": IconDeviceGamepad2,
  "Hall of Fame": IconBuildingBank,
  Leaderboard: IconTrophy,
  "Fishing Pier": IconAnchor,
  Harbour: IconAnchor,
  "Sunset Beach": IconBeach,
  "Surf beach": IconBeach,
  "East Park": IconTrees,
};

export function PlaceIcon({ name }: { name: string }) {
  const marker = markers.get(name);
  const Icon = marker?.icon ?? icons[name] ?? IconMapPin;
  return (
    <span className="mw-tile" style={{ backgroundColor: marker?.color ?? "#29777e" }}>
      <Icon />
    </span>
  );
}

export function project(value: number) {
  return 50 + (value * 100) / mapWidth + "%";
}

export function TravelPins({ travel, focus }: { travel: (place: Place) => void; focus: string }) {
  return places.map((place) => {
    const marker = markers.get(place.name);
    if (!marker) return null;
    const Icon = marker.icon;
    return (
      <button
        key={place.name}
        aria-label={"Travel to " + place.name}
        title={"Travel to " + place.name}
        className="mw-travel"
        data-lit={focus === place.name}
        data-spot={marker.short}
        style={{ left: project(place.x), top: project(place.z) }}
        onClick={() => travel(place)}
      >
        <span>{marker.short}</span>
        <Icon style={{ backgroundColor: marker.color }} size={32} />
      </button>
    );
  });
}

const route = (road: Obstacle) =>
  road.w > road.d
    ? "M" + (road.x - road.w / 2) + " " + road.z + "h" + road.w
    : "M" + road.x + " " + (road.z - road.d / 2) + "v" + road.d;

const roads = highways.map(route).join("");
const spans = bridges.map(route).join("");
const blocks = [-441, -397, -366, -311, -275, -213]
  .flatMap((x) => [-139, -85, -56, -8, 15, 56, 77, 123].map((z) => "M" + (x - 9) + " " + (z - 9) + "h18v18h-18Z"))
  .join("");

export const RegionalMap = memo(function RegionalMap({ overview }: { overview: boolean }) {
  const water = useId();
  return (
    <g>
      <defs>
        <pattern id={water} width="116" height="116" patternUnits="userSpaceOnUse">
          <path d="M0 116V0H116" stroke="#e5fbff" strokeOpacity=".18" strokeWidth="2" fill="none" />
          <path
            d="M30 48q5 6 10 0q5 6 10 0M88 93q5 6 10 0"
            stroke="white"
            strokeOpacity=".28"
            strokeWidth="2"
            fill="none"
          />
        </pattern>
      </defs>
      <rect x="-900" y="-900" width="1800" height="1800" fill="#65bbd0" />
      <rect x="-900" y="-900" width="1800" height="1800" fill={"url(#" + water + ")"} />
      {regions.map((r) => (
        <g key={r.name} transform={"translate(" + (r.x - r.w / 2) + " " + (r.z - r.d / 2) + ")"}>
          <rect width={r.w} height={r.d} rx="20" stroke="#84d1d6" strokeWidth="38" />
          <rect width={r.w} height={r.d} rx="14" stroke="#a6e1dc" strokeWidth="22" />
          <rect width={r.w} height={r.d} rx="11" fill={r.color} stroke="#ffebbe" strokeWidth="8" />
        </g>
      ))}
      <g fill="none" stroke="#fffa" strokeWidth="2.6" strokeLinecap="round">
        <path d="M-472 -88v-36m0 -9v-9 M-128 -472h62m11 0h12 M18 443h53m13 0h22" />
        <path d="M472 -116v88m0 17v12 M-121 -211h21m12 0h70 M-214 329v23 M472 188v34" />
      </g>
      <path d={blocks} fill="#8395a6" />
      <path d="M-375 -8h18M-284 56h18M-284 -8h18M-375 56h18" stroke="#68a77c" strokeWidth="18" />
      <rect x="-320" y="-65" width="18" height="18" rx="2" fill="#bf856e" />
      <g fill="#498963">
        {[-194, -109, -55, 61, 148, 185].map((x, i) => (
          <path
            key={x}
            transform={"translate(" + x + " " + (-395 + (i % 3) * 50) + ")"}
            d="M-15 0L0 -33L15 0H6L22 15H-22L-6 0Z"
          />
        ))}
      </g>
      <g fill="#c87b45" stroke="#efb27a" strokeWidth="5">
        <path d="M293 -330l37 -16 17 5 -6 55 -40 35Z M400 -218l39 -23 9 67 -31 52 -22 -44Z M330 43l16 -60 8 93 -13 22Z" />
        <path d="M400 180l39 -18 11 40 -24 52 -31 -16Z M298 239l42 -20 8 63 -33 11Z" />
      </g>
      <path d="M-183 255H-99V302H-183ZM-85 332H29V368H-85ZM126 345H180V411H126Z" fill="#96bf7c" />
      <path d="M-114 425V451M-75 425V451M-36 425V451" stroke="#a27a54" strokeWidth="7" />
      <path fill="#5a9a71" d="M-162 269h74v10h-74ZM115 373h46v9h-46Z" />
      <path stroke="#c8995e" strokeWidth="12" strokeDasharray="16 6" d="M-94 294H66M-101 398H66M121 308H179" />
      <g fill="#f9ffff">
        {[
          [231, 148],
          [-247, 220],
          [87, -164],
          [-112, 120],
        ].map(([x, z]) => (
          <path
            key={x}
            transform={"translate(" + x + " " + z + ")"}
            d="M-9 1H-1V-13ZM1 -9V1H8ZM-10 3H10L7 7H-7Z"
          />
        ))}
      </g>
      <g fill="none" strokeLinejoin="round">
        <path d={spans} stroke="#428ca1" strokeWidth="21" />
        <path d={roads} stroke="#656e72" strokeOpacity=".29" strokeWidth="16" />
        <path d={roads} stroke="#fffcf1" strokeWidth="12" />
        {!overview && <path d={roads} stroke="#d6b372" strokeDasharray="6 5" strokeWidth="1.4" />}
      </g>
    </g>
  );
});
