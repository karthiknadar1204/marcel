import { createOutdoors } from "./outdoors";
import { createViewport } from "./viewport";
import { nearAward } from "./awards";
import { projectPins } from "./project-pins";
import { atSea, runwayStart } from "./geography";
import * as T from "three";
import { createReaction } from "./reactions";
import { createActor } from "./actors";
import { boatStartingLine, startingLine, souvenirs, TimeTrial } from "./activities";
import { ChaseCamera, type CameraMode } from "./camera";
import { ViewTransition } from "./transition";
import { markers } from "./collectibles";
import { Controls } from "./controls";
import { studioHover } from "./hover";
import { arrival, buildings, distance, inDistrict, landmarks, lots, spawn } from "./layout";
import { isPreview } from "./directory";
import { studioRoom } from "./room";
import { Motion } from "./motion";
import { createPlayers } from "./players";
import type { Progress } from "./progress";
import type { Furniture, Pose, Studio, Winner } from "./types";

export type Hud = {
  pose: Pose;
  heading: number;
  fps: number;
  first: boolean;
  cameraMode: CameraMode;
  followCamera: boolean;
  nearbyCar: string | null;
  race: { elapsed: number; index: number; boat: boolean; flight: boolean } | null;
};
export const initialHud: Hud = {
  pose: spawn,
  heading: spawn.yaw,
  fps: 0,
  first: false,
  cameraMode: "chase",
  followCamera: true,
  nearbyCar: null,
  race: null,
};
type Events = {
  move: (pose: Pose, now: number) => void;
  hud: (state: Hud) => void;
  pick: (slot: number, exhibit?: number) => void;
  award: (target: "leader" | "board" | "hall") => void;
  collect: (id: number) => void;
  finish: (time: number, flight: boolean, boat: boolean) => void;
  land: (name: string, score: number) => void;
  lost: () => void;
};
export type Game = ReturnType<typeof createGame>;

