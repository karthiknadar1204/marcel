import type { PerspectiveCamera, WebGLRenderer } from "three";

export const qualityModes = ["Auto", "Battery saver", "High detail"] as const;
export type Quality = typeof qualityModes[number];
const key = "marcel:world:quality";

export function qualityPreference(): Quality {
  try {
    const value = localStorage.getItem(key);
    return qualityModes.find(mode => mode === value) ?? "Auto";
  } catch { return "Auto"; }
}

export function createViewport(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const canvas = renderer.domElement;
  let mode = qualityPreference();
  let resolution = Math.min(window.devicePixelRatio, 1.6);
  let steady = 0;
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const cap = mode === "Battery saver" ? 960000 : mode === "High detail" ? 4800000 : 3200000;
    const scale = Math.min(resolution, Math.sqrt(cap / (width * height)));
    if (canvas.width !== Math.floor(width * scale) || canvas.height !== Math.floor(height * scale)) {
      renderer.setDrawingBufferSize(width, height, scale);
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  function choose(next: Quality) {
    mode = next;
    steady = 0;
    resolution = Math.min(window.devicePixelRatio, mode === "Battery saver" ? 1 : mode === "High detail" ? 2 : 1.6);
    resize();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  choose(mode);
  return {
    setQuality(next: Quality) {
      choose(next);
      try { localStorage.setItem(key, next); } catch {}
    },
    adapt(fps: number, slowShare: number) {
      if (mode !== "Auto") return;
      const before = resolution;
      steady = fps >= 56 && slowShare < 0.025 ? steady + 1 : 0;
      if (fps < 45 || slowShare > 0.15) resolution = Math.max(0.7, resolution - 0.18);
      if (steady >= 3) resolution = Math.min(window.devicePixelRatio, 1.6, resolution + 0.08);
      if (before !== resolution) {
        steady = 0;
        resize();
      }
    },
    dispose() { observer.disconnect(); },
  };
}
