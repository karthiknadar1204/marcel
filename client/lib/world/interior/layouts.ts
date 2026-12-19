import type { Furniture } from "../types";
import { defaultFurniture } from "./furniture";

const arcade: Furniture[] = [
  { kind: "arcade", x: -4.75, z: -4, turn: 0 },
  { kind: "arcade", x: -3.25, z: -4, turn: 0 },
  { kind: "arcade", x: 3.25, z: -4, turn: 0 },
  { kind: "arcade", x: 4.75, z: -4, turn: 0 },
  { kind: "speaker", x: -2, z: -4.25, turn: 0 },
  { kind: "speaker", x: 2, z: -4.25, turn: 0 },
  { kind: "rug", x: -3.5, z: 1.25, turn: 0 },
  { kind: "sofa", x: -4.75, z: 1.25, turn: 3 },
  { kind: "table", x: -2.75, z: 1.25, turn: 1 },
  { kind: "planter", x: -3.5, z: 4, turn: 2 },
  { kind: "counter", x: 3.5, z: 0.25, turn: 0 },
  { kind: "bench", x: 3.5, z: 2, turn: 0 },
  { kind: "plant", x: 5, z: 4, turn: 0 },
  { kind: "lamp", x: 5.25, z: -1.25, turn: 0 },
];
const gallery: Furniture[] = [
  { kind: "plant", x: -5, z: -4, turn: 0 },
  { kind: "plant", x: 5, z: -4, turn: 0 },
  { kind: "screen", x: -5.25, z: 0, turn: 3 },
  { kind: "screen", x: 5.25, z: 0, turn: 1 },
  { kind: "pedestal", x: -3, z: -2.5, turn: 0 },
  { kind: "pedestal", x: 3, z: -2.5, turn: 0 },
  { kind: "pedestal", x: -3, z: 2.5, turn: 0 },
  { kind: "pedestal", x: 3, z: 2.5, turn: 0 },
  { kind: "rug", x: 0, z: -1, turn: 0 },
  { kind: "bench", x: -2.75, z: 0, turn: 3 },
  { kind: "bench", x: 2.75, z: 0, turn: 1 },
  { kind: "lamp", x: -5, z: 4, turn: 0 },
  { kind: "lamp", x: 5, z: 4, turn: 0 },
];

const lab: Furniture[] = [
  { kind: "desk", x: -3.5, z: -2, turn: 0 },
  { kind: "chair", x: -3.5, z: -0.5, turn: 2 },
  { kind: "desk", x: 3.5, z: -2, turn: 0 },
  { kind: "chair", x: 3.5, z: -0.5, turn: 2 },
  { kind: "lamp", x: -5.25, z: -4, turn: 0 },
  { kind: "lamp", x: 5.25, z: -4, turn: 0 },
  { kind: "pedestal", x: -3, z: -4, turn: 0 },
  { kind: "pedestal", x: 3, z: -4, turn: 0 },
  { kind: "rug", x: -3.25, z: 2.75, turn: 0 },
  { kind: "sofa", x: -3.25, z: 3.5, turn: 2 },
  { kind: "screen", x: 5.25, z: 2.5, turn: 1 },
  { kind: "bench", x: 2, z: 2.5, turn: 3 },
];

const makerspace: Furniture[] = [
  { kind: "shelf", x: -4, z: -4.25, turn: 0 },
  { kind: "shelf", x: 4, z: -4.25, turn: 0 },
  { kind: "poster", x: -5.25, z: -2, turn: 3 },
  { kind: "counter", x: 4.5, z: -1, turn: 1 },
  { kind: "bench", x: 2.5, z: -1, turn: 3 },
  { kind: "rug", x: -3.5, z: 1.25, turn: 0 },
  { kind: "table", x: -3.5, z: 1.25, turn: 0 },
  { kind: "sofa", x: -3.5, z: -0.25, turn: 0 },
  { kind: "sofa", x: -3.5, z: 2.75, turn: 2 },
  { kind: "lamp", x: -5, z: 4.25, turn: 0 },
  { kind: "planter", x: 3.5, z: 1.25, turn: 0 },
  { kind: "desk", x: 3.5, z: 2.5, turn: 0 },
  { kind: "chair", x: 3.5, z: 4, turn: 2 },
];

export const layouts: { name: string; pieces: Furniture[]; category?: string }[] = [
  { name: "Workspace", pieces: defaultFurniture, category: "saas" },
  { name: "Arcade lounge", pieces: arcade, category: "games" },
  { name: "Gallery", pieces: gallery, category: "creative" },
  { name: "Demo lab", pieces: lab, category: "ai" },
  { name: "Makerspace", pieces: makerspace, category: "opensource" },
  { name: "Empty studio", pieces: [] },
];