export function createGame(
  canvas: HTMLCanvasElement,
  label: HTMLSpanElement,
  initial: Progress,
  studios: Studio[],
  events: Events,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  const outside = createOutdoors(inDistrict(studios, initial.pose.district));
  const { scene, sky, city, crowd, awards, airshow, activities } = outside;
  const camera = new ChaseCamera();
  const transition = new ViewTransition();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let view = camera.lens;
  const preferenceKey = "marcel:world:camera";
  try {
    if (localStorage.getItem(preferenceKey) === "isometric") camera.setMode("isometric");
  } catch {}

  const pins = projectPins(scene);
  pins.assign(inDistrict(studios, initial.pose.district));
  const room = studioRoom(scene);
  let carColor = initial.profile.color;
  const actor = createActor(initial.profile);
  const players = createPlayers();
  const reaction = createReaction(actor.root);
  const items = markers(scene);
  const motion = new Motion(initial.pose, city.obstacles);
  motion.traffic = crowd.blocked;
  const followKey = "marcel:world:follow";
  try {
    motion.followCamera = localStorage.getItem(followKey) !== "off";
  } catch {}
  const abort = new AbortController();
  const ray = new T.Raycaster();
  const boxes = buildings.map(
    ({ x, z, w, d }) =>
      new T.Box3(new T.Vector3(x - w / 2, 0, z - d / 2), new T.Vector3(x + w / 2, 5.8, z + d / 2)),
  );
  const point = new T.Vector3();
  const pointer = new T.Vector2();
  function slotAt(x: number, y: number): number | "board" | "hall" | "leader" | { slot: number; exhibit: number } {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      pointer.set((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height),
      view,
    );
    if (motion.room) {
      const display = room.targetDisplay(ray);
      if (display === undefined) return -1;
      const studio = studios.find((s) => s.slug === motion.pose.room);
      if (!studio) return -1;
      const slot = studio.slot % lots.length;
      return display === "panel" ? slot : { slot, exhibit: display };
    }
    const pin = pins.pick(ray);
    if (pin !== undefined) return pin;
    const award = awards.pick(ray) ?? airshow.pick(ray);
    if (award) return award;
    let min = ["glide", "plane", "helicopter"].includes(motion.pose.mode)
        ? 180
        : camera.mode === "isometric"
          ? 155
          : 55,
      id = -1;
    for (const [i, box] of boxes.entries()) {
      box.max.y = buildings[i].height ?? 5.8;
      if (!ray.ray.intersectBox(box, point)) continue;
      const dist = point.distanceTo(view.position);
      if (dist < min) {
        id = i;
        min = dist;
      }
    }
    return id;
  }
  const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const target = new T.Mesh(
    new T.RingGeometry(0.38, 0.48, 24),
    new T.MeshBasicMaterial({ color: 0xfffef4, transparent: true, depthWrite: false }),
  );
  target.rotation.x = -Math.PI / 2;
  target.visible = false;
  scene.add(target);
  function pick(x: number, y: number) {
    const slot = slotAt(x, y);
    if (typeof slot === "string") events.award(slot);
    else if (typeof slot === "object") events.pick(slot.slot, slot.exhibit);
    else if (slot >= 0) events.pick(slot);
    else if (!motion.room && motion.pose.mode === "walk" && ray.ray.intersectPlane(ground, point)) {
      motion.walkTo(point);
    }
  }
  const controls = new Controls(canvas, motion, pick, abort.signal);
  function nameAt(x: number, y: number) {
    const slot = slotAt(x, y);
    if (typeof slot === "object") return "View exhibit " + (slot.exhibit + 1);
    if (slot === "hall") return "Hall of Fame";
    if (slot === "board") return "Weekly leaderboard";
    if (slot === "leader") return "Weekly leader";
    if (slot === -1) return "";
    if (slot >= lots.length) return landmarks.find((place) => place.slot === slot)?.label ?? "";
    const index = slot + motion.pose.district * lots.length;
    const studio = studios.find((s) => s.slot === index);
    if (!studio) return "Add a project";
    return studio.name + " · " + new URL(studio.url).hostname.replace(/^www\./, "");
  }
  const hover = studioHover(canvas, label, nameAt, abort.signal);

  sky.setNight(initial.night);
  let collected = initial.collected;
  let race: TimeTrial | null = null;
  function travel(target: Pose) {
    const old = motion.pose.district;
    const oldRoom = motion.pose.room;
    const studio = target.room
      ? studios.find((s) => (!isPreview(s) || s.slug === "private-draft") && s.slug === target.room)
      : undefined;
    const nearbyDoor =
      !!oldRoom !== !!studio &&
      (studio
        ? nearSlot(motion.pose) === studio.slot % lots.length
        : studios.some((s) => s.slug === oldRoom && s.slot % lots.length === nearSlot(target)));
    if (!reduced.matches && nearbyDoor && !camera.first) transition.begin(view, actor.root);
    else transition.cancel();
    motion.room = room.prepare(studio);
    camera.first = false;
    actor.setFirstPerson(false);
    if (studio) {
      room.attach(actor.root, players.root);
      motion.teleport({ ...target, mode: "walk", district: Math.floor(studio.slot / lots.length) });
    } else {
      scene.add(actor.root, players.root);
      motion.teleport(target.room ? spawn : target);
    }
    if (old !== motion.pose.district || oldRoom !== motion.pose.room || studio) {
      const local = inDistrict(studios, motion.pose.district);
      city.setStudios(local, studio ? studio.slot % lots.length : undefined);
      pins.assign(local);
    }
    race = null;
    const award = nearAward(target);
    controls.pitch =
      award === "board" ? 0.19 : award === "hall" ? 0.24 : distance(target, spawn) < 1 ? 0.265 : 0.37;
    controls.zoom = 1;
    camera.reset = true;
  }
  function doorway() {
    const p = motion.pose;
    if (p.mode !== "walk" || p.speed < 0.6 || controls.paused) return;
    if (p.room) {
      if (p.z < 4.53 || Math.abs(p.x) > 1.12 || Math.cos(p.yaw) < 0.65) return;
      const studio = studios.find((s) => s.slug === p.room);
      if (studio) {
        const lot = lots[studio.slot % lots.length];
        travel({ ...arrival(studio.slot), z: lot.z + lot.dir * 6.5 });
      }
      return;
    }
    const slot = nearSlot(p);
    if (slot === undefined) return;
    const lot = lots[slot];
    if (Math.abs(p.x - lot.x) > 1.24 || Math.abs(p.z - lot.z) > 5.48 || Math.cos(p.yaw) * lot.dir > -0.65)
      return;
    const studio = studios.find((s) => s.slot === slot + p.district * lots.length);
    if (studio && (!isPreview(studio) || studio.slug === "private-draft")) {
      travel({ ...spawn, district: p.district, room: studio.slug, z: 3.8 });
    }
  }
  travel(initial.pose);
  let frames = 0, fps = 0, lastMeasure = 0, slowFrames = 0;
  const viewport = createViewport(renderer, camera.lens);
  canvas.addEventListener("webglcontextlost", events.lost, { signal: abort.signal });

  let frame = 0,
    elapsed = 0,
    last = 0,
    hudTime = 0,
    accumulator = 0;
  let lastHud: Hud | undefined;
  let dimmed = false;
  const step = 1 / 120;
  function update(now: number) {
    if (dimmed && now - last < 1000 / 15 - 1) {
      frame = requestAnimationFrame(update);
      return;
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    elapsed += dt;
    accumulator += dt;
    while (accumulator >= step) {
      if (!controls.paused) motion.step(controls.input(), step, controls.orbiting, camera.first);
      accumulator -= step;
    }
    doorway();
    const p = motion.pose;
    if (race && !controls.paused) {
      race.tick(p, dt);
      if (race.finished) {
        events.finish(race.elapsed, race.flight, race.boat);
        race = null;
      }
    }
    const destination = motion.destination;
    target.visible = !!destination;
    if (destination) {
      target.position.set(destination.x, 0.08, destination.z);
      target.material.opacity = reduced.matches ? 1 : 0.8 + 0.2 * Math.sin(elapsed * 6);
    }
    const landing = motion.stunts.landed;
    if (landing) {
      events.land(landing.name, landing.score);
      motion.stunts.landed = null;
    }
    const editing = room.stage !== scene;
    if (!editing) {
      actor.update(p, p.mode === "surf" || p.mode === "boat" || p.mode === "car" ? motion.time : elapsed, dt);
      reaction.animate(p.y > 2 ? 4 : 2.55);
      players.update(elapsed, dt, p);
      const position = motion.room ? room.lens.position : actor.root.position;
      awards.update(elapsed, dt, position);
      airshow.update(elapsed, dt, position);
      pins.update(p, elapsed);
    }
    if (motion.room) {
      room.update(elapsed, dt, p, canvas.clientWidth, canvas.clientHeight, controls.zoom);
      if (!editing) {
        sky.update(room.lens.position, elapsed);
        city.update(elapsed, dt, room.lens.position);
      }
      view = transition.update(room.lens, actor.root, dt);
      renderer.render(room.stage, view);
    } else {
      for (let i = 0; i < souvenirs.length; i++) {
        if (p.y > 3 || collected.includes(i) || distance(p, souvenirs[i]) > 1.7) continue;
        collected = [...collected, i];
        events.collect(i);
      }
      camera.follow(motion, controls, dt);
      actor.setFirstPerson(camera.hideActor);
      view = transition.update(camera.lens, actor.root, dt);
      sky.update(camera.lens.position, elapsed);
      if (!controls.paused) crowd.update(elapsed, dt, p);
      city.update(elapsed, dt, actor.root.position);
      activities.update(motion.time, p.x, p.z);
      items.update(elapsed, collected, race);
      renderer.render(scene, view);
    }
    hover(now, controls.paused || editing);
    events.move(p, now);
    if (!dimmed && lastMeasure) {
      frames++;
      if (dt > 0.032) slowFrames++;
    } else lastMeasure = now;
    if (now - lastMeasure > 1500) {
      fps = Math.round((frames * 1000) / (now - lastMeasure));
      viewport.adapt(fps, slowFrames / frames);
      frames = slowFrames = 0;
      lastMeasure = now;
    }
    if (now - hudTime >= 90) {
      hudTime = now;
      const prev = lastHud?.pose;
      const nearbyCar = p.mode === "walk" && !p.room ? crowd.nearby(p) : null;
      if (
        !lastHud ||
        !prev ||
        nearbyCar !== lastHud.nearbyCar ||
        p.x !== prev.x ||
        p.z !== prev.z ||
        Math.abs(p.y - prev.y) > 0.05 ||
        p.mode !== prev.mode ||
        p.yaw !== prev.yaw ||
        p.room !== prev.room ||
        p.district !== prev.district ||
        p.speed !== prev.speed ||
        motion.heading !== lastHud.heading ||
        fps !== lastHud.fps ||
        camera.mode !== lastHud.cameraMode ||
        motion.followCamera !== lastHud.followCamera ||
        race ||
        lastHud.race
      ) {
        lastHud = {
          pose: { ...p },
          nearbyCar,
          heading: motion.heading,
          fps,
          first: camera.first,
          cameraMode: camera.mode,
          followCamera: motion.followCamera,
          race: race && { elapsed: race.elapsed, index: race.index, flight: race.flight, boat: race.boat },
        };
        events.hud(lastHud);
      }
    }
    frame = requestAnimationFrame(update);
  }
  function visibility() {
    cancelAnimationFrame(frame);
    controls.clear();
    last = frames = slowFrames = lastMeasure = 0;
    accumulator = 0;
    if (!document.hidden) frame = requestAnimationFrame(update);
  }
  document.addEventListener("visibilitychange", visibility, { signal: abort.signal });
  frame = requestAnimationFrame(update);
  return {
    motion,
    controls,
    players,
    react(id: string, text: string) {
      if (id === "self") reaction.show(text);
      else players.react(id, text);
    },
    setProfile(profile: Progress["profile"]) {
      actor.setProfile(profile);
      carColor = profile.color;
    },
    takeCar() {
      const car = crowd.take(motion.pose);
      if (!car) return false;
      if (!reduced.matches && !camera.first) transition.begin(view, actor.root);
      motion.teleport(car);
      controls.clear();
      camera.reset = reduced.matches;
      return true;
    },
    setNight: sky.setNight,
    setQuality: viewport.setQuality,
    snapshot() {
      renderer.render(motion.room ? room.stage : scene, view);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("No image available"))),
          "image/png",
        ),
      );
    },
    pause(active: boolean, animate = false) {
      dimmed = active && !animate;
      last = lastMeasure = frames = slowFrames = 0;
      controls.paused = active;
      controls.clear();
    },
    setRankings(studios: Studio[], winners: Winner[]) {
      awards.refresh(studios, winners);
      airshow.refresh(studios, winners);
    },
    setStudios(next: Studio[]) {
      studios = next;
      const local = inDistrict(next, motion.pose.district);
      const studio = motion.pose.room ? studios.find((s) => s.slug === motion.pose.room) : undefined;
      city.setStudios(local, studio ? studio.slot % lots.length : undefined);
      pins.assign(local);
      if (!motion.room) return;
      if (studio && Math.floor(studio.slot / lots.length) !== motion.pose.district) {
        travel({ ...motion.pose, district: Math.floor(studio.slot / lots.length) });
        return;
      }
      if (!studio) {
        travel(spawn);
        return;
      }
      const obstacles = room.prepare(studio);
      if (motion.room !== obstacles) {
        motion.room = obstacles;
        motion.teleport(motion.pose);
      }
    },
    go: travel,
    editorPoint(x: number, y: number) {
      const rect = canvas.getBoundingClientRect();
      return room.editorPoint((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height);
    },
    orbit: room.orbit,
    zoomEditor(delta: number) {
      controls.zoom = Math.max(0.68, Math.min(1.6, controls.zoom * Math.exp(delta * 0.001)));
    },
    highlight: room.highlight,
    decorate(editing: boolean) {
      transition.cancel();
      room.edit(editing);
      controls.zoom = 1;
      actor.root.visible = players.root.visible = !editing;
      if (!editing) motion.teleport(motion.pose);
    },
    layout(items: Furniture[]) {
      room.layout(items);
    },
    ride(mode: Pose["mode"]) {
      if (motion.room) {
        const studio = studios.find((s) => s.slug === motion.pose.room);
        travel(studio ? arrival(studio.slot) : spawn);
      }
      race = null;
      const previous = motion.pose;
      if (mode === "walk" && previous.mode === "car") {
        if (!reduced.matches && !camera.first) transition.begin(view, actor.root);
        if (!atSea(motion.pose)) crowd.park(motion.pose, carColor);
        motion.dismount();
      } else motion.change(mode);
      if (mode === "walk") {
        camera.first = false;
        actor.setFirstPerson(false);
        controls.zoom = 1;
        controls.pitch = 0.37;
      }
      controls.clear();
      camera.reset = reduced.matches || distance(previous, motion.pose) > 10;
    },
    act(emote: Pose["emote"]) {
      if (motion.pose.mode === "car") this.ride("walk");
      race = null;
      motion.act(emote);
    },
    recover() {
      race = null;
      controls.clear();
      motion.recover();
      camera.reset = true;
    },
    startRace(mode: boolean | "boat" = false) {
      const start = mode === "boat" ? boatStartingLine : mode ? runwayStart : startingLine;
      this.go({ ...start, district: motion.pose.district });
      race = new TimeTrial(mode);
    },
    stopRace() {
      race = null;
    },
    zoom(factor: number) {
      if (camera.first) return;
      const max = motion.room ? 1.5 : camera.mode === "isometric" ? 2.4 : 3.8;
      controls.zoom = T.MathUtils.clamp(
        Math.min(max, controls.zoom) * factor,
        motion.room ? 0.62 : 0.52,
        max,
      );
    },
    setFollow(follow: boolean) {
      motion.followCamera = follow;
      try {
        localStorage.setItem(followKey, follow ? "on" : "off");
      } catch {}
    },
    camera(mode?: CameraMode) {
      if (motion.room) return;
      if (mode === camera.mode) motion.heading = motion.pose.yaw;
      if (mode) camera.setMode(mode);
      else camera.first = !camera.first;
      controls.pitch = 0.37;
      controls.zoom = 1;
      camera.reset = reduced.matches;
      if (!camera.first) {
        try {
          localStorage.setItem(preferenceKey, camera.mode);
        } catch {}
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      abort.abort();
      viewport.dispose();
      reaction.clear();
      actor.dispose();
      players.dispose();
      target.geometry.dispose();
      target.material.dispose();
      items.dispose();
      pins.dispose();
      room.dispose();
      outside.dispose();
      renderer.dispose();
    },
  };
}

export function nearSlot(p: Pose) {
  return lots.find((l) => Math.abs(p.x - l.x) < 5.3 && Math.abs(p.z - l.z - l.dir * 6.6) < 3.3)?.slot;
}
