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

export class AutoResolution {
  private steady = 0;
  private slow = 0;
  private beforeCut = 0;
  private limited = false;

  constructor(readonly ceiling: number, public scale = ceiling) {}

  sample(fps: number, slowShare: number) {
    this.steady = fps >= 56 && slowShare < 0.025 ? this.steady + 1 : 0;
    this.slow = fps < 48 || slowShare > 0.15 ? this.slow + 1 : 0;
    if (this.steady >= 3) {
      this.steady = this.beforeCut = 0;
      this.limited = false;
      this.scale = Math.min(this.ceiling, this.scale + 0.1);
    }
    if (this.slow < 2 || this.limited) return this.scale;
    this.slow = 0;
    if (this.beforeCut && fps < this.beforeCut * 1.08) {
      this.limited = true;
      this.scale = Math.min(this.ceiling, this.scale + 0.2);
    } else {
      this.beforeCut = fps;
      this.scale = Math.max(Math.min(1, this.ceiling), this.scale - 0.2);
    }
    return this.scale;
  }
}

export function createViewport(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const canvas = renderer.domElement;
  let mode = qualityPreference();
  let resolution = Math.min(window.devicePixelRatio, 1.6);
  let auto = new AutoResolution(resolution);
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
    resolution = Math.min(window.devicePixelRatio, mode === "Battery saver" ? 1 : mode === "High detail" ? 2 : 1.6);
    auto = new AutoResolution(resolution);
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
      resolution = auto.sample(fps, slowShare);
      if (before !== resolution) resize();
    },
    dispose() { observer.disconnect(); },
  };
}
