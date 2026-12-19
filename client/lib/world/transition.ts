import { MathUtils, PerspectiveCamera, Vector3, type Group } from "three";

export class ViewTransition {
  private readonly origin = new PerspectiveCamera();
  private readonly view = new PerspectiveCamera();
  private readonly start = new Vector3();
  private readonly offset = new Vector3();
  private elapsed = 1;
  private align = false;

  begin(camera: PerspectiveCamera, actor: Group) {
    this.origin.copy(camera);
    actor.getWorldPosition(this.start);
    this.align = true;
    this.elapsed = 0;
  }

  cancel() {
    this.elapsed = 1;
  }

  update(camera: PerspectiveCamera, actor: Group, dt: number) {
    if (this.elapsed >= 0.54) return camera;
    if (this.align) {
      this.align = false;
      actor.parent?.worldToLocal(this.start);
      this.offset.subVectors(this.start, actor.position);
      if (this.offset.lengthSq() > 81) {
        this.cancel();
        return camera;
      }
    }
    this.elapsed += dt;
    actor.position.addScaledVector(this.offset, 1 - MathUtils.smoothstep(this.elapsed, 0, 0.32));
    const t = MathUtils.smootherstep(this.elapsed, 0, 0.54);
    const view = this.view;
    view.aspect = camera.aspect;
    view.fov = MathUtils.lerp(this.origin.fov, camera.fov, t);
    view.near = camera.near;
    view.far = camera.far;
    view.position.lerpVectors(this.origin.position, camera.position, t);
    view.quaternion.slerpQuaternions(this.origin.quaternion, camera.quaternion, t);
    view.updateProjectionMatrix();
    return view;
  }
}
