import * as T from "three";

export function atmosphere(scene: T.Scene) {
  const sky = new T.SphereGeometry(350, 64, 40);
  const color = new T.Color();
  const pos = sky.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  sky.setAttribute("color", colors);
  const material = new T.MeshBasicMaterial({
    side: T.BackSide,
    vertexColors: true,
    fog: false,
    depthWrite: false,
  });
  const dome = new T.Mesh(sky, material);
  dome.renderOrder = -10;
  const axis = new T.Vector3(-0.68, 0.4, 0.69).normalize();
  const disc = new T.Mesh(new T.CircleGeometry(10, 36), new T.MeshBasicMaterial({ fog: false }));
  disc.position.copy(axis).multiplyScalar(225);
  disc.lookAt(0, 0, 0);
  disc.name = "Sun and moon";
  dome.add(disc);
  const sun = new T.DirectionalLight();
  sun.position.set(-27, 60, 27);
  const fill = new T.HemisphereLight();
  const haze = new T.Fog(0xe6f0ed, 72, 158);
  scene.fog = haze;
  scene.add(sun, fill, dome);

  const stars = new T.BufferGeometry();
  const points = [];
  for (let i = 0; i < 450; i++) {
    const theta = i * 2.39996,
      y = i / 450,
      radius = Math.sqrt(1 - y * y);
    points.push(240 * radius * Math.cos(theta), 240 * y, 240 * radius * Math.sin(theta));
  }
  stars.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  const twinkle = new T.PointsMaterial({ size: 0.95, fog: false, color: 0xfff6de });
  const field = new T.Points(stars, twinkle);
  dome.add(field);

  const clouds = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ vertexColors: true, fog: false }),
    48,
  );
  const banks = clouds.geometry.attributes.position;
  const tints = new T.BufferAttribute(new Float32Array(banks.count * 3), 3);
  const top = new T.Color(0xfffcf1);
  for (let i = 0; i < banks.count; i++) {
    color.set(0xcadbe5).lerp(top, T.MathUtils.smoothstep(banks.getY(i), -1, 0.25));
    tints.setXYZ(i, color.r, color.g, color.b);
  }
  clouds.geometry.setAttribute("color", tints);
  clouds.name = "Cloud banks";
  const matrix = new T.Matrix4();
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    for (let j = 0; j < 4; j++) {
      const scale = 4 + Math.sin(i + 3 * j) * 2;
      matrix.makeScale(1.7 * scale, scale * 0.68, scale);
      matrix.setPosition(129 * Math.cos(a) + j * 5, 84 + (i % 4) * 5 + Math.sin(j * 4 + i) * 2, 129 * Math.sin(a));
      clouds.setMatrixAt(i * 4 + j, matrix);
    }
  }
  scene.add(clouds);

  function setNight(night: boolean) {
    field.visible = night;
    clouds.visible = !night;
    haze.color.set(night ? 0x494969 : 0xe6f0ed);
    const zenith = new T.Color(night ? 0x101431 : 0x6fbde1);
    const glow = new T.Color(night ? 0xb1c5ff : 0xffdfa4);
    disc.material.color.set(night ? 0xe1edff : 0xfff8cf);
    disc.scale.setScalar(night ? 0.72 : 1);
    const direction = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const height = Math.max(0, pos.getY(i) / 350);
      color.copy(haze.color).lerp(zenith, Math.min(1, Math.sqrt(height * 1.8)));
      direction.fromBufferAttribute(pos, i).normalize();
      const light = Math.max(0, direction.dot(axis));
      const halo = 0.49 * light ** 64 + 0.27 * light ** 7;
      color.lerp(glow, halo * (night ? 0.54 : 1) * T.MathUtils.smoothstep(height, 0, 0.23));
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    colors.needsUpdate = true;
    sun.color.set(night ? 0xafaaff : 0xfff6e7);
    sun.intensity = night ? 0.7 : 1.32;
    fill.color.set(night ? 0xb4caff : 0xfffdf8);
    fill.groundColor.set(night ? 0xea95a2 : 0xd4d8df);
    fill.intensity = night ? 0.95 : 2.14;
  }

  return {
    setNight,
    update(position: T.Vector3, time: number) {
      const aerial = T.MathUtils.smoothstep(position.y, 26, 66);
      haze.near = 72 + aerial * 35;
      haze.far = 158 + aerial * 117;
      dome.position.copy(position);
      clouds.position.set(position.x * 0.88, position.y * 0.64, position.z * 0.88);
      clouds.rotation.y = time * 0.002;
    },
    dispose() {
      scene.remove(sun, fill, dome, clouds);
      if (scene.fog === haze) scene.fog = null;
      sky.dispose();
      material.dispose();
      disc.geometry.dispose();
      disc.material.dispose();
      stars.dispose();
      twinkle.dispose();
      clouds.dispose();
      clouds.geometry.dispose();
      clouds.material.dispose();
    },
  };
}
