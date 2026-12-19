import { Scene } from "three";
import { createAirshow } from "./airshow";
import { atmosphere } from "./atmosphere";
import { createAwards } from "./awards";
import { createCity } from "./city";
import { createCrowd } from "./crowd";
import { recreation } from "./recreation";
import type { Studio } from "./types";

export function createOutdoors(studios: Studio[]) {
  const scene = new Scene();
  const sky = atmosphere(scene);
  const city = createCity(scene, studios);
  const activities = recreation(scene);
  const awards = createAwards(scene, city.obstacles);
  const airshow = createAirshow(scene);
  const crowd = createCrowd(scene, city.obstacles);
  return {
    scene, sky, city, activities, awards, airshow, crowd,
    dispose() {
      crowd.dispose();
      activities.dispose();
      airshow.dispose();
      awards.dispose();
      city.dispose();
      sky.dispose();
    },
  };
}
