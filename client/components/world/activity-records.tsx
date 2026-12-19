import { useState } from "react";
import { IconMedal, IconRefresh, IconTrophy } from "@tabler/icons-react";
import useSWR from "swr";
import { z } from "zod";
import type { WorldState } from "@/hooks/use-world";
import { displayTime } from "@/lib/world/activities";

const metrics = [
  { key: "best", label: "Coastal", title: "Fastest coastal lap", format: displayTime },
  { key: "boatBest", label: "Harbour", title: "Fastest harbour lap", format: displayTime },
  { key: "flightBest", label: "Flight", title: "Fastest air circuit", format: displayTime },
  { key: "wpm", label: "Typing", title: "Typing speed", format: (n: number) => n + " WPM" },
  { key: "stuntBest", label: "Stunts", title: "Best trick", format: String },
  { key: "fish", label: "Fishing", title: "Total catch", format: (n: number) => n + " fish" },
] as const;
const schema = z.object({ records: z.array(z.object({ name: z.string(), value: z.number().positive() })) });

async function fetchRecords(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Unable to load records.");
  return schema.parse(await response.json()).records;
}

export function ActivityRecords({ w }: { w: WorldState }) {
  const [metric, setMetric] = useState<(typeof metrics)[number]>(metrics[0]);
  const { data, isValidating, error, mutate } = useSWR(
    "/api/world/records?metric=" + metric.key,
    fetchRecords,
    {
      shouldRetryOnError: false,
      refreshInterval: 60000,
    },
  );
  const value = w.progress[metric.key];
  return (
    <section className="mw-records">
      <div className="mw-record-options" role="group" aria-label="Record type">
        {metrics.map((item) => (
          <button key={item.key} aria-pressed={item.key === metric.key} onClick={() => setMetric(item)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="mw-record-personal">
        <IconMedal size={32} />
        <div>
          <b>{metric.title}</b>
          <small>Personal record</small>
        </div>
        <strong>{value ? metric.format(value) : "—"}</strong>
      </div>
      <div className="mw-record-head">
        <b>
          <IconTrophy size={18} /> Top 10
        </b>
        <button
          className="mw-icon"
          aria-label="Refresh records"
          onClick={() => void mutate()}
          disabled={isValidating}
        >
          <IconRefresh />
        </button>
      </div>
      {error && <p role="status">Records unavailable. Refresh to try again.</p>}
      {!data && !error && <p role="status">Loading records…</p>}
      {data?.length === 0 && <p>No shared records for this activity yet.</p>}
      <ol>
        {data?.map(({ name, value }, index) => (
          <li key={index}>
            <span>{index + 1}</span>
            <span>{name}</span>
            <b>{metric.format(value)}</b>
          </li>
        ))}
      </ol>
      <p>
        Personal bests from signed-in players.{" "}
        {!w.me
          ? "Sign in and opt in through your avatar settings to join."
          : w.progress.profile.shareRecords
            ? "Sharing enabled."
            : "Share your records in your avatar settings."}
      </p>
      <div className="mw-record-actions">
        <button className="mw-secondary" onClick={() => w.setPanel(w.me ? "avatar" : "menu")}>
          {w.me ? "Avatar settings" : "Sign-in options"}
        </button>
        {w.panel !== "games" && w.panel !== "collection" && (
          <button className="mw-primary" onClick={() => w.setPanel("games")}>
            Activities
          </button>
        )}
      </div>
    </section>
  );
}
