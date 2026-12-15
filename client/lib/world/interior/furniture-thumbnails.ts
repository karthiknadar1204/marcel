import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Mesh,
  type MeshLambertMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { Batch, Shapes } from "../city/shapes";
import { floor } from "./floor";
import { furnitureOptions } from "./furniture";
import { objects } from "./objects";

const width = 192;
const height = 144;
let cached: { color: string; image: string } | undefined;

export function furnitureThumbnails(color: string) {
  if (cached?.color === color) return cached.image;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!context) return "";

  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const shapes = new Shapes();
  const rug = new Group();
  const boards = floor(rug, color);
  try {
    const side = Math.ceil(Math.sqrt(furnitureOptions.length));
    renderer.setSize(side * width, side * height, false);
    renderer.setScissorTest(true);
    const scene = new Scene();
    const light = new DirectionalLight("#fff2d9", 2.12);
    light.position.set(-3, 5, 4);
    scene.add(light, new HemisphereLight("#fffaf1", "#dcc7c1", 1.98));
    const camera = new OrthographicCamera(-width / height, width / height, 1, -1, 0.1, 30);
    const bounds = new Box3();

    furnitureOptions.forEach(({ kind, w, d }, index) => {
      const object = kind === "rug" ? rug : new Group();
      if (kind === "rug") {
        boards.draw([{ kind, x: 0, z: 0, turn: 0 }]);
        const mesh = rug.children[0] as Mesh;
        const map = (mesh.material as MeshLambertMaterial).map;
        if (!map) return;
        map.repeat.set(w / 12, d / 10);
        map.offset.set((1 - w / 12) / 2, (1 - d / 10) / 2);
        mesh.scale.set(w / 12, d / 10, 1);
      } else {
        const batch = new Batch();
        objects[kind](batch, color);
        batch.finish(shapes, object);
      }
      object.rotation.set(kind === "rug" ? 0.76 : 0.34, -0.49, 0);
      bounds.setFromObject(object);
      bounds.getCenter(camera.position);
      camera.position.z += 12;
      camera.zoom =
        1.8 / Math.max(bounds.max.y - bounds.min.y, ((bounds.max.x - bounds.min.x) * height) / width);
      camera.updateProjectionMatrix();
      const x = (index % side) * width;
      const y = (side - 1 - Math.floor(index / side)) * height;
      renderer.setViewport(x, y, width, height);
      renderer.setScissor(x, y, width, height);
      scene.add(object);
      renderer.render(scene, camera);
      scene.remove(object);
    });

    cached = { color, image: canvas.toDataURL() };
    return cached.image;
  } finally {
    boards.dispose();
    shapes.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
