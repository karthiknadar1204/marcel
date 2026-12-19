import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useDiscovery, useSharedSaves } from "@/components/world/use-discovery";
import { createAudio } from "@/lib/world/audio";
import { displayTime, souvenirs } from "@/lib/world/activities";
import { isPick, personalDirectory, directoryData, updateStudio } from "@/lib/world/directory";
import { createGame, initialHud, type Game } from "@/lib/world/engine";
import { arrival, landmarks, lots, spawn } from "@/lib/world/layout";
import { hallWinners, standings } from "@/lib/world/weekly";
import { connectWorld } from "@/lib/world/live";
import { localProgress, restore, restingPose, saveRemote, visitorId, type Progress } from "@/lib/world/progress";
import type { Player, Pose, Studio, World } from "@/lib/world/types";

import { recordActivity } from "@/lib/world/challenges";

export type Panel =
  | "discover"
  | "leaderboard"
  | "hall"
  | "furnish"
  | "map"
  | "studio"
  | "tour"
  | "design"
  | "avatar"
  | "menu"
  | "games"
  | "collection"
  | "chat"
  | "gestures"
  | "people"
  | "fish"
  | "rides"
  | null;
type Message = { id: string; name: string; text: string };
export type WorldState = ReturnType<typeof useWorld>;

