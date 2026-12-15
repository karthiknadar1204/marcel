export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export type Input = {
  forward: number;
  right: number;
  boost: boolean;
  jump: boolean;
  brake: boolean;
  lift?: number;
};
export const idle: Input = { forward: 0, right: 0, boost: false, jump: false, brake: false };
