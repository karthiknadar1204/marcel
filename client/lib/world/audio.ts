const notes = [261.63, 329.63, 392, 493.88, 440, 329.63, 293.66, 220];
export function createAudio() {
  let ctx: AudioContext | undefined;
  let loop: ReturnType<typeof setInterval> | undefined;
  let step = 0;
  let enabled = false;

  function tone(hz: number, volume: number, duration: number) {
    if (!ctx || !enabled || ctx.state !== "running") return;
    const wave = ctx.createOscillator();
    const env = ctx.createGain();
    const t = ctx.currentTime;
    wave.type = "sine";
    wave.frequency.value = hz;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    wave.connect(env).connect(ctx.destination);
    wave.start(t);
    wave.stop(t + duration);
  }

  function toggle(on: boolean) {
    enabled = on;
    clearInterval(loop);
    if (!on || !window.AudioContext) return;
    ctx ??= new AudioContext();
    void ctx.resume();
    loop = setInterval(() => {
      if (document.hidden) return;
      tone(notes[step % notes.length], 0.019, 1.2);
      if (step % 4 === 0) tone(notes[step % notes.length] / 4, 0.032, 1.85);
      step++;
    }, 530);
  }

  return {
    toggle,
    collect() {
      tone(880, 0.08, 0.38);
      tone(1320, 0.03, 0.64);
    },
    dispose() {
      clearInterval(loop);
      void ctx?.close();
    },
  };
}
