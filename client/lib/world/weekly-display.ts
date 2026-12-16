import { CanvasTexture, SRGBColorSpace } from "three";
import type { Studio } from "./types";

type Emblem = Pick<Studio, "name" | "color" | "banner">;
type Paint = (ctx: CanvasRenderingContext2D, images: ReadonlyMap<string, HTMLImageElement>) => void;

export function standings(studios: readonly Studio[]) {
  return studios
    .filter((s) => s.rank && (s.votes ?? 0) > 0 && (!s.status || s.status === "active"))
    .sort((a, b) => Number(a.rank) - Number(b.rank))
    .slice(0, 10);
}

export function printName(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, width: number) {
  const letters = Array.from(name);
  if (ctx.measureText(name).width > width) {
    while (letters.length && ctx.measureText(letters.join("") + "…").width > width) letters.pop();
    letters.push("…");
  }
  ctx.fillText(letters.join(""), x, y, width);
}

export function emblem(
  ctx: CanvasRenderingContext2D,
  images: ReadonlyMap<string, HTMLImageElement>,
  project: Emblem,
  x: number,
  y: number,
  size: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, size * 0.2);
  ctx.clip();
  ctx.fillStyle = project.color;
  ctx.fillRect(x, y, size, size);
  const image = project.banner && images.get(project.banner);
  if (image) {
    const scale = size / Math.min(image.width, image.height);
    const w = image.width * scale,
      h = image.height * scale;
    ctx.drawImage(image, x + (size - w) * 0.5, y + (size - h) * 0.5, w, h);
  } else {
    const rgb = parseInt(project.color.slice(1), 16);
    const light = (rgb >> 16) * 0.299 + ((rgb >> 8) & 255) * 0.587 + (rgb & 255) * 0.114;
    ctx.fillStyle = light > 154 ? "#1c283a" : "#fff";
    ctx.font = "900 " + size * 0.65 + "px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(Array.from(project.name)[0]?.toUpperCase() || "M", x + size / 2, y + size * 0.535, size * 0.79);
  }
  ctx.restore();
}

export function isEmblemUrl(source: string | undefined): source is string {
  return (
    !!source &&
    (/^data:image\/(jpeg|png);base64,/.test(source) ||
      /^\/api\/world\/(studios|weeks)\/[a-z0-9-]+\/banner(?:\?v=\d+)?$/.test(source))
  );
}

export function graphic(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  let last = "";
  const images = new Map<string, HTMLImageElement>();
  const pending = new Set<HTMLImageElement>();
  function cancel() {
    for (const image of pending) image.onload = image.onerror = null;
    pending.clear();
  }

  return {
    texture,
    paint(key: string, projects: Emblem[], draw: Paint) {
      if (key === last) return;
      last = key;
      cancel();
      const sources = new Set(projects.map((p) => p.banner).filter(isEmblemUrl));
      for (const source of images.keys()) if (!sources.has(source)) images.delete(source);
      const render = () => {
        ctx.save();
        ctx.textBaseline = "middle";
        draw(ctx, images);
        ctx.restore();
        texture.needsUpdate = true;
      };
      render();
      for (const source of sources) {
        if (images.has(source)) continue;
        const image = new Image();
        pending.add(image);
        image.onload = () => {
          images.set(source, image);
          pending.delete(image);
          render();
        };
        image.onerror = () => {
          pending.delete(image);
        };
        image.src = source;
      }
    },
    dispose() {
      cancel();
      images.clear();
      texture.dispose();
    },
  };
}
