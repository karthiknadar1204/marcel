import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace, type Group } from "three";

export const reactions = [
  ["👋", "Wave hello"], ["👏", "Applaud"], ["❤", "Send a heart"],
  ["💡", "Great idea"], ["🎉", "Celebrate"], ["🔥", "Fire"],
] as const;

export function createReaction(root: Group) {
  let bubble: Sprite | undefined;
  let start = 0;
  function clear() {
    if (!bubble) return;
    bubble.removeFromParent();
    bubble.material.map?.dispose();
    bubble.material.dispose();
    bubble = undefined;
  }
  return {
    clear,
    show(text: string) {
      if (!reactions.some(([symbol]) => text === symbol)) return;
      clear();
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fffdf6";
      ctx.beginPath();
      ctx.arc(64, 64, 61, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = "#e35b52";
      ctx.font = "72px system-ui";
      ctx.fillText(text, 64, 88);
      const texture = new CanvasTexture(c);
      texture.colorSpace = SRGBColorSpace;
      bubble = new Sprite(new SpriteMaterial({ map: texture, depthWrite: false }));
      root.add(bubble);
      start = performance.now();
    },
    animate(height: number) {
      if (!bubble) return;
      const age = (performance.now() - start) / 2400;
      if (age >= 1) return clear();
      bubble.position.y = height + age * 0.9;
      bubble.scale.setScalar(Math.min(1, age * 15) * 1.12);
      bubble.material.opacity = Math.min(1, 4 * (1 - age));
    },
  };
}
