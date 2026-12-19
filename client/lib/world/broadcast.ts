import { WebGLRenderer } from "three";
import { createAudio } from "./audio";
import { directory, directoryData } from "./directory";
import { spawn } from "./layout";
import { connectWorld } from "./live";
import { createOutdoors } from "./outdoors";
import { createPlayers } from "./players";
import { createDirector, programme, shotKey } from "./tour";
import type { Player, Studio, World } from "./types";
import { createViewport } from "./viewport";
import { hallWinners, standings } from "./weekly";

export type BroadcastInfo = {
  name: string;
  kind: string;
  studio?: Studio;
  index: number;
  count: number;
  live: boolean;
  paused: boolean;
  scenes: { label: string; key: string }[];
};

export function broadcast(canvas: HTMLCanvasElement, origin: string,
  report: (info: BroadcastInfo) => void, fail: () => void) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let studios = directory([], null);
  const outside = createOutdoors(studios);
  const { scene, city, crowd, sky, awards, airshow, activities } = outside;
  const director = createDirector();
  const viewport = createViewport(renderer, director.lens);
  const music = createAudio();
  const people = createPlayers();
  scene.add(people.root);
  let players: Player[] = [];
  let shots = programme(studios, players);
  let scenes = choices();
  let index = 0, seconds = 0, elapsed = 0, last = 0, frame = 0;
  let frames = 0, slow = 0, measured = 0;
  let live = false, disposed = false, fetching = false, pending = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches;
  sky.setNight(false);
  function choices() {
    return shots.map(shot => ({
      key: shotKey(shot),
      label: shot.kind === "player" ? "Player · " + shot.name : shot.kind === "studio" ? "Studio · " + shot.name : shot.name,
    }));
  }
  function notify() {
    const shot = shots[index];
    report({name: shot.name, kind: shot.kind, index, count:shots.length, live, paused, scenes,
      studio: shot.kind === "studio" ? shot.studio : undefined});
  }
  function rebuild() {
    const current = shotKey(shots[index]);
    shots = programme(studios, players);
    scenes = choices();
    const same = shots.findIndex(s => shotKey(s) === current);
    index = Math.max(0, same);
    if (same < 0) seconds = 0;
    notify();
  }
  function update(world: World | null) {
    const ranked = standings(world?.studios ?? []);
    const winners = hallWinners(world?.history ?? []);
    awards.refresh(ranked, winners);
    airshow.refresh(ranked, winners);
  }
  update(null);
  function step(by: number) {
    index = (index + by + shots.length) % shots.length;
    seconds = 0;
    notify();
  }
  async function refresh() {
    if (disposed || document.hidden) return;
    if (fetching) { pending = true; return; }
    fetching = true;
    try {
      const world = await directoryData();
      if (disposed) return;
      studios = directory(world.studios, null);
      city.setStudios(studios);
      update(world);
      rebuild();
    } catch {
      if (disposed) return;
      live = false;
      notify();
    } finally {
      fetching = false;
      if (pending) { pending = false; void refresh(); }
    }
  }
  const liveSocket = connectWorld(origin, null, {
    pose: () => spawn,
    join: people.join,
    leave: people.leave,
    move: people.move,
    chat() {},
    resetChat() {},
    change(online, visitors) {
      live = online;
      players = visitors;
      rebuild();
    },
    refresh,
  });
  function draw(now: number) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    elapsed += dt;
    if (!paused) seconds += dt;
    if (seconds >= 12) step(1);
    const focus = director.frame(shots[index], reduced.matches ? 6 : seconds, elapsed, dt);
    const camera = director.lens;
    sky.update(camera.position, elapsed);
    city.update(elapsed, dt, camera.position);
    people.update(elapsed, dt, focus);
    crowd.update(elapsed, dt, focus);
    awards.update(elapsed, dt, focus);
    airshow.update(elapsed, dt, focus);
    activities.update(elapsed, focus.x, focus.z);
    music.locate(focus, studios);
    renderer.render(scene, camera);
    frames++;
    if (dt > 0.032) slow++;
    if (!measured) measured = now;
    if (now - measured > 1500) {
      viewport.adapt(1000 * frames / (now - measured), slow / frames);
      measured = now;
      frames = slow = 0;
    }
    frame = requestAnimationFrame(draw);
  }
  function visibility() {
    cancelAnimationFrame(frame);
    last = measured = frames = slow = 0;
    if (!document.hidden) {
      void refresh();
      frame = requestAnimationFrame(draw);
    }
  }
  const reload = setInterval(refresh, 60000);
  document.addEventListener("visibilitychange", visibility);
  canvas.addEventListener("webglcontextlost", fail);
  notify();
  void refresh();
  frame = requestAnimationFrame(draw);
  return {
    step,
    choose(key: string) {
      const target = scenes.findIndex(scene => scene.key === key);
      if (target >= 0) step(target - index);
    },
    hold() { paused = !paused; notify(); },
    night: sky.setNight,
    radio: music.toggle,
    dispose() {
      disposed = true;
      document.removeEventListener("visibilitychange", visibility);
      canvas.removeEventListener("webglcontextlost", fail);
      cancelAnimationFrame(frame);
      clearInterval(reload);
      liveSocket.dispose();
      viewport.dispose();
      people.dispose();
      music.dispose();
      outside.dispose();
      renderer.dispose();
    },
  };
}
