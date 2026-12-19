import { z } from "zod";

const color = z.string().regex(/^#[a-f0-9]{6}$/i);
export const photoSchema = z.union([
  z.literal(""),
  z
    .string()
    .max(49152)
    .regex(/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/=]+$/),
]);
export const profileSchema = z.object({
  name: z.string().trim().min(1).max(24),
  color,
  hair: color,
  skin: color,
  style: z.string().max(32),
  photo: photoSchema,
  companion: z.enum(["none", "sky", "mint", "coral"]).optional(),
  shareRecords: z.boolean().optional(),
});

export const poseSchema = z.object({
  room: z.string().max(80).optional(),
  x: z.number().min(-520).max(520),
  y: z.number().min(-1).max(72),
  z: z.number().min(-520).max(520),
  yaw: z.number(),
  carColor: color.optional(),
  pitch: z.number().min(-7).max(7).optional(),
  roll: z.number().min(-7).max(7).optional(),
  speed: z.number().min(-10).max(48),
  mode: z.enum(["walk", "car", "skate", "boat", "glide", "plane", "helicopter", "surf"]),
  emote: z.enum(["", "dance", "wave", "sit", "cheer"]),
  district: z.int().min(0).max(99),
});

export const maxExhibits = 6;
export const exhibitUrl = z.string()
  .max(512)
  .regex(/^https:\/\/[^\s\p{Cc}\p{Cf}\\]+$/iu)
  .pipe(z.url({ protocol: /^https$/, hostname: z.regexes.domain }))
  .refine((value) => {
    const url = URL.parse(value);
    return !!url && !url.port && !url.username && !url.password;
  });

export const furnitureSchema = z.object({
  kind: z.enum([
    "desk",
    "sofa",
    "plant",
    "shelf",
    "lamp",
    "table",
    "rug",
    "chair",
    "bed",
    "arcade",
    "planter",
    "screen",
    "speaker",
    "counter",
    "bench",
    "pedestal",
    "poster",
  ]),
  x: z.number().min(-6).max(6),
  z: z.number().min(-5).max(5),
  turn: z.int().min(0).max(3),
  color: color.optional(),
  scale: z.number().min(0.5).max(1.5).optional(),
  note: z.string().trim().min(1).max(160).regex(/^[^\p{Cc}\p{Cf}]+$/u).optional(),
  url: exhibitUrl.optional(),
  image: z.union([
    z.string().max(20 * 1024).regex(/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/]+={0,2}$/),
    z.string().max(150).regex(/^\/api\/world\/studios\/[a-z0-9-]+\/art\/(?:[0-9]|1[0-9]|2[0-3])\?v=\d+$/),
  ]).optional(),
}).refine((item) => !item.image || ["desk", "rug", "poster", "screen"].includes(item.kind));
export const layoutSchema = z.array(furnitureSchema).max(24)
  .refine((items) => items.filter((item) => item.image).length <= 3)
  .refine((items) => items.filter((item) => item.note || item.url).length <= maxExhibits);
export type Furniture = z.infer<typeof furnitureSchema>;
export const guideSchema = z.object({
  maker: z.string().max(48).optional(),
  update: z.string().max(160).optional(),
  lookingFor: z.string().max(120).optional(),
  canHelp: z.string().max(120).optional(),
  tags: z.array(z.string().max(24)).max(5).optional(),
});
export type StudioGuide = z.infer<typeof guideSchema>;
export const studioSchema = z.object({
  guide: guideSchema.nullish(),
  publishedAt: z.iso.datetime().optional(),
  furniture: layoutSchema.nullish(),
  slug: z.string(),
  slot: z.int().nonnegative(),
  name: z.string(),
  url: z.url({ protocol: /^https$/ }),
  description: z.string(),
  category: z.string(),
  color,
  visits: z.number(),
  clicks: z.number(),
  mine: z.boolean(),
  hosted: z.boolean(),
  projectId: z.string().nullable(),
  verified: z.boolean().optional(),
  votes: z.int().nonnegative().optional(),
  rank: z.int().positive().nullish(),
  voted: z.boolean().optional(),
  status: z.enum(["active", "queued", "past"]).optional(),
  queuePosition: z.int().positive().nullish(),
  banner: z.string().optional(),
});

const standingSchema = studioSchema
  .pick({ slug: true, name: true, url: true, color: true, category: true, banner: true })
  .extend({
    votes: z.int().nonnegative(),
    rank: z.int().positive(),
  });
const weekSchema = z.object({
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  queued: z.int().nonnegative(),
});
const archiveSchema = z.object({ startsAt: z.iso.datetime(), standings: z.array(standingSchema) });
export type Standing = z.infer<typeof standingSchema>;
export type Winner = Pick<Standing, "slug" | "name" | "url" | "color" | "votes" | "banner"> & { week: string };
export type Archive = z.infer<typeof archiveSchema>;
export const worldSchema = z.object({
  week: weekSchema.optional(),
  mine: z.array(studioSchema).optional(),
  history: z.array(archiveSchema).optional(),
  studios: z.array(studioSchema),
  me: z
    .object({
      id: z.string(),
      name: z.string(),
      workspaceSlug: z.string(),
      profile: profileSchema.nullable(),
      pose: poseSchema.nullable(),
      saved: z.array(z.string()),
      savedAt: z.number().optional(),
      progress: z
        .object({
          collected: z.array(z.number()),
          best: z.number(),
          boatBest: z.number().optional(),
          wpm: z.number().optional(),
          flightBest: z.number().optional(),
          stuntBest: z.number().optional(),
          fish: z.number(),
          night: z.boolean(),
          muted: z.boolean(),
          tutorial: z.boolean(),
        })
        .nullish(),
      projects: z.array(z.object({ id: z.string(), name: z.string(), url: z.string() })),
    })
    .nullable(),
});

export type Profile = z.infer<typeof profileSchema>;
export type Pose = z.infer<typeof poseSchema>;
export type Studio = z.infer<typeof studioSchema>;
export type World = z.infer<typeof worldSchema>;
export type Point = Pick<Pose, "x" | "z">;
export type Obstacle = Point & { w: number; d: number; height?: number };
export type Player = { id: string; pose: Pose; profile: Profile };
