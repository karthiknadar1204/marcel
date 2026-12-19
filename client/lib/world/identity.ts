import type { Studio } from "./types";

const marks = new Map([
  ["threejs.org", "threedotjs"],
  ["bun.sh", "bun"],
  ["nextjs.org", "nextdotjs"],
  ["orm.drizzle.team", "drizzle"],
  ["hono.dev", "hono"],
  ["ui.shadcn.com", "shadcnui"],
]);

function hostname(url: string) {
  return URL.parse(url.includes("://") ? url : "https://" + url)?.hostname.replace(/^www\./, "") ?? "";
}

function seedFor(host: string) {
  let seed = 5381;
  for (const c of host) seed = Math.imul(seed, 33) ^ c.charCodeAt(0);
  return seed >>> 0;
}

const ink = ["#28637a", "#287466", "#aa594b", "#785780", "#40639b", "#ad6137", "#376458", "#9e4766"];

export function studioColor(url: string) {
  return ink[seedFor(hostname(url)) % ink.length];
}

export function studioLogo({ url, banner }: Pick<Studio, "url" | "banner">) {
  if (
    banner &&
    /^(data:image\/(?:jpeg|png);base64,|\/api\/world\/(?:studios|weeks|designs)\/[a-z0-9-]+\/banner(?:\?v=\d+)?$)/.test(
      banner,
    )
  )
    return banner;
  const host = hostname(url);
  if (!host) return;
  const mark = marks.get(host);
  if (mark) return "/world/" + mark + ".svg";
  const seed = seedFor(host);
  const motifs = [
    '<circle cx="16" cy="16" r="13"/>',
    '<path d="M2 30A28 28 0 0 1 30 2v28Z"/>',
    '<path d="M16 0 32 16 16 32 0 16Z"/>',
    '<path d="M0 0h32L0 32Z"/>',
    '<rect width="31" height="31" rx="8"/>',
  ];
  const shapes = Array.from({ length: 4 }, (_, i) => {
    const value = seed >>> (i * 7);
    const tone = i % 3 ? ink[value % ink.length] : studioColor(url);
    return (
      '<g fill="' +
      tone +
      '" transform="translate(' +
      (i % 2 ? 49 : 15) +
      " " +
      (i > 1 ? 49 : 15) +
      ") rotate(" +
      (value % 4) * 90 +
      ' 16 16)">' +
      motifs[(value >>> 2) % motifs.length] +
      "</g>"
    );
  });
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#fffdf4"/>' +
    shapes.join("") +
    "</svg>";
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

export function artworkColor(pixels: Uint8ClampedArray) {
  let strongest = 0;
  let chosen: string | undefined;
  for (let i = 0; i < pixels.length; i += 64) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    const contrast = Math.max(r, g, b) - Math.min(r, g, b);
    const weight = contrast * pixels[i + 3];
    if (weight <= strongest || contrast < 32) continue;
    strongest = weight;
    const darken = Math.min(1, 110 / (r * 0.3 + g * 0.59 + b * 0.11));
    chosen =
      "#" +
      [r, g, b]
        .map((c) =>
          Math.round(c * darken)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
  }
  return chosen;
}

export async function siteArtwork(address: string) {
  const url = new URL(address);
  if (
    url.protocol !== "https:" ||
    url.port ||
    !/^[a-z\d.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
    /\.(localhost|invalid|test|local|internal|example)$/i.test(url.hostname) ||
    marks.has(hostname(address))
  )
    return;
  const response = await fetch(new URL("/favicon.ico", url.origin), {
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal: AbortSignal.timeout(1200),
  });
  if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("image/")) return;
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 131072) {
      await reader.cancel();
      return;
    }
    chunks.push(new Uint8Array(value));
  }
  const icon = await createImageBitmap(new Blob(chunks), { resizeWidth: 112, resizeHeight: 112 });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 152;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fffdf4";
  ctx.fillRect(0, 0, 152, 152);
  ctx.drawImage(icon, 20, 20);
  icon.close();
  return {
    banner: canvas.toDataURL("image/jpeg", 0.86),
    color: artworkColor(ctx.getImageData(0, 0, 152, 152).data),
  };
}
