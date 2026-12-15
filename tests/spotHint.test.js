import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { bearing, nearestUnpainted } from '../src/spotHint.js';

const from = new Vector3(0, 1, 0);
const forward = new Vector3(0, 0, 1);

test('spot hints skip cleared spots and track the unpainted end of a path', () => {
  const dirs = [from, from, forward, new Vector3(0, -1, 0)];
  const planet = {
    patches: [{ done: 0, verts: [0] }, { done: -1, verts: [1, 3] }, { done: -1, verts: [2] }],
    painted: [false, true, false, false],
    dirOf: (i, out) => out.copy(dirs[i]),
  };
  assert.equal(nearestUnpainted(planet, from), 2);
  planet.patches[2].done = 0;
  assert.equal(nearestUnpainted(planet, from), 3);
  planet.painted[3] = true;
  assert.equal(nearestUnpainted(planet, from), -1);
});

test('over the horizon the hint points along the shortest arc, including opposite poles', () => {
  const out = new Vector3();
  const far = new Vector3(-1, -2, 0).normalize();
  assert.ok(bearing(from, far, forward, out).equals(new Vector3(-1, 0, 0)));
  assert.ok(bearing(from, from.clone().negate(), forward, out).equals(forward));
});
