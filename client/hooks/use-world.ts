import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { createAudio } from "@/lib/world/audio";
import { displayTime, souvenirs } from "@/lib/world/activities";
import { personalDirectory, directoryData } from "@/lib/world/directory";
import { createGame, initialHud, type Game } from "@/lib/world/engine";
import { arrival, lots, spawn } from "@/lib/world/layout";
import { connectWorld } from "@/lib/world/live";
import { localProgress, restore, restingPose, saveRemote, visitorId, type Progress } from "@/lib/world/progress";
import type { Player, Pose, Studio, World } from "@/lib/world/types";

export type Panel =
  | "furnish"
  | "map"
  | "studio"
  | "design"
  | "avatar"
  | "menu"
  | "games"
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
    const dest = personalDirectory(world, saved.draft).find(
      (s) => s.slug === target || (project && s.projectId === project),
    );
    if (dest && !history.state?.worldArrival) saved.pose = arrival(dest.slot);
    return saved;
  });
  const [panel, setPanel] = useState<Panel>(() => {
    if (
      project &&
      !history.state?.worldArrival &&
      me?.projects.some((p) => p.id === project) &&
      !world?.studios.some((s) => s.projectId === project)
    )
      return "design";
    return me && progress.draft && sessionStorage.getItem("marcel:world:publish") ? "design" : null;
  });
  const [selected, setSelected] = useState(project ? "preview:" + project : "");
  const [mapStart, setMapStart] = useState<"Projects" | "Places">("Projects");
  const [plot, setPlot] = useState<number | null>(null);
  function openMap(tab: "Projects" | "Places") {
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
  const game = useRef<Game | null>(null);
  const live = useRef<ReturnType<typeof connectWorld> | null>(null);
  const audio = useRef<ReturnType<typeof createAudio> | null>(null);
  const timer = useRef(0);
  const ignored = useRef(new Set<string>());
  const studios = useMemo(() => personalDirectory(data, progress.draft), [data, progress.draft]);
  const pending = useRef(false);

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
  function openStudio(s: Studio) {
    setSelected(s.slug);
    setPanel("studio");
  }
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
  async function refresh() {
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
  function chat(id: string, name: string, text: string) {
    if (ignored.current.has(id)) return;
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
    ignored.current.add(id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
    toast("Player muted for this visit.");
  }
  const onPick = useEffectEvent((slot: number) => {
    if (slot >= 32) {
      setPanel((["games", "chat", "menu", "avatar"] satisfies Panel[])[slot - 32]);
      return;
    }
    const found = studios.find((s) => s.slot === slot + hud.pose.district * lots.length);
    if (found) openStudio(found);
    else designAt(slot + hud.pose.district * lots.length);
  });
  const update = useEffectEvent(() => {
    void refresh();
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
    if (!canvas.current) return;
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
      runtime = createGame(canvas.current, progress, studios, {
        move: (pose, now) => live.current?.move(publicPose(pose), now),
        hud: setHud,
        pick: onPick,
        lost,
        collect(i) {
          sound.collect();
          setProgress((p) => ({ ...p, collected: [...new Set([...p.collected, i])] }));
          toast(souvenirs[i].name + " star collected");
        },
        land(name, score) {
          if (score > 0) {
            sound.collect();
            setProgress((p) => ({ ...p, stuntBest: Math.max(p.stuntBest ?? 0, score) }));
          }
          toast(score ? name + " · +" + score + " pts" : name);
        },
        finish(time, flight) {
          sound.collect();
          const key = flight ? "flightBest" : "best";
          setProgress((p) => ({ ...p, [key]: Math.min(p[key] || Infinity, time) }));
          toast("Circuit complete · " + displayTime(time));
        },
      });
    } catch (error) {
      console.error("Could not start the 3D view", error);
      lost();
    }
    game.current = runtime;
    runtime?.pause(!!panel);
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
      refresh: update,
    });
    live.current = socket;
    const resume = () => {
      if (!progress.muted) sound.toggle(true);
    };
    window.addEventListener("pointerdown", resume, { once: true });
    let ticks = 0;
    const interval = setInterval(() => save(++ticks % 4 === 0, false), 2000);
    const pagehide = () => save(true, true);
    const visibility = () => {
      if (document.hidden) pagehide();
      else update();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pagehide);
    return () => {
      clearInterval(interval);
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
    game.current?.pause(!!panel);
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
    snapshot,
    offline: !data,
  };
}
