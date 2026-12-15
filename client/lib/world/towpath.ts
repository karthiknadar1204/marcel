import { CatmullRomCurve3, Vector3 } from "three";

const controls = [
  [0, 28, -102],
  [79, 30, -74],
  [105, 30, 32],
  [29, 30, 108],
  [-91, 31, 82],
  [-109, 31, -32],
  [-74, 29, -90],
  [17, 28, -100],
  [100, 30, -32],
  [97, 34, 138],
  [98, 32, 313],
  [33, 29, 430],
  [-102, 30, 421],
  [-167, 43, 332],
  [-235, 65, 194],
  [-335, 65, 177],
  [-427, 65, 120],
  [-434, 65, 1],
  [-398, 65, -121],
  [-317, 65, -171],
  [-192, 65, -156],
  [-119, 40, -113],
];
const flight = new CatmullRomCurve3(
  controls.map(([x, y, z]) => new Vector3(x, y, z)),
  true,
);
flight.arcLengthDivisions = 4096;
export const tourLength = flight.getLength();
export const airspeed = 16;
export const span = 31;
export const drop = 6.2;
export const towLength = 16;
export const panels = 40;
export const seams = 8;

export function route(distance: number, out: Vector3) {
  return flight.getPointAt((((distance % tourLength) + tourLength) % tourLength) / tourLength, out);
}

export function streamer() {
  const along = new Vector3();
  const next = new Vector3();
  const edge = new Vector3();
  const side = new Vector3();
  const radial = new Vector3();
  const up = new Vector3(0, 1, 0);
  const luff = new Vector3();
  const width = panels + 1;
  const positions = new Float32Array(width * (seams + 1) * 3);
  const shades = new Float32Array(positions.length);
  const center = new Vector3();
  const top = new Vector3();
  const bottom = new Vector3();

  function update(distance: number, time: number) {
    for (let col = panels; col >= 0; col--) {
      const u = 1 - col / panels;
      const s = distance - towLength - span * u;
      route(s, edge);
      route(s + 0.25, next);
      along.subVectors(next, edge).normalize();
      side.crossVectors(along, up).normalize();
      radial.crossVectors(side, along);
      const wave = u * 11.3 - time * 5.5;
      const twist = 0.04 * Math.sin(time * 1.3) + u * 0.072 * Math.sin(wave + 0.4);
      radial.multiplyScalar(Math.cos(twist)).addScaledVector(side, Math.sin(twist));
      edge.y -= 3.1 + 1.0 * u - 0.34 * u * Math.cos(wave * 0.7);
      for (let row = 0; row <= seams; row++) {
        const v = row / seams - 0.5;
        const t = wave + v * 0.7;
        const offset = u * (0.86 * Math.sin(t) + 0.36 * Math.sin(t * 1.67 + 1.5));
        luff
          .copy(edge)
          .addScaledVector(side, offset)
          .addScaledVector(radial, -v * drop);
        const index = (row * width + col) * 3;
        luff.toArray(positions, index);
        const light = 0.95 + u * (0.11 * Math.cos(t) + 0.075 * Math.cos(t * 1.67 + 1.5));
        shades[index] = shades[index + 1] = shades[index + 2] = light;
        if (row === seams / 2 && col === panels / 2) center.copy(luff);
        if (col === panels && row === 0) top.copy(luff);
        if (col === panels && row === seams) bottom.copy(luff);
      }
    }
  }

  return { positions, shades, center, top, bottom, update };
}