export function useWorld(world: World | null, target: string, origin: string) {
  const me = world?.me;
  const [visitor] = useState(visitorId);
  const [project] = useState(() => new URLSearchParams(location.search).get("project"));
  const [data, setData] = useState(world);
  const [progress, setProgress] = useState(() => {
    const guest = localProgress("guest");
    const local = me ? localProgress(me.id) : null;
    const transfer = !!me && sessionStorage.getItem("marcel:world:publish") === "yes";
    const source = !me || transfer ? guest : null;
    const saved = restore(me ?? null, source, local, visitor);
    const city = personalDirectory(world, saved.draft);
    saved.pose = { ...saved.pose, district: 0 };
    if (saved.pose.room && !city.some((s) => s.slug === saved.pose.room)) saved.pose = { ...spawn };
    const dest = city.find((s) => s.slug === target || (project && s.projectId === project));
    if (dest && !history.state?.worldArrival) {
      const invitation = new URLSearchParams(location.search).get("enter") === "1";
      saved.pose = invitation && (dest.status === "active" || isPick(dest))
        ? { ...spawn, z: 3.5, room: dest.slug }
        : arrival(dest.slot);
    }
    return saved;
  });
  const [panel, setPanel] = useState<Panel>(() => {
    if (
      project &&
      !history.state?.worldArrival &&
      me?.projects.some((p) => p.id === project) &&
      ![...(world?.studios ?? []), ...(world?.mine ?? [])].some((s) => s.projectId === project)
    )
      return "design";
    return me && progress.draft && sessionStorage.getItem("marcel:world:publish") ? "design" : null;
  });
  const [selected, setSelected] = useState(project ? "preview:" + project : "");
  const discovery = useDiscovery();
  const [focusedExhibit, focusExhibit] = useState<number>();
  const [tourOrigin, setTourOrigin] = useState<Panel>(null);
  useSharedSaves(me?.id ?? "guest", progress.saved, patch);
  const [mapStart, setMapStart] = useState<"Projects" | "Places" | "Mine">("Projects");
  const [plot, setPlot] = useState<number | null>(null);
  function openMap(tab: "Projects" | "Places" | "Mine") {
    setMapStart(tab);
    setPanel("map");
  }
  function editStudio(s: Studio) {
    setSelected(s.slug);
    setPlot(s.slot);
    setPanel("design");
  }
  function designAt(slot: number | null) {
    setSelected("");
    setPlot(slot);
    setPanel("design");
  }
  const [notice, setNotice] = useState("");
  const [hud, setHud] = useState({ ...initialHud, pose: progress.pose });
  const [people, setPeople] = useState<Player[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [online, setOnline] = useState(false);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const street = useRef<HTMLDivElement>(null);
  const hoverLabel = useRef<HTMLSpanElement>(null);
  const game = useRef<Game | null>(null);
  const live = useRef<ReturnType<typeof connectWorld> | null>(null);
  const audio = useRef<ReturnType<typeof createAudio> | null>(null);
  const timer = useRef(0);
  const ignored = useRef(new Set<string>());
  const [mutedPlayers, setMutedPlayers] = useState(new Set<string>());
  const studios = useMemo(() => personalDirectory(data, progress.draft), [data, progress.draft]);
  const pending = useRef(false);
  const rankings = useMemo(() => standings(data?.studios ?? []), [data]);
  const winners = useMemo(() => hallWinners(data?.history ?? []), [data]);
  const refreshing = useRef<Promise<void> | null>(null);
  const queuedRefresh = useRef<Promise<void> | null>(null);
  const refreshTimer = useRef(0);
  const [voting, setVoting] = useState<string | null>(null);
  const voteInFlight = useRef(false);

  function toast(text: string) {
    setNotice(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(""), 3500);
  }
  function patch(next: Partial<Progress>) {
    setProgress((old) => ({ ...old, ...next }));
  }
  function close() {
    setPanel(null);
    canvas.current?.focus({ preventScroll: true });
  }
  function present(s: Studio) {
    if (panel !== "tour") setTourOrigin(panel);
    setSelected(s.slug);
    setPanel("tour");
  }
  function backFromTour() {
    if (tourOrigin) setPanel(tourOrigin);
    else close();
  }
  const openStudio = useCallback((s: Studio, exhibit?: number) => {
    focusExhibit(exhibit);
    setSelected(s.slug);
    setPanel("studio");
  }, []);
  function go(target: Pose) {
    game.current?.go(target);
    const pose = restingPose(game.current?.motion.pose ?? target);
    patch({ pose });
    setHud((h) => ({ ...h, pose }));
    close();
  }
  function enter(studio: Studio) {
    go({ ...spawn, z: 3.5, room: studio.slug, district: Math.floor(studio.slot / lots.length) });
  }
  function visit(s: Studio) {
    go(arrival(s.slot));
    if (failed) openStudio(s);
  }
  function refresh(): Promise<void> {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = 0;
    if (refreshing.current) {
      queuedRefresh.current ??= refreshing.current.then(() => {
        queuedRefresh.current = null;
        return refresh();
      });
      return queuedRefresh.current;
    }
    refreshing.current = fetchDirectory().finally(() => {
      refreshing.current = null;
    });
    return refreshing.current;
  }
  async function fetchDirectory() {
    try {
      const next = await directoryData();
      if ((me?.id ?? null) !== (next.me?.id ?? null)) {
        location.reload();
        return;
      }
      setData(next);
    } catch {
      toast("Couldn't refresh projects. Please retry.");
    }
  }
  async function vote(studio: Studio) {
    if (!data?.week || studio.voted || studio.status !== "active" || voteInFlight.current) return;
    voteInFlight.current = true;
    setVoting(studio.slug);
    try {
      const next = await updateStudio("/" + studio.slug + "/vote", "POST", { startsAt: data.week.startsAt });
      setData((previous) =>
        !previous || previous.week?.startsAt !== data.week?.startsAt
          ? previous
          : {
              ...previous,
              studios: previous.studios.map((s) => (s.slug === next.slug ? next : s)),
            },
      );
      audio.current?.collect();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to upvote this project.");
    } finally {
      await refresh();
      voteInFlight.current = false;
      setVoting(null);
    }
  }
  function chat(id: string, name: string, text: string) {
    if (ignored.current.has(id)) return;
    game.current?.react(id, text);
    setMessages((prev) => [...prev.slice(-49), { id, name, text }]);
  }
  function send(text: string) {
    if (!live.current?.chat(text)) {
      toast("Chat is reconnecting.");
      return false;
    }
    chat("self", "You", text);
    return true;
  }
  async function snapshot() {
    const runtime = game.current;
    if (!runtime) return;
    try {
      const image = await runtime.snapshot();
      const url = URL.createObjectURL(image);
      const link = document.createElement("a");
      link.download = "marcel-world-" + Date.now() + ".png";
      link.href = url;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast("Photo saved");
    } catch {
      toast("Could not save the photo. Try again.");
    }
  }
  function mute(id: string) {
    if (ignored.current.delete(id)) {
      setMutedPlayers(new Set(ignored.current));
      toast("Player unmuted");
      return;
    }
    ignored.current.add(id);
    setMutedPlayers(new Set(ignored.current));
    setMessages((prev) => prev.filter((m) => m.id !== id));
    toast("Player muted for this visit.");
  }
  const onPick = useEffectEvent((slot: number, exhibit?: number) => {
    if (slot >= lots.length) {
      setPanel(landmarks.find((l) => l.slot === slot)?.panel ?? null);
      return;
    }
    const found = studios.find((s) => s.slot === slot + hud.pose.district * lots.length);
    if (found) openStudio(found, exhibit);
    else designAt(slot + hud.pose.district * lots.length);
  });
  const onAward = useEffectEvent((place: "hall" | "leader" | "board") => {
    const leader = rankings[0];
    if (place === "leader" && leader?.votes) visit(leader);
    else setPanel(place === "hall" ? "hall" : "leaderboard");
  });
  const update = useEffectEvent(() => {
    void refresh();
  });
  const syncRadio = useEffectEvent((hud: typeof initialHud) => {
    audio.current?.locate(hud.pose, studios);
    setHud(hud);
  });
  const [flush] = useState(() => saveRemote(me?.id ?? "guest", progress));
  const save = useEffectEvent((cloud: boolean, final: boolean) => {
    const snapshot = { ...progress, pose: restingPose(game.current?.motion.pose ?? progress.pose) };
    void flush(snapshot, cloud, final).then((ok) => {
      if (!ok && !pending.current) toast("Progress sync interrupted. Retrying…");
      pending.current = !ok;
    });
  });
  const start = useEffectEvent(() => {
    if (!canvas.current || !hoverLabel.current || !street.current) return;
    const sound = createAudio();
    audio.current = sound;
    const lost = () => {
      setFailed(true);
      setPanel("map");
    };
    const publicPose = (pose: Pose) =>
      pose.room === "private-draft" ? { ...pose, room: "draft-" + visitor } : pose;
    let runtime: Game | null = null;
    try {
      runtime = createGame(canvas.current, hoverLabel.current, street.current, progress, studios, {
        move: (pose, now) => live.current?.move(publicPose(pose), now),
        hud: syncRadio,
        pick: onPick,
        award: onAward,
        lost,
        collect(i) {
          sound.collect();
          setProgress((p) => ({ ...p, collected: [...new Set([...p.collected, i])] }));
          toast(souvenirs[i].name + " star collected");
        },
        land(name, score) {
          if (score > 0) {
            sound.collect();
            recordActivity(me?.id ?? "guest", "stunt");
            setProgress((p) => ({ ...p, stuntBest: Math.max(p.stuntBest ?? 0, score) }));
          }
          toast(name);
        },
        finish(time, flight, boat) {
          recordActivity(me?.id ?? "guest", boat ? "boat" : flight ? "flight" : "drive");
          sound.collect();
          const key = boat ? "boatBest" : flight ? "flightBest" : "best";
          setProgress((p) => ({ ...p, [key]: Math.min(p[key] || Infinity, time) }));
          toast("Circuit complete · " + displayTime(time));
        },
      });
    } catch (error) {
      console.error("Could not start the 3D view", error);
      lost();
    }
    game.current = runtime;
    runtime?.setRankings(rankings, winners);
    runtime?.pause(!!panel, panel === "furnish" || panel === "tour");
    if (target || project) {
      if (target && !studios.some((s) => s.slug === target))
        toast("Studio unavailable. Explore the city instead.");
      else history.replaceState({ ...history.state, worldArrival: true }, "");
    }
    sessionStorage.removeItem("marcel:world:publish");
    const socket = connectWorld(origin, progress.profile, {
      pose: () => publicPose(runtime?.motion.pose ?? progress.pose),
      join: (player) => runtime?.players.join(player),
      leave: (id) => runtime?.players.leave(id),
      move: (id, pose) => runtime?.players.move(id, pose),
      chat,
      resetChat: () => setMessages([]),
      change: (active, players) => {
        setOnline(active);
        setPeople(players);
      },
      refresh() {
        if (!document.hidden && !refreshTimer.current) {
          refreshTimer.current = window.setTimeout(update, 250);
        }
      },
    });
    live.current = socket;
    const resume = () => {
      if (!progress.muted) sound.toggle(true);
    };
    window.addEventListener("pointerdown", resume, { once: true });
    let ticks = 0;
    const interval = setInterval(() => {
      save(++ticks % 4 === 0, false);
      if (ticks % 30 === 0 && !document.hidden) update();
    }, 2000);
    const pagehide = () => save(true, true);
    const visibility = () => {
      if (document.hidden) pagehide();
      else update();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pagehide);
    return () => {
      clearInterval(interval);
      clearTimeout(refreshTimer.current);
      refreshTimer.current = 0;
      window.removeEventListener("pagehide", pagehide);
      window.removeEventListener("pointerdown", resume);
      document.removeEventListener("visibilitychange", visibility);
      pagehide();
      socket.dispose();
      runtime?.dispose();
      sound.dispose();
      live.current = null;
      game.current = null;
      audio.current = null;
      clearTimeout(timer.current);
    };
  });
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const raf = requestAnimationFrame(() => {
      cleanup = start();
    });
    return () => {
      cancelAnimationFrame(raf);
      cleanup?.();
    };
  }, [origin]);
  useEffect(() => {
    game.current?.setStudios(studios);
  }, [studios]);
  useEffect(() => {
    game.current?.setRankings(rankings, winners);
  }, [rankings, winners]);
  const rollover = data?.week?.endsAt;
  useEffect(() => {
    if (!rollover) return;
    const delay = Date.parse(rollover) - Date.now();
    const timeout = window.setTimeout(() => update(), Math.max(1000, delay + 300));
    return () => clearTimeout(timeout);
  }, [rollover]);
  useEffect(() => {
    if (!panel || panel !== "furnish" || studios.some((s) => s.mine && s.slug === hud.pose.room)) return;
    const timeout = window.setTimeout(() => {
      setPanel(null);
      toast("That studio has left the weekly lineup.");
    }, 200);
    return () => clearTimeout(timeout);
  }, [panel, studios, hud.pose.room]);
  useEffect(() => {
    game.current?.pause(!!panel, panel === "furnish" || panel === "tour");
  }, [panel]);
  useEffect(() => {
    game.current?.setNight(progress.night);
  }, [progress.night]);
  useEffect(() => {
    game.current?.setProfile(progress.profile);
    live.current?.update(progress.profile);
  }, [progress.profile]);
  useEffect(() => {
    save(true, false);
  }, [progress]);
  function focus() {
    canvas.current?.focus({ preventScroll: true });
  }
  return {
    canvas,
    hoverLabel,
    street,
    discovery,
    present,
    backFromTour,
    focusedExhibit,
    mapStart,
    openMap,
    plot,
    designAt,
    editStudio,
    runtime: () => game.current,
    sound: () => audio.current,
    focus,
    progress,
    patch,
    me: data?.me,
    online,
    people,
    studios,
    rankings,
    winners,
    week: data?.week,
    archives: data?.history,
    inactive: data?.mine,
    voting,
    vote,
    visitor,
    hud,
    toast,
    notice,
    panel,
    setPanel,
    close,
    selected,
    setSelected,
    openStudio,
    go,
    visit,
    enter,
    refresh,
    failed,
    messages,
    send,
    mute,
    mutedPlayers,
    snapshot,
    offline: !data,
  };
}
