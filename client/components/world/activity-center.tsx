import { useEffect, useState } from "react";
import {
  IconArrowUpRight,
  IconCar,
  IconCards,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCircles,
  IconFish,
  IconHelicopter,
  IconKeyboard,
  IconPlane,
  IconPlaneTilt,
  IconRipple,
  IconSkateboard,
  IconSpeedboat,
  IconStar,
  IconStarFilled,
  IconTrophy,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { displayTime, souvenirs, starStart } from "@/lib/world/activities";
import { challenges, completed, today, type Challenge } from "@/lib/world/challenges";
import { airport, helicopterStart, surfStart } from "@/lib/world/geography";
import { spawn } from "@/lib/world/layout";
import type { Progress } from "@/lib/world/progress";
import { ActivityRecords } from "./activity-records";
import { launchStunts } from "./controls";
import { CatchLog } from "./fishing";
import { FourInARow, Pairs } from "./table-games";
import { TypingRace } from "./typing-race";
import "@/styles/world-activities.css";
import "@/styles/world-arcade.css";

const activities = {
  drive: { name: "Coastal circuit", icon: IconCar, hint: "Drive through 13 gates" },
  boat: { name: "Harbour circuit", icon: IconSpeedboat, hint: "Race through 11 gates" },
  flight: { name: "Air circuit", icon: IconPlaneTilt, hint: "Fly through 9 rings" },
  stunt: { name: "Stunt park", icon: IconSkateboard, hint: "Land a jump on wheels" },
  jumps: { name: "Car jumps", icon: IconCar, hint: "Roll off the ramps" },
  surf: { name: "Surf beach", icon: IconRipple, hint: "Surf the waves" },
  fish: { name: "Pier fishing", icon: IconFish, hint: "Catch a fish" },
  airport: { name: "Marcel Airport", icon: IconPlane, hint: "Visit the terminal" },
  heli: { name: "Helicopter", icon: IconHelicopter, hint: "Fly from the helipad" },
  sprint: { name: "Typing race", icon: IconKeyboard, hint: "Finish the passage" },
  four: { name: "Four in a row", icon: IconCircles, hint: "Finish a board game" },
  pairs: { name: "Memory pairs", icon: IconCards, hint: "Find all six pairs" },
};

type Activity = keyof typeof activities;
type Props = { w: WorldState };
type Play = (activity: Activity) => void;
type Arcade = "sprint" | "four" | "pairs";

const catalogue = [
  { name: "Time trials", ids: ["drive", "boat", "flight"] },
  { name: "Arcade", ids: ["sprint", "four", "pairs"] },
  { name: "Around the island", ids: ["fish", "surf", "stunt", "airport", "heli", "jumps"] },
] as const;

function description(id: Activity, p: Progress) {
  if (id === "drive" && p.best) return "Best lap · " + displayTime(p.best);
  if (id === "boat" && p.boatBest) return "Best lap · " + displayTime(p.boatBest);
  if (id === "flight" && p.flightBest) return "Best flight · " + displayTime(p.flightBest);
  if (id === "stunt" && p.stuntBest) return "Best trick · " + p.stuntBest;
  if (id === "fish" && p.fish) return p.fish + " caught";
  if (id === "sprint" && p.wpm) return "Best · " + p.wpm + " WPM";
  if (id === "four") return "Solo or two players";
  return activities[id].hint;
}

function Catalogue({ w, play }: Props & { play: Play }) {
  return catalogue.map(({ name, ids }) => (
    <section className="mw-game-group" key={name}>
      <h3>{name}</h3>
      <div>
        {ids.map((id) => {
          const { name: label, icon: Icon } = activities[id];
          return (
            <button key={id} onClick={() => play(id)}>
              <span>
                <Icon size={21} />
              </span>
              <b>{label}</b>
              <small>{description(id, w.progress)}</small>
            </button>
          );
        })}
      </div>
    </section>
  ));
}

function Today({ w, play }: Props & { play: Play }) {
  const [day, setDay] = useState(today);
  const done = completed(w.me?.id ?? "guest", day);
  const schedule = challenges(day);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDay(today()), Math.max(1, (day + 1) * 86400000 - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [day]);

  return (
    <section className="mw-day">
      <div className="mw-day-hero">
        <IconTrophy size={34} />
        <div>
          <b>{done.length === schedule.length ? "All challenges complete" : "Daily challenges"}</b>
          <small>New challenges at 00:00 UTC</small>
        </div>
        <strong>
          {done.length} / {schedule.length}
        </strong>
      </div>
      {schedule.map((game: Challenge) => {
        const { name, hint, icon: Icon } = activities[game];
        const clear = done.includes(game);
        return (
          <button key={game} className="mw-row" onClick={() => play(game)}>
            <Icon />
            <span>
              {hint}
              <small>{name}</small>
            </span>
            {clear ? (
              <b>
                <IconCheck /> Done
              </b>
            ) : (
              <IconChevronRight />
            )}
          </button>
        );
      })}
      <p>Daily progress is saved on this device. You can replay any challenge.</p>
    </section>
  );
}

function Collection({ w }: Props) {
  const { collected, fish } = w.progress;
  return (
    <section className="mw-collection">
      <h3>
        City stars · {collected.length} of {souvenirs.length}
      </h3>
      <p>Choose a star to travel nearby. Move through the gold ring to collect it.</p>
      <div className="mw-stars">
        {souvenirs.map((s, i) => {
          const earned = collected.includes(i);
          return (
            <button
              key={s.name}
              onClick={() => {
                const start = starStart(s, w.runtime()?.motion.obstacles ?? []);
                w.go({ ...start, district: w.hud.pose.district });
                w.toast(earned ? s.name : "Head forward to collect the star");
              }}
            >
              {earned ? <IconStarFilled size={16} aria-label="Collected" /> : <IconStar size={16} />}
              {s.name}
              <IconArrowUpRight size={14} />
            </button>
          );
        })}
      </div>
      <h3>Catch log · {fish} caught</h3>
      <CatchLog fish={fish} />
    </section>
  );
}

const sections = ["Explore", "Today", "Collection", "Records"] as const;

export function Activities({ w }: Props) {
  const [tab, setTab] = useState<(typeof sections)[number]>(
    w.panel === "collection" ? "Collection" : "Explore",
  );
  const [game, setGame] = useState<Arcade | null>(null);

  function play(id: Activity) {
    const district = w.hud.pose.district;
    switch (id) {
      case "drive":
      case "boat":
      case "flight":
        w.runtime()?.startRace(id === "boat" ? "boat" : id === "flight");
        w.close();
        return;
      case "stunt":
      case "jumps":
        return launchStunts(w, id === "stunt" ? "skate" : "car");
      case "surf":
        w.go({ ...surfStart, district });
        w.toast("Jump off a wave and jump again to flip");
        return;
      case "heli":
        w.go({ ...helicopterStart, district });
        w.toast(matchMedia("(pointer: coarse)").matches ? "Hold ↑ to lift off" : "Hold Q to lift off");
        return;
      case "airport":
        return w.go({ ...spawn, ...airport, district });
      case "fish":
        w.go({ ...spawn, district, mode: "boat", x: 0, z: 76, yaw: Math.PI / 2 });
        w.setPanel("fish");
        return;
      case "sprint":
      case "four":
      case "pairs":
        return setGame(id);
    }
  }

  if (game)
    return (
      <div className="mw-arcade">
        <button className="mw-arcade-back" onClick={() => setGame(null)}>
          <IconChevronLeft size={18} />
          {tab}
        </button>
        {game !== "sprint" && <h3>{activities[game].name}</h3>}
        {game === "sprint" ? <TypingRace w={w} /> : game === "four" ? <FourInARow w={w} /> : <Pairs w={w} />}
      </div>
    );

  return (
    <div className="mw-activities">
      <div className="mw-tabs" role="group" aria-label="Activities">
        {sections.map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>
      {tab === "Explore" && <Catalogue w={w} play={play} />}
      {tab === "Today" && <Today w={w} play={play} />}
      {tab === "Collection" && <Collection w={w} />}
      {tab === "Records" && <ActivityRecords w={w} />}
    </div>
  );
}
