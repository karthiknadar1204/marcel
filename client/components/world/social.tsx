import type { WorldState } from "@/hooks/use-world";
import { isPreview } from "@/lib/world/directory";
import { reactions } from "@/lib/world/reactions";
import { locationName } from "@/lib/world/activities";

export function QuickReactions({ w }: { w: WorldState }) {
  return (
    <div className="mw-quick" role="group" aria-label="Reactions">
      {reactions.map(([symbol, label]) => (
        <button key={symbol} aria-label={label} title={label} disabled={!w.online}
          onClick={() => { if (w.send(symbol) && w.panel === "gestures") w.close(); }}>{symbol}</button>
      ))}
    </div>
  );
}

export function People({ w }: { w: WorldState }) {
  const player = w.hud.pose;
  return <>
    <p>{player.room ? "In this studio" : "Around the city"} · {w.online ? "Live" : "Reconnecting"}</p>
    <div className="mw-row"><span>{w.progress.profile.name}</span><small>You</small></div>
    {w.people.map(({ id, pose, profile }) => (
      <div key={id} className="mw-row">
        <i className="mw-player-dot" style={{backgroundColor:profile.color}}/>
        <span>{profile.name}<small>{player.room ? "In this studio" : locationName(pose)} · {pose.emote || pose.mode}</small></span>
        <button className="mw-secondary" onClick={() => w.mute(id)}>{w.mutedPlayers.has(id) ? "Unmute" : "Mute"}</button>
        <button className="mw-secondary" onClick={() => {
          const x = pose.x + (pose.x > 0 ? -1 : 1);
          w.go({ ...pose, x, speed: 0, emote: "" });
        }}>Join</button>
      </div>
    ))}
    {!w.people.length && <p>Share this place to meet another builder here.</p>}
    <button className="mw-row" onClick={async () => {
      const room = player.room && w.studios.find(s => s.slug === player.room && !isPreview(s));
      const url = location.origin + "/world" + (room ? "/" + room.slug + "?enter=1" : "");
      try { await navigator.clipboard.writeText(url); w.toast("Invitation link copied"); }
      catch { w.toast(url); }
    }}>{player.room && player.room !== "private-draft" ? "Copy studio invitation" : "Copy city invitation"}</button>
    <button className="mw-row" onClick={() => w.setPanel("chat")}>Open chat</button>
  </>;
}
