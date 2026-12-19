import { distance } from "./layout";
import type { Point } from "./types";

type Step = Point & { previous?: Step; cost: number; estimate: number };
type Walkable = (x: number, z: number) => boolean;

function lineClear(a: Point, b: Point, walkable: Walkable) {
  const count = Math.ceil(distance(a, b) * 4);
  for (let i = 1; i <= count; i++) {
    if (!walkable(a.x + ((b.x - a.x) * i) / count, a.z + ((b.z - a.z) * i) / count)) return false;
  }
  return true;
}

function corners(last: Step, goal: Point, walkable: Walkable) {
  const route = [goal];
  let next = goal;
  let step = last;
  while (step.previous) {
    if (!lineClear(step.previous, next, walkable)) {
      next = { x: step.x, z: step.z };
      route.unshift(next);
    }
    step = step.previous;
  }
  return route;
}

export function walkingRoute(start: Point, goal: Point, walkable: Walkable): Point[] {
  if (!(distance(start, goal) <= 90) || !walkable(goal.x, goal.z)) return [];
  if (lineClear(start, goal, walkable)) return [goal];

  const origin: Step = { x: start.x, z: start.z, cost: 0, estimate: distance(start, goal) };
  const queue = [origin];
  const costs = new Map<number, number>([[0, 0]]);
  const key = (x: number, z: number) => Math.round(x - start.x) + 512 * Math.round(z - start.z);
  for (let budget = 1600; budget > 0 && queue.length; budget--) {
    let best = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].estimate < queue[best].estimate) best = i;
    }
    const current = queue[best];
    queue[best] = queue[queue.length - 1];
    queue.pop();
    if (current.cost !== costs.get(key(current.x, current.z))) continue;
    if (distance(current, goal) <= 1.5 && lineClear(current, goal, walkable)) return corners(current, goal, walkable);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const x = current.x + dx;
        const z = current.z + dz;
        const id = key(x, z);
        const cost = current.cost + Math.hypot(dx, dz);
        if (cost >= (costs.get(id) ?? Infinity)) continue;
        if (!walkable(x, z)) {
          costs.set(id, -1);
          continue;
        }
        if (dx && dz && (!walkable(current.x, z) || !walkable(x, current.z))) continue;
        const estimate = cost + 1.16 * Math.hypot(goal.x - x, goal.z - z);
        queue.push({ x, z, cost, estimate, previous: current });
        costs.set(id, cost);
      }
    }
  }
  return [];
}
