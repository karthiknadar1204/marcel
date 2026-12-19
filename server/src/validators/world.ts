import { imageSize } from 'image-size';
import { parse } from 'tldts';
import { z } from 'zod';

const plotsPerDistrict = 32;
const maxSlot = 2 ** 31 - 1;
export const district = z.int().min(0).max(Math.floor(maxSlot / plotsPerDistrict));
const color = z.string().regex(/^#[\da-f]{6}$/i);
const text = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\p{Cc}\p{Cf}]+$/u);
export const slug = z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const room = z.union([z.literal(''), slug]);
const indoors = z.object({ x: z.number().min(-6).max(6), z: z.number().min(-5).max(5) });
function rasterImage(bytesLimit: number, sideLimit: number) {
  return z.string().max(bytesLimit).refine(value => {
    if (!value) return true;
    const file = /^data:image\/(jpeg|png);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
    if (!file) return false;
    try {
      const bytes = Buffer.from(file[2], 'base64');
      const { width, height, type } = imageSize(bytes);
      return (type === 'jpg' ? 'jpeg' : type) === file[1] &&
        width > 0 && width <= sideLimit && height > 0 && height <= sideLimit;
    } catch {
      return false;
    }
  });
}

const image = rasterImage(48 * 1024, 1024);
const exhibitUrl = z.string()
  .max(512)
  .regex(/^https:\/\/[^\s\p{Cc}\p{Cf}\\]+$/iu)
  .pipe(z.url({ protocol: /^https$/, hostname: z.regexes.domain }))
  .refine((value) => {
    const url = URL.parse(value);
    return !!url && !url.port && !url.username && !url.password && parse(url.hostname).isIcann;
  });

const furniture = z.strictObject({
  ...indoors.shape,
  kind: z.enum([
    'desk', 'sofa', 'plant', 'shelf', 'lamp', 'table', 'rug', 'chair',
    'bed', 'arcade', 'planter', 'screen', 'speaker', 'counter', 'bench', 'pedestal', 'poster',
  ]),
  turn: z.int().min(0).max(3),
  color: color.optional(),
  scale: z.number().min(0.5).max(1.5).optional(),
  note: text(160).optional(),
  url: exhibitUrl.optional(),
  image: rasterImage(20 * 1024, 512).min(1).optional(),
}).refine(item => !item.image || ['desk', 'rug', 'poster', 'screen'].includes(item.kind));
const layout = z.array(furniture).max(24)
  .refine(items => items.filter(item => item.image).length <= 3)
  .refine(items => items.filter(item => item.note || item.url).length <= 6);

const externalUrl = z.string().trim().max(1024).transform((value, ctx) => {
  const url = URL.parse(value);
  const host = url?.hostname.replace(/\.$/, '');
  const domain = host && parse(host);
  if (!url || !host || !domain || !z.hostname().max(244).safeParse(host).success ||
      url.protocol !== 'https:' || url.port || url.username || url.password || url.hash || url.search ||
      !domain.isIcann || !domain.domain || host.endsWith('.cloudfront.net') || host.endsWith('.on.aws')) {
    ctx.addIssue({ code: 'custom', message: 'Enter a public HTTPS URL without credentials, a port, query or fragment.' });
    return z.NEVER;
  }
  return 'https://' + host + url.pathname.replace(/\/+$/, '');
});

export const profile = z.strictObject({
  name: text(24), color, hair: color, skin: color, style: text(32), photo: image,
  companion: z.enum(['none', 'sky', 'mint', 'coral']).optional(),
  shareRecords: z.boolean().optional(),
});

