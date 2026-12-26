import { Vector3, type Camera } from 'three';

/** m de los ojos a la punta de las pinzas. */
const LENGTH = 0.85;

/** Punta de las pinzas: algo por debajo de donde se mira, para ver dónde se va a soltar. */
export function tongsTip(camera: Camera): Vector3 {
  const ahead = camera.getWorldDirection(new Vector3());
  const right = new Vector3().crossVectors(ahead, camera.up).normalize();
  const down = new Vector3().crossVectors(ahead, right).normalize();
  return camera.position
    .clone()
    .addScaledVector(ahead, LENGTH)
    .addScaledVector(right, 0.16)
    .addScaledVector(down, 0.2);
}
