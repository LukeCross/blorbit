import * as THREE from 'three';
import { reducedMotion } from './motion.js';

export function createCameraRig(camera, blob, sun, sky) {
  let previous, fovKick = 0, shake = 0;
  const cam = { pos: new THREE.Vector3(0, 10, 28), up: new THREE.Vector3(0, 1, 0), target: new THREE.Vector3() };
  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  // follow camera: height above / distance behind the blob, and where it looks
  const CAM = { up: 11, back: 4, ahead: 1.8, drop: 0.5 };
  let orbit = 0;
  let snapCamera = true; // jump straight to the first framing instead of gliding through the planet

  const right = new THREE.Vector3();
  const side = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const sunDir = new THREE.Vector3();
  function updateCamera(dt, state, planet, grade) {
    if (reducedMotion) {
      shake = fovKick = 0;
      if (state !== previous) snapCamera = true;
    }
    previous = state;
    right.crossVectors(blob.p, blob.f);
    // portrait screens are narrow, so back the camera off until the planet fits side to side
    const zoom = THREE.MathUtils.clamp(1.05 / camera.aspect, 1, 1.8);
    if (state === 'title') {
      if (!reducedMotion) orbit += dt * 0.12;
      side.copy(blob.f).multiplyScalar(Math.cos(orbit)).addScaledVector(right, Math.sin(orbit));
      desiredPos.copy(blob.p).multiplyScalar(0.8).addScaledVector(side, 0.6).normalize().multiplyScalar(24 * zoom);
      desiredTarget.set(0, 0, 0);
    } else if (state === 'finale') {
      desiredPos.copy(cam.pos).normalize().multiplyScalar(25 * zoom).applyAxisAngle(blob.p, reducedMotion ? 0 : dt * 0.15);
      desiredTarget.set(0, 0, 0);
    } else {
      desiredPos.copy(blob.position).addScaledVector(blob.p, CAM.up * zoom).addScaledVector(blob.f, -CAM.back * zoom);
      desiredTarget.copy(blob.position).addScaledVector(blob.f, CAM.ahead).addScaledVector(blob.p, -CAM.drop);
    }
    if (snapCamera) {
      cam.pos.copy(desiredPos);
      cam.target.copy(desiredTarget);
      cam.up.copy(blob.p);
      snapCamera = false;
    }
    const k = 1 - Math.exp(-dt * (state === 'play' ? 4 : 1.6));
    cam.pos.lerp(desiredPos, k);
    cam.target.lerp(desiredTarget, k);
    cam.up.lerp(blob.p, k).normalize();

    camera.position.copy(cam.pos);
    if (shake > 0) {
      camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * 0.25));
      shake = Math.max(0, shake - dt * 1.5);
    }
    camera.up.copy(cam.up);
    camera.lookAt(cam.target);
    fovKick *= Math.exp(-dt * 5);
    camera.fov = 55 + fovKick;
    camera.updateProjectionMatrix();

    // keep the sun over our shoulder so the visible side is always lit
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    sunDir.copy(cam.pos).normalize().multiplyScalar(0.7).addScaledVector(cam.up, 0.6).addScaledVector(camRight, 0.45).normalize();
    planet.uniforms.uSunDir.value.copy(sunDir);
    sun.position.copy(sunDir).multiplyScalar(50);
    sky.update(dt);
    if (grade) grade.uniforms.uTime.value = (grade.uniforms.uTime.value + dt) % 10;
  }

  function arrive() {
    if (reducedMotion) snapCamera = true;
    else {
      cam.pos.copy(blob.p).multiplyScalar(40);
      fovKick = 12;
    }
  }

  return { CAM, updateCamera, arrive, kick(n) { fovKick = n; }, shake(n) { shake = n; } };
}
