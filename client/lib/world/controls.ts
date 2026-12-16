import { clamp, idle, wrap } from "./motion";
import type { Motion } from "./motion";

export class Controls {
  private keys = new Set<string>();
  private pointer: { id: number; x: number; y: number; distance: number } | null = null;
  private pinch: { id: number; x: number; y: number } | null = null;
  private lastLook = -Infinity;
  private jump = false;
  axis = { x: 0, y: 0 };
  pitch = 0.37;
  zoom = 1;
  boost = false;
  lift = 0;
  braking = false;
  paused = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly motion: Motion,
    select: (x: number, y: number) => boolean,
    private readonly notify: (message: string) => void,
    signal: AbortSignal,
  ) {
    window.addEventListener(
      "keydown",
      (e) => {
        if (
          this.paused ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          (e.target instanceof HTMLElement && e.target.closest("input,select,textarea,[contenteditable]"))
        )
          return;
        if (!/^(Key[WASDBQC]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/.test(e.code)) return;
        if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        this.keys.add(e.code);
        if (e.code === "Space" && !e.repeat) this.jump = true;
      },
      { signal },
    );
    window.addEventListener("keyup", (e) => this.keys.delete(e.code), { signal });
    window.addEventListener(
      "blur",
      () => {
        this.releaseMouse();
        this.clear();
      },
      { signal },
    );
    signal.addEventListener("abort", () => this.releaseMouse(), { once: true });
    document.addEventListener(
      "pointerlockchange",
      () => {
        this.pointer = null;
        this.pinch = null;
        canvas.removeAttribute("data-interactive");
        if (this.paused || motion.room || document.hidden) this.releaseMouse();
      },
      { signal },
    );
    document.addEventListener(
      "mousemove",
      (e) => {
        if (!this.mouseLook || this.paused) return;
        this.look(e.movementX, e.movementY);
        this.lastLook = performance.now();
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (this.paused || this.pinch || this.mouseLook || e.button !== 0) return;
        if (this.pointer) {
          if (e.pointerType === "touch") {
            this.pointer.distance = Infinity;
            canvas.setPointerCapture(e.pointerId);
            this.pinch = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }
          return;
        }
        canvas.focus({ preventScroll: true });
        canvas.setPointerCapture(e.pointerId);
        this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, distance: 0 };
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        const p = this.pointer;
        if (!p) return;
        const q = this.pinch;
        if (q) {
          const prev = Math.hypot(q.x - p.x, q.y - p.y);
          const current = q.id === e.pointerId ? q : p;
          if (current.id !== e.pointerId) return;
          current.x = e.clientX;
          current.y = e.clientY;
          const span = Math.hypot(q.x - p.x, q.y - p.y);
          if (prev > 12 && span > 12) this.zoom = clamp((this.zoom * prev) / span, 0.52, 3.8);
          return;
        }
        if (p.id !== e.pointerId) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.distance += Math.hypot(dx, dy);
        this.look(dx, dy);
        p.x = e.clientX;
        p.y = e.clientY;
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerup",
      (e) => {
        if (this.paused || e.button !== 0) return;
        if (this.mouseLook) {
          const rect = canvas.getBoundingClientRect();
          select(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return;
        }
        if (this.pointer?.id !== e.pointerId) return;
        const tap = this.pointer.distance < 6;
        this.pointer = null;
        this.lastLook = performance.now();
        if (tap && !select(e.clientX, e.clientY) && e.pointerType === "mouse") void this.toggleMouseLook();
      },
      { signal },
    );
    canvas.addEventListener(
      "lostpointercapture",
      (e) => {
        if (this.pinch?.id === e.pointerId) this.pinch = null;
        if (this.pointer?.id === e.pointerId) this.pointer = null;
      },
      { signal },
    );
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.001), 0.52, 3.8);
      },
      { passive: false, signal },
    );
  }

  private look(dx: number, dy: number) {
    if (this.motion.room) return;
    this.motion.heading = wrap(this.motion.heading - dx * 0.005);
    this.pitch = clamp(this.pitch + dy * 0.004, -0.17, 1.22);
  }

  get mouseLook() {
    return document.pointerLockElement === this.canvas;
  }

  releaseMouse() {
    if (this.mouseLook) document.exitPointerLock();
  }

  async toggleMouseLook() {
    if (this.mouseLook) return this.releaseMouse();
    if (this.paused || this.motion.room || this.pointer) return;
    this.canvas.focus({ preventScroll: true });
    try {
      await this.canvas.requestPointerLock();
    } catch {
      this.notify("Mouse look unavailable. Drag to look around.");
    }
  }

  clear() {
    this.keys.clear();
    this.axis = { x: 0, y: 0 };
    this.lift = 0;
    this.jump = this.boost = this.braking = false;
    this.pointer = null;
    this.pinch = null;
  }

  get orbiting() {
    return !!this.pointer || performance.now() - this.lastLook < 850;
  }
  stick(x: number, y: number) {
    this.axis = { x, y };
  }
  sprint(value: boolean) {
    this.boost = value;
  }
  hop() {
    this.jump = true;
  }

  input() {
    if (this.paused) return idle;
    const key = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
    const jump = this.jump;
    this.jump = false;
    return {
      forward: clamp(this.axis.y + key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown"), -1, 1),
      right: clamp(this.axis.x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"), -1, 1),
      boost: this.boost || !!key("ShiftLeft", "ShiftRight"),
      brake: this.braking || this.keys.has("KeyB"),
      lift: clamp(this.lift + Number(this.keys.has("KeyQ")) - Number(this.keys.has("KeyC")), -1, 1),
      jump,
    };
  }
}
