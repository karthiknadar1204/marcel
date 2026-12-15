import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { loadPref, savePref } from './prefs';

const KEY = 'ml_motion';
const osReduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let enabled = loadPref<boolean | null>(KEY, null) ?? !osReduced;
const listeners = new Set<() => void>();

function apply() {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('ml-motion', enabled);
}
apply();

export function setMotion(on: boolean) {
  enabled = on;
  savePref(KEY, on);
  apply();
  listeners.forEach((l) => l());
}

export function useMotion() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
    () => false,
  );
}

export function useChartAnim() {
  const on = useMotion();
  return useMemo(
    () => ({
      line: { isAnimationActive: on, animationDuration: 1100, animationEasing: 'ease-out' } as const,
      bar: { isAnimationActive: on, animationDuration: 700, animationBegin: 150, animationEasing: 'ease-out' } as const,
    }),
    [on],
  );
}

export function useCountUp(target: number, duration = 900) {
  const on = useMotion();
  const shown = useRef(on ? 0 : target);
  const [value, setValue] = useState(on ? 0 : target);
  useEffect(() => {
    if (!on || !Number.isFinite(target)) {
      shown.current = target;

      return;
    }
    const from = shown.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      shown.current = from + (target - from) * (1 - (1 - k) ** 3);
      setValue(k === 1 ? target : shown.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, on]);
  return on && Number.isFinite(target) ? value : target;
}