const tilt = z.number().min(-7).max(7);
const rampHeight = z.number().min(-1).max(16);
const indoorPose = indoors.extend({
  y: z.number().min(-1).max(5),
  speed: z.number().min(-10).max(30),
});
const coordinate = z.number().min(-520).max(520);
const position = z.strictObject({
  x: coordinate, z: coordinate,
  carColor: color.optional(),
  yaw: z.number().min(-1e6).max(1e6),
  pitch: tilt.optional(), roll: tilt.optional(),
  speed: z.number().min(-10).max(48),
  emote: z.enum(['', 'wave', 'dance', 'sit', 'cheer']),
  district, room: z.literal('').optional(),
});
export const pose = z.discriminatedUnion('mode', [
  position.extend({ mode: z.enum(['walk', 'skate', 'car']), y: rampHeight, room: room.optional() }),
  position.extend({ mode: z.literal('boat'), y: z.number().min(-1).max(5), room: room.optional() }),
  position.extend({ mode: z.literal('surf'), y: rampHeight }),
  position.extend({ mode: z.enum(['plane', 'helicopter']), y: z.number().min(-1).max(72) }),
  position.extend({
    mode: z.literal('glide'),
    y: z.number().min(0).max(64),
    speed: z.number().min(0).max(28),
  }),
]).refine(p => !p.room || indoorPose.safeParse(p).success);

export const recordMetric = z.enum(['best', 'flightBest', 'boatBest', 'stuntBest', 'fish', 'wpm']);
export type RecordMetric = z.infer<typeof recordMetric>;

const progress = z.strictObject({
  collected: z.array(z.int().nonnegative()).max(4096),
  best: z.number().nonnegative(), fish: z.int().nonnegative(),
  stuntBest: z.int().nonnegative().optional(), flightBest: z.number().nonnegative().optional(),
  boatBest: z.number().nonnegative().optional(), wpm: z.int().min(0).max(400).optional(),
  night: z.boolean(), muted: z.boolean(), tutorial: z.boolean(),
});

const playerState = z.strictObject({
  profile, pose, progress, saved: z.array(slug).max(512).transform(values => Array.from(new Set(values))),
});
export const playerUpdate = z.union([
  playerState.extend({ userId: text(128), savedAt: z.int().positive() }),
  playerState.partial().extend({ userId: text(128) }).refine(update => Object.keys(update).length > 1),
]);

export const categories = ['saas', 'ai', 'creative', 'games', 'opensource'] as const;
export const guide = z.strictObject({
  maker: text(48).optional(),
  update: text(160).optional(),
  lookingFor: text(120).optional(),
  canHelp: text(120).optional(),
  tags: z.array(text(24)).max(5).optional(),
});
export type StudioGuide = z.infer<typeof guide>;
export const studioDesign = z.strictObject({
  name: text(60), description: z.union([z.literal(''), text(200)]), category: z.enum(categories), color,
  guide: guide.nullish(), banner: image.optional(), furniture: layout.nullish(),
});
export const studioPatch = studioDesign.partial().refine(change => Object.keys(change).length > 0);
export const studioCreate = z.union([
  studioDesign.extend({ projectId: z.uuid() }),
  studioDesign.extend({ url: externalUrl }),
]);
export const studioVote = z.strictObject({ startsAt: z.iso.datetime() });
export const studioEvent = z.strictObject({ kind: z.enum(['visit', 'click', 'report']), visitor: z.uuid() });

export const worldMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('join'), profile, pose }),
  z.strictObject({ type: z.literal('move'), pose }),
  z.strictObject({ type: z.literal('chat'), text: text(200) }),
  z.strictObject({ type: z.literal('ping') }),
]);

export type Category = (typeof categories)[number];
export type WorldProgress = z.infer<typeof progress>;
export type Furniture = z.infer<typeof furniture>;
export type PlayerPose = z.infer<typeof pose>;
export type PlayerProfile = z.infer<typeof profile>;
export type PlayerState = z.infer<typeof playerState>;
export type PlayerUpdate = z.infer<typeof playerUpdate>;
export type StudioCreate = z.infer<typeof studioCreate>;
export type StudioDesign = z.infer<typeof studioPatch>;
export type StudioEvent = z.infer<typeof studioEvent>;
export type WorldMessage = z.infer<typeof worldMessage>;
