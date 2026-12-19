export function studioHover(
  canvas: HTMLCanvasElement,
  label: HTMLSpanElement,
  nameAt: (x: number, y: number) => string,
  signal: AbortSignal,
) {
  let pointer: PointerEvent | undefined;
  let pending = false;
  let last = 0;
  let active = "";

  function clear() {
    pointer = undefined;
    if (!active) return;
    label.hidden = true;
    canvas.removeAttribute("data-interactive");
    active = "";
  }

  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || event.buttons) return;
      pointer = event;
      pending = true;
    },
    { signal },
  );
  for (const event of ["pointerleave", "pointerdown", "pointercancel"]) {
    canvas.addEventListener(event, clear, { signal });
  }
  signal.addEventListener("abort", clear, { once: true });

  return function update(now: number, paused: boolean) {
    if (paused) return clear();
    if (!pointer || (!pending && now - last < 90)) return;
    last = now;
    const { clientX: x, clientY: y } = pointer;
    const name = nameAt(x, y);
    if (name === active && !pending) return;
    pending = false;
    if (name !== active) {
      active = name;
      label.textContent = name;
      label.hidden = !name;
      canvas.toggleAttribute("data-interactive", !!name);
    }
    if (!name) return;
    const left = x > innerWidth / 2;
    const above = y > innerHeight / 2;
    label.style.transform = `translate(${x + (left ? -14 : 14)}px, ${y + (above ? -12 : 16)}px) translate(${left ? "-100%" : "0"}, ${above ? "-100%" : "0"})`;
  };
}
