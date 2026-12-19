import { z } from "zod";
import { spawn } from "./layout";
import { poseSchema, profileSchema, studioSchema, type Pose, type Profile, type World } from "./types";

export const initialProfile: Profile = {
  name: "Explorer",
  color: "#ff623c",
  skin: "#d9956e",
  hair: "#36232b",
  style: "cap",
  photo: "",
};

export const progressSchema = z.object({
  savedAt: z.number().optional(),
  profile: profileSchema,
  pose: poseSchema,
  saved: z.array(z.string()),
  draft: studioSchema.nullable(),
  collected: z.array(z.number()),
  best: z.number(),
  flightBest: z.number().optional(),
  boatBest: z.number().optional(),
  wpm: z.number().optional(),
  stuntBest: z.number().optional(),
  fish: z.number(),
  night: z.boolean(),
  muted: z.boolean(),
  tutorial: z.boolean(),
});

export type Progress = z.infer<typeof progressSchema>;
export const progressKey = (id: string) => "marcel:world:2:" + id;

export function localProgress(id: string) {
  try {
    const data = progressSchema.safeParse(JSON.parse(localStorage.getItem(progressKey(id)) ?? "null"));
    return data.success ? data.data : null;
  } catch {
    return null;
  }
}

export function persist(id: string, data: Progress) {
  try {
    localStorage.setItem(progressKey(id), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function visitorId() {
  const id = crypto.randomUUID();
  try {
    const old = localStorage.getItem(progressKey("visitor"));
    if (old && z.uuid().safeParse(old).success) return old;
    localStorage.setItem(progressKey("visitor"), id);
  } catch {
    return id;
  }
  return id;
}

export function restore(
  me: World["me"],
  guest: Progress | null,
  local: Progress | null,
  visitor: string,
): Progress {
  const saved = me ? (local ?? guest) : guest;
  if (me && local && (local.savedAt ?? 0) > (me.savedAt ?? 0))
    return { ...local, draft: guest?.draft ?? local.draft };
  const fallback = { ...initialProfile, name: "Explorer " + visitor.slice(0, 4).toUpperCase() };
  return {
    savedAt: me?.savedAt ?? saved?.savedAt ?? 0,
    profile: me?.profile ?? saved?.profile ?? fallback,
    pose: me?.pose ?? saved?.pose ?? { ...spawn },
    draft: guest?.draft ?? local?.draft ?? null,
    saved: me && (me.savedAt || me.saved.length) ? me.saved : (saved?.saved ?? []),
    collected: saved?.collected ?? [],
    best: saved?.best ?? 0,
    stuntBest: saved?.stuntBest ?? 0,
    flightBest: saved?.flightBest ?? 0,
    boatBest: saved?.boatBest ?? 0,
    wpm: saved?.wpm ?? 0,
    fish: saved?.fish ?? 0,
    night: saved?.night ?? false,
    muted: saved?.muted ?? true,
    tutorial: saved?.tutorial ?? true,
    ...me?.progress,
  };
}

export function saveRemote(userId: string, initial: Progress) {
  let stamp = initial.savedAt ?? 0;
  let last = "";
  let lastDraft: Progress["draft"] | undefined;
  let synced = 0;
  let sending = 0;
  return async (next: Progress, cloud: boolean, final: boolean) => {
    const {
      profile,
      pose,
      saved,
      collected,
      best,
      stuntBest,
      flightBest,
      boatBest,
      wpm,
      fish,
      night,
      muted,
      tutorial,
    } = next;
    const update = {
      userId,
      profile,
      pose,
      saved,
      progress: { collected, best, stuntBest, flightBest, boatBest, wpm, fish, night, muted, tutorial },
    };
    const encoded = JSON.stringify(update);
    if (encoded !== last) {
      stamp = Math.max(stamp + 1, Date.now());
    }
    if (last !== encoded || lastDraft !== next.draft) {
      if (!persist(userId, { ...next, savedAt: stamp })) return false;
      last = encoded;
      lastDraft = next.draft;
    }
    if (!cloud || userId === "guest" || stamp <= synced || (sending === stamp && !final)) return true;
    const savedAt = stamp;
    sending = savedAt;
    try {
      const response = await fetch("/api/world/me", {
        method: "PUT",
        keepalive: final,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...update, savedAt }),
      });
      if (!response.ok) return response.status === 409 && savedAt < stamp;
      synced = Math.max(synced, savedAt);
      return true;
    } catch {
      return false;
    } finally {
      if (sending === savedAt) sending = 0;
    }
  };
}

export function restingPose(pose: Pose): Pose {
  const airborne = ["glide", "plane", "helicopter"].includes(pose.mode);
  const saved = { ...pose, speed: 0, y: airborne ? pose.y : pose.mode === "boat" ? -0.18 : 0 };
  delete saved.pitch;
  delete saved.roll;
  return saved;
}
