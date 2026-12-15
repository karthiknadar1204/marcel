import { z } from "zod";
import { spawn } from "./layout";
import { poseSchema, profileSchema, studioSchema, type Pose, type Profile, type World } from "./types";

export const initialProfile: Profile = {
  name: "Explorer", color: "#ff623c", skin: "#d9956e", hair: "#36232b", style: "cap", photo: "",
};

export const progressSchema = z.object({
  profile: profileSchema,
  pose: poseSchema,
  saved: z.array(z.string()),
  draft: studioSchema.nullable(),
  collected: z.array(z.number()),
  best: z.number(),
  fish: z.number(),
  night: z.boolean(),
  muted: z.boolean(),
  tutorial: z.boolean(),
});

export type Progress = z.infer<typeof progressSchema>;
const key = (id: string) => "marcel:world:2:" + id;

export function localProgress(id: string) {
  try {
    const data = progressSchema.safeParse(JSON.parse(localStorage.getItem(key(id)) ?? "null"));
    return data.success ? data.data : null;
  } catch { return null; }
}

export function persist(id: string, data: Progress) {
  try {
    localStorage.setItem(key(id), JSON.stringify(data));
    return true;
  } catch { return false; }
}

export function visitorId() {
  const id = crypto.randomUUID();
  try {
    const old = localStorage.getItem(key("visitor"));
    if (old && z.uuid().safeParse(old).success) return old;
    localStorage.setItem(key("visitor"),id);
  } catch { return id; }
  return id;
}

export function restore(me: World["me"], guest: Progress | null, local: Progress | null, visitor: string): Progress {
  const saved = me ? local ?? guest : guest;
  const fallback = { ...initialProfile, name: "Explorer " + visitor.slice(0, 4).toUpperCase() };
  return {
    profile: me?.profile ?? saved?.profile ?? fallback,
    pose: me?.pose ?? saved?.pose ?? { ...spawn },
    draft: guest?.draft ?? local?.draft ?? null,
    saved: me?.saved.length ? me.saved : saved?.saved ?? [],
    collected: saved?.collected ?? [],
    best: saved?.best ?? 0, fish: saved?.fish ?? 0,
    night: saved?.night ?? false, muted: saved?.muted ?? true, tutorial: saved?.tutorial ?? true,
  };
}

export function saveRemote() {
  let lastPose = "", lastProfile = "", lastSaved = "";
  let running = false;
  let queued: Progress | null = null;

  async function flush(data: Progress, final: boolean): Promise<boolean> {
    if (running && !final) { queued = data; return true; }
    const profile = JSON.stringify(data.profile);
    const saved = JSON.stringify(data.saved);
    const pose = JSON.stringify(data.pose);
    if (lastPose === pose && lastProfile === profile && lastSaved === saved) return true;
    running = true;
    try {
      const response = await fetch("/api/world/me", {
        method: "PUT", keepalive: final, headers: { "Content-Type":"application/json" },
        body: JSON.stringify({
          ...(lastProfile !== profile && {profile: data.profile}),
          ...(lastSaved !== saved && {saved: data.saved}),
          ...(lastPose !== pose && {pose: data.pose}),
        }),
      });
      if (!response.ok) return false;
      lastProfile = profile; lastPose = pose; lastSaved = saved;
      return true;
    } catch { return false; }
    finally {
      running = false;
      const next = queued;
      queued = null;
      if (next && !final) void flush(next, false);
    }
  }
  return flush;
}

export function restingPose(pose: Pose): Pose {
  return { ...pose, speed: 0, y: pose.mode === "boat" ? -0.18 : 0 };
}
