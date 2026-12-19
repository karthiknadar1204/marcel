import { neighbourhoodAt, lots } from "./layout";
import type { Pose, Studio } from "./types";
import type { Category } from "./weekly";

type Score = {
  voice: OscillatorType;
  beat: number;
  notes: number[];
  bass: number[];
  decay: number;
};

const scores: Record<Category | "coast", Score> = {
  coast: { voice: "sine", beat: 530, notes: [60, 64, 67, 71, 69, 64, 62, 57], bass: [36, 38], decay: 1.2 },
  saas: {
    voice: "triangle",
    beat: 330,
    notes: [60, 0, 67, 64, 0, 71, 0, 67, 62, 0, 69, 66, 0, 73, 69, 0],
    bass: [36, 40, 38, 45],
    decay: 0.5,
  },
  ai: {
    voice: "sine",
    beat: 195,
    notes: [57, 64, 72, 76, 71, 64, 76, 72, 53, 60, 67, 72, 76, 72, 67, 64],
    bass: [33, 33, 29, 29],
    decay: 0.42,
  },
  creative: {
    voice: "sine",
    beat: 425,
    notes: [64, 72, 71, 67, 69, 0, 64, 62, 60, 0, 67, 64, 69, 72, 76, 0],
    bass: [36, 41, 40, 45],
    decay: 1.05,
  },
  games: {
    voice: "square",
    beat: 155,
    notes: [67, 0, 72, 0, 76, 0, 79, 76, 69, 0, 74, 0, 77, 0, 81, 77],
    bass: [36, 43, 38, 45],
    decay: 0.12,
  },
  opensource: {
    voice: "triangle",
    beat: 365,
    notes: [0, 67, 69, 0, 74, 72, 67, 0, 0, 64, 65, 0, 69, 67, 60, 0],
    bass: [41, 43, 36, 36],
    decay: 0.8,
  },
};

const volumeKey = "marcel:world:volume";

export function radioVolume() {
  try {
    const stored = localStorage.getItem(volumeKey);
    const value = Number(stored);
    if (stored && Number.isInteger(value) && value >= 0 && value <= 100) return value;
  } catch {}
  return 65;
}

export function createAudio() {
  let level = radioVolume();
  let ctx: AudioContext | undefined;
  let loop: ReturnType<typeof setTimeout> | undefined;
  let step = 0;
  let enabled = false;
  let score = scores.coast;

  function tone(hz: number, volume: number, duration: number, voice: OscillatorType) {
    if (!ctx || level === 0 || !enabled || ctx.state !== "running") return;
    const wave = ctx.createOscillator();
    const env = ctx.createGain();
    const t = ctx.currentTime;
    wave.type = voice;
    wave.frequency.value = hz;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(Math.max(0.0001, volume * level / 65), t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    wave.connect(env).connect(ctx.destination);
    wave.start(t);
    wave.stop(t + duration);
  }

  function play() {
    if (!enabled) return;
    if (!document.hidden) {
      const note = score.notes[step % score.notes.length];
      if (note)
        tone(440 * 2 ** ((note - 69) / 12), score.voice === "square" ? 0.008 : 0.021, score.decay, score.voice);
      if (step % 4 === 0) {
        const bass = score.bass[(step / 4) % score.bass.length];
        tone(440 * 2 ** ((bass - 69) / 12), 0.035, score.beat * 0.0036, "sine");
      }
      step++;
    }
    loop = setTimeout(play, score.beat);
  }
  function toggle(on: boolean) {
    enabled = on;
    clearTimeout(loop);
    if (!on || !window.AudioContext) {
      void ctx?.suspend();
      return;
    }
    ctx ??= new AudioContext();
    void ctx.resume();
    play();
  }

  return {
    toggle,
    setVolume(value: number) {
      level = value;
      try { localStorage.setItem(volumeKey, String(value)); } catch {}
    },
    locate(pose: Pose, studios: Studio[]) {
      const studio = pose.room ? studios.find((s) => s.slug === pose.room) : undefined;
      const point = studio ? lots[studio.slot] : pose;
      const next = scores[neighbourhoodAt(point.x, point.z)?.id ?? "coast"];
      if (next !== score) {
        score = next;
        step = 0;
      }
    },
    collect() {
      tone(880, 0.08, 0.38, "sine");
      tone(1320, 0.03, 0.64, "sine");
    },
    dispose() {
      enabled = false;
      clearTimeout(loop);
      void ctx?.close();
    },
  };
}
