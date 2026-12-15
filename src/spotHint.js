import * as THREE from 'three';
import { reducedMotion } from './motion.js';

// Closest point on the sphere, skipping painted ground even on long winding paths.
export function nearestUnpainted(planet, from, patches = planet.patches) {
  let best = -Infinity, vertex = -1;
  const dir = new THREE.Vector3();
  for (const patch of patches) {
    if (patch.done >= 0) continue;
    for (const i of patch.verts) {
      if (planet.painted[i]) continue;
      const dot = from.dot(planet.dirOf(i, dir));
      if (dot > best) { best = dot; vertex = i; }
    }
  }
  return vertex;
}

// Project the local direction of the shortest arc. Projecting the destination
// itself would point through the planet when the spot is over the horizon.
export function bearing(from, target, forward, out) {
  out.copy(target).projectOnPlane(from);
  if (out.lengthSq() < 1e-10) return out.copy(forward);
  return out.normalize();
}

export function createSpotHint(svg, button, blob, camera) {
  const pulse = svg.querySelector('circle');
  const trail = svg.querySelector('.trail');
  const stars = trail.querySelectorAll('use');
  const arrow = trail.querySelector('.pointer');
  const direction = new THREE.Vector3(), desired = new THREE.Vector3();
  const target = new THREE.Vector3(), step = new THREE.Vector3(), origin = new THREE.Vector3();
  let patch, vertex, age, distance;

  function clear() {
    patch = null;
    svg.classList.add('hidden');
    button.classList.remove('guiding');
  }

  function show(planet) {
    vertex = nearestUnpainted(planet, blob.p);
    if (vertex < 0) return clear();
    patch = planet.patches[planet.patchId[vertex]];
    planet.dirOf(vertex, target);
    bearing(blob.p, target, blob.f, direction);
    distance = blob.p.angleTo(target) * planet.R;
    age = 0;
    button.classList.add('guiding');
  }

  function update(planet, dt) {
    if (!patch) return;
    age += dt;
    if (age >= 10 || patch.done >= 0) return clear();
    if (planet.painted[vertex]) {
      // Follow the edge we just painted. Searching from the blob again
      // can swap sides of the brush every frame.
      vertex = nearestUnpainted(planet, target, [patch]);
      if (vertex < 0) return clear();
      planet.dirOf(vertex, target);
    }
    // Turn on the tangent plane so the arrow and companion agree, even
    // when the next bit of unpainted ground is directly behind us.
    bearing(blob.p, target, blob.f, desired);
    direction.projectOnPlane(blob.p).normalize();
    const turn = Math.atan2(step.crossVectors(direction, desired).dot(blob.p), direction.dot(desired));
    const ease = 1 - Math.exp(-dt * 12);
    direction.applyAxisAngle(blob.p, THREE.MathUtils.clamp(turn * ease, -6 * dt, 6 * dt));
    distance += (blob.p.angleTo(target) * planet.R - distance) * ease;

    origin.copy(blob.position).project(camera);
    step.copy(direction).add(blob.position).project(camera);
    const x = (origin.x + 1) * innerWidth / 2, y = (1 - origin.y) * innerHeight / 2;
    const angle = Math.atan2((origin.y - step.y) * innerHeight, (step.x - origin.x) * innerWidth);
    const unit = innerHeight * camera.projectionMatrix.elements[5] / (2 * blob.position.distanceTo(camera.position));
    const start = blob.radius * unit + 4;
    const end = Math.max(start + 20, Math.min(distance * unit, innerWidth * 0.32, innerHeight * 0.22));

    svg.classList.remove('hidden');
    trail.setAttribute('transform', `translate(${x} ${y}) rotate(${angle * 180 / Math.PI})`);
    arrow.setAttribute('transform', `translate(${end} 0)`);
    svg.style.opacity = Math.min(1, (10 - age) * 2);
    const wave = reducedMotion ? 1 : Math.min(1, age / 0.85);
    pulse.setAttribute('opacity', 1 - wave);
    if (wave < 1) {
      pulse.setAttribute('cx', x);
      pulse.setAttribute('cy', y);
      pulse.setAttribute('r', start + wave * unit * 2.5);
    }
    const span = end - start - 18;
    stars.forEach((star, i) => {
      const t = (i + (reducedMotion ? 0.5 : (age * 3) % 1)) / stars.length;
      const size = Math.min(1, span / 85) * Math.sin(Math.PI * t);
      star.setAttribute('transform', `translate(${start + span * t} 0) scale(${size})`);
    });
  }

  clear();
  return { show, update, clear, get direction() { return patch ? direction : null; } };
}
