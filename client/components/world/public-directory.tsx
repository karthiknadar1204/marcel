"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { IconArrowRight, IconBookmark, IconBookmarkFilled } from "@tabler/icons-react";
import { directory, directoryData } from "@/lib/world/directory";
import { localProgress, restore, saveRemote, visitorId } from "@/lib/world/progress";
import type { World } from "@/lib/world/types";
import { Discovery } from "./discovery";
import { useDiscovery, useSharedSaves } from "./use-discovery";

function readPlayer(me: World["me"]) {
  const local = localProgress(me?.id ?? "guest");
  return restore(me, me ? null : local, me ? local : null, visitorId());
}

function PublicProjects({ world, target }: { world: World; target: string }) {
  const search = useDiscovery(target);
  const { setCard } = search;
  const studios = useMemo(() => directory(world.studios, null), [world]);
  const [saved, setSaved] = useState(() => readPlayer(world.me).saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useSharedSaves(world.me?.id ?? "guest", saved, next => setSaved(next.saved));

  useEffect(() => {
    function sync() {
      setCard(location.pathname.split("/")[3] ?? "");
    }
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [setCard]);

  function navigate(slug: string, opening: boolean) {
    const path = slug ? "/world/discover/" + encodeURIComponent(slug) : "/world/discover";
    if (opening) history.pushState(null, "", path);
    else history.replaceState(null, "", path);
    setError("");
  }

  async function bookmark(slug: string) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const me = world.me ? (await directoryData()).me : null;
      if (me?.id !== world.me?.id) {
        setError("Your account changed. Refresh to see your saved projects.");
        return;
      }
      const player = readPlayer(me);
      const remove = saved.includes(slug);
      const next = remove ? player.saved.filter(value => value !== slug) : [...new Set([...player.saved, slug])];
      if (next.length > 512) {
        setError("Remove a saved project to make room for another.");
        return;
      }
      const id = me?.id ?? "guest";
      const save = saveRemote(id, player);
      const ok = await save({ ...player, saved: next }, !!me, false);
      if (!ok) {
        setError("Couldn’t sync saved projects. Refresh to check your list.");
        setSaved(readPlayer(me).saved);
        return;
      }
      setSaved(next);
      if (remove && search.filter === "Saved") {
        setCard("");
        navigate("", false);
      }
    } catch {
      setError("Couldn’t save this change. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    {error && <p role="alert">{error}</p>}
    <Discovery studios={studios} saved={saved} search={search} navigate={navigate}
      controls={studio => <button className="mw-icon" disabled={saving}
        title={world.me ? "Saved projects" : "Saved on this browser"}
        aria-label={saved.includes(studio.slug) ? "Unsave project" : "Save project"}
        onClick={() => void bookmark(studio.slug)}>
        {saved.includes(studio.slug) ? <IconBookmarkFilled/> : <IconBookmark/>}
      </button>}/>
  </>;
}

export function PublicDirectory({ target }: { target: string }) {
  const [world, setWorld] = useState<World>();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let active = true;
    directoryData().then(data => {
      if (active) setWorld(data);
    }).catch(() => { if (active) setOffline(true); });
    return () => { active = false; };
  }, []);
  return <main className="mw mw-public">
    <div>
      <header><Link href="/world"><span className="marcel-mark"/> Marcel World</Link><Link href="/world" className="mw-primary">Explore city <IconArrowRight size={18}/></Link></header>
      <h1>Project directory</h1>
      {world ? <PublicProjects world={world} target={target}/> : offline ?
        <p role="alert">Directory unavailable. <button className="mw-discovery-link" onClick={() => location.reload()}>Retry</button></p> : <p role="status">Loading studios…</p>}
    </div>
  </main>;
}
