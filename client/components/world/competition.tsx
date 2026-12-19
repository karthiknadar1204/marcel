import { useEffect, useState } from "react";
import {
  IconArrowUpRight,
  IconChevronUp,
  IconClock,
  IconMapPin,
  IconPlaneTilt,
  IconPlus,
  IconTrophy,
  IconBuildingBank,
  IconChartBar,
  IconCheck,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { boardEntrance, hallEntrance } from "@/lib/world/awards";
import { spawn } from "@/lib/world/layout";
import type { Studio } from "@/lib/world/types";
import { areaForSlot, categoryName, weekLabel, capacity } from "@/lib/world/weekly";
import { StudioIcon } from "./studio-icon";
import { ActivityRecords } from "./activity-records";
import "@/styles/world-competition.css";

type Props = { w: WorldState };

export function Upvote({ w, studio, compact }: { w: WorldState; studio: Studio; compact?: boolean }) {
  if (!w.week || studio.status !== "active") return null;
  const busy = w.voting === studio.slug;
  return (
    <button
      className={"mw-upvote" + (compact ? " is-compact" : "")}
      type="button"
      aria-label={(studio.voted ? "Upvoted " : "Upvote ") + studio.name}
      title={studio.voted ? "You voted for this project this week" : "One vote per project each week"}
      aria-pressed={!!studio.voted}
      disabled={!!w.voting || !!studio.voted}
      aria-busy={busy}
      onClick={() => void w.vote(studio)}
    >
      {studio.voted ? <IconCheck size={16} /> : <IconChevronUp size={16} stroke={2.5} />}
      {!compact && (studio.voted ? "Upvoted" : "Upvote")} <strong>{studio.votes ?? 0}</strong>
    </button>
  );
}

function WeekClock({ end }: { end: string }) {
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.ceil((Date.parse(end) - clock) / 60000);
  const hours = Math.floor(minutes / 60);
  const left =
    hours >= 24 ? Math.floor(hours / 24) + "d " + (hours % 24) + "h" : hours + "h " + (minutes % 60) + "m";
  return (
    <span className="mw-week-clock" title={new Date(end).toLocaleString()}>
      <IconClock size={14} />
      {minutes <= 0 ? "Refreshing" : left + " left"}
    </span>
  );
}

function ThisWeek({ w }: Props) {
  const { week, rankings } = w;
  const leader = rankings[0]?.votes ? rankings[0] : null;
  const [all, setAll] = useState(false);
  const remaining = capacity - rankings.length;
  return (
    <>
      <div className="mw-week-header">
        <div className="mw-week-label">
          <span>{week ? weekLabel(week.startsAt) : "Weekly competition"}</span>
          {week && <WeekClock end={week.endsAt} />}
        </div>
        {leader ? (
          <button className="mw-first" onClick={() => (w.failed ? w.openStudio(leader) : w.visit(leader))}>
            <StudioIcon studio={leader} />
            <span>
              <small>Leading this week</small>
              <b>{leader.name}</b>
            </span>
            <IconArrowUpRight size={20} />
          </button>
        ) : (
          <div className="mw-first">
            <IconPlaneTilt size={42} stroke={1.6} />
            <span>
              <b>
                {!week
                  ? "Standings unavailable"
                  : rankings.length
                    ? "Cast the first vote"
                    : "The sky is open"}
              </b>
              <small>
                {!week ? "Reconnect to see this week’s projects." : "The leader flies above Fountain Square."}
              </small>
            </span>
          </div>
        )}
        {week && (
          <div className="mw-week-count">
            <span>
              <strong>{rankings.length}</strong> / {capacity} studios
            </span>
            <span>
              {week.queued
                ? week.queued + " queued"
                : remaining + (remaining === 1 ? " open plot" : " open plots")}
            </span>
          </div>
        )}
      </div>
      <div className="mw-week-actions">
        <button className="mw-primary" disabled={!week} onClick={() => w.designAt(null)}>
          <IconPlus size={16} />
          {remaining ? "Add project" : "Join queue"}
        </button>
        {!w.failed && (
          <button className="mw-secondary" onClick={() => w.go({ ...spawn, ...boardEntrance })}>
            <IconMapPin size={16} />
            Visit board
          </button>
        )}
      </div>
      {rankings.length > 0 && (
        <section className="mw-standings">
          <h3>{all ? "All projects" : "Top 10"}</h3>
          {rankings.slice(0, all ? capacity : 10).map((s) => (
            <div key={s.slug} className="mw-entrant">
              <button className="mw-row" onClick={() => w.openStudio(s)}>
                <span className="mw-place-number">{s.rank ?? "–"}</span>
                <StudioIcon studio={s} />
                <span>
                  {s.name}
                  <small>{areaForSlot(s.slot)?.name}</small>
                </span>
              </button>
              <Upvote w={w} studio={s} compact />
            </div>
          ))}
          {rankings.length > 10 && (
            <button className="mw-expand" onClick={() => setAll(!all)}>
              {all ? "Show top 10" : "See all " + rankings.length + " projects"}
            </button>
          )}
        </section>
      )}
      <p className="mw-week-info">
        One upvote per project each week. Ties go to the project that reached the total first. The lineup
        resets Monday at 00:00 UTC. Queued projects take open plots in order.
      </p>
    </>
  );
}

function Hall({ w }: Props) {
  return (
    <>
      <div className="mw-hall-header">
        <span className="mw-trophy">
          <IconTrophy size={32} stroke={1.6} />
        </span>
        <div>
          <b>Weekly champions</b>
          <small>
            {w.winners.length
              ? w.winners.length + (w.winners.length === 1 ? " winning week" : " winning weeks")
              : "Winners are crowned every Monday."}
          </small>
        </div>
      </div>
      {!w.failed && (
        <button className="mw-secondary mw-hall-link" onClick={() => w.go({ ...spawn, ...hallEntrance })}>
          <IconMapPin size={16} />
          Visit Hall of Fame
        </button>
      )}
      {!w.archives?.length && (
        <p>
          {w.week
            ? "The first winning studio will appear here when voting closes. A project needs at least one vote to win."
            : "Reconnect to view archived results."}
        </p>
      )}
      {w.archives?.map(({ startsAt, standings }) => {
        const first = standings.find((entry) => entry.rank === 1);
        return (
          <section key={startsAt} className="mw-week-archive">
            <h3>{weekLabel(startsAt)}</h3>
            {first?.votes ? (
              <a className="mw-row" href={first.url} target="_blank" rel="noopener noreferrer">
                <StudioIcon studio={first} />
                <span>
                  {first.name}
                  <small>
                    {categoryName(first.category)} · {first.votes} {first.votes === 1 ? "vote" : "votes"}
                  </small>
                </span>
                <IconArrowUpRight />
              </a>
            ) : (
              <p>No votes this week.</p>
            )}
            {standings.length > 0 && (
              <details>
                <summary>Final standings · {standings.length}</summary>
                {standings.map((row) => (
                  <a
                    key={row.slug}
                    className="mw-row"
                    href={row.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="mw-place-number">{row.rank}</span>
                    <span>{row.name}</span>
                    <b>{row.votes} ↑</b>
                  </a>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}

export function Competition({ w }: Props) {
  const [records, setRecords] = useState(false);
  return (
    <div className="mw-competition">
      <div className="mw-tabs">
        <button
          aria-pressed={!records && w.panel === "leaderboard"}
          onClick={() => {
            setRecords(false);
            w.setPanel("leaderboard");
          }}
        >
          <IconChartBar size={16} />
          Leaderboard
        </button>
        <button
          aria-pressed={!records && w.panel === "hall"}
          onClick={() => {
            setRecords(false);
            w.setPanel("hall");
          }}
        >
          <IconBuildingBank size={16} />
          Hall of Fame
        </button>
        <button aria-pressed={records} onClick={() => setRecords(true)}>
          <IconTrophy size={16} />
          Records
        </button>
      </div>
      {records ? <ActivityRecords w={w} /> : w.panel === "hall" ? <Hall w={w} /> : <ThisWeek w={w} />}
    </div>
  );
}
