import { frameFor } from "./artwork";
import type { Furniture } from "../types";

export async function prepareArtwork(file: File, kind: Furniture["kind"]) {
  const frame = frameFor(kind);
  if (!frame) throw new Error("Choose a desk, screen, rug or poster.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error("Choose a JPEG, PNG or WebP under 8 MB.");
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("Unable to open that image.");
  });
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to resize the image.");
    for (const size of [384, 256, 160]) {
      const ratio = size / Math.max(frame.w, frame.h);
      canvas.width = Math.round(frame.w * ratio);
      canvas.height = Math.round(frame.h * ratio);
      const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.fillStyle = "#fffcf4";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      for (const quality of [0.86, 0.66, 0.48]) {
        const jpeg = canvas.toDataURL("image/jpeg", quality);
        if (jpeg.length <= 20 * 1024) return jpeg;
      }
    }
    throw new Error("Choose a smaller image.");
  } finally {
    image.close();
  }
}
