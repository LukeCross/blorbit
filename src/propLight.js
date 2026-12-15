import * as THREE from 'three';

// A small top-down height map for the whole model. Nearby higher surfaces
// shelter vertices under eaves, between leaves and at the base of a prop.
export function shadeProp(parts) {
  const bounds = new THREE.Box3();
  for (const { geo } of parts) {
    geo.computeBoundingBox();
    bounds.union(geo.boundingBox);
  }
  const { min, max } = bounds;
  const height = Math.max(0.01, max.y - min.y);
  const step = 11 / Math.max(0.01, max.x - min.x, max.z - min.z);
  const cell = (p, i) => 15 + Math.round((p.getX(i) - min.x) * step) + 14 * Math.round((p.getZ(i) - min.z) * step);
  const top = new Float32Array(14 * 14).fill(min.y);
  for (const { geo } of parts) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = cell(p, i);
      top[k] = Math.max(top[k], p.getY(i));
    }
  }
  for (const { geo, mat } of parts) {
    const { position: p, normal } = geo.attributes;
    const colors = new Uint8Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = cell(p, i), y = p.getY(i);
      const cover = Math.max(top[k], top[k - 1], top[k + 1], top[k - 14], top[k + 14]);
      const shelter = Math.min(1, (cover - y) * 3 / height);
      const h = (y - min.y) / height;
      const shade = (1 - h) * 0.24 + shelter * 0.17 + (1 - normal.getY(i)) * 0.08;
      const amount = Math.max(0, mat.isMeshBasicMaterial ? shade * 0.45 : shade);
      colors[i * 3] = 255 * (1 - amount);
      colors[i * 3 + 1] = 255 * (1 - amount * 0.94);
      colors[i * 3 + 2] = 255 * (1 - amount * 0.68);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
    mat.vertexColors = true;
    if (!mat.isMeshBasicMaterial) mat.color.multiplyScalar(1.14);
  }
}

const stems = new Set('grass flower snowdrop tulip reed fern sunflower moonflower fireFlower bluebell rainbowFlower seaGrass kelp anemone tubeWorm cornStalk tomatoPlant horsetail'.split(' '));
const trees = new Set('tree bigOak pine palm willow maple parkTree appleTree moonTree acacia baobab bananaTree bamboo eucalyptus fruitTree cycad bush shrub'.split(' '));

// Project a shared breeze onto each plant's tangent plane. All parts of an
// instance see the same phase, even when the horizon culler moves its slot.
export function addWind(kind, parts, galaxy, time) {
  const soft = stems.has(kind);
  if (!soft && !trees.has(kind)) return 0;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 0;
  const sea = galaxy === 'sea';
  const speed = sea ? 0.85 : galaxy === 'sky' ? 2.6 : galaxy === 'safari' ? 1.25 : 1.8;
  const strength = soft ? (sea ? 0.14 : 0.095) : 0.032;
  const wind = new THREE.Vector3(speed, strength, galaxy === 'safari' ? 0.65 : 1.25);
  for (const { mat } of parts) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = time;
      shader.uniforms.uWind = { value: wind };
      shader.vertexShader = 'uniform float uWindTime; uniform vec3 uWind;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 breeze = vec3(0.8, 0.3, -0.5);
        float phase = dot(instanceMatrix[3].xyz, breeze) * uWind.z + uWindTime * uWind.x;
        vec2 axis = vec2(dot(instanceMatrix[0].xyz, breeze), dot(instanceMatrix[2].xyz, breeze));
        axis *= inversesqrt(max(0.001, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz)));
        float bend = max(0.0, position.y) * smoothstep(0.0, 0.6, position.y);
        transformed.xz += axis * (uWind.y * bend * sin(phase + position.y * 0.6));`,
      );
    };
  }
  return strength;
}
