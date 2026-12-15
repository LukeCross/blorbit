import * as THREE from 'three';
import { creatureModel, sleepSprite } from './creature.js';
import { reducedMotion } from './motion.js';
import { makeShadow, placeShadow } from './shadow.js';

const flyers = new Set(['moth', 'seagull', 'eagle', 'owl', 'parrot', 'bat']);
const floaters = new Set(['ghost', 'witch', 'jellyfish', 'pufferfish', 'squid', 'shark']);
const hoppers = new Set(['bunny', 'frog', 'squirrel', 'goat']);
const sliders = new Set(['snail', 'turtle', 'lizard', 'otter', 'sloth', 'spider']);
const radius = 0.36;
const followDistance = 1.8;

export class Companion {
  constructor(scene, id) {
    this.id = id;
    const { model, accessories, eyes } = creatureModel(id, true);
    this.model = model;
    this.accessories = accessories;
    this.eyes = eyes;
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.z = sleepSprite();
    this.z.visible = false;
    this.group.add(model, this.z);
    this.shadow = makeShadow(1.15);
    this.group.visible = this.shadow.visible = false;
    scene.add(this.group, this.shadow);
    this.dir = new THREE.Vector3();
    this.forward = new THREE.Vector3();
    this.side = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.time = this.phase = this.idle = this.sleep = this.joy = 0;
    this.matching = false;
    this.restAngle = 1.1;
    this.trail = [];
  }

  dispose() {
    this.group.removeFromParent();
    this.shadow.removeFromParent();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.z.material.dispose();
    this.model.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }

  celebrate() {
    this.joy = 1;
    this.idle = 0;
  }

  // Keep the two samples either side of the following point and everything
  // since. Sampling by distance also works at a crawl and in reverse.
  recordTrail(blob, snap) {
    const trail = this.trail;
    if (snap) trail.length = 0;
    let spare;
    while (trail.length > 1 && trail[1].distance <= blob.distance - followDistance) {
      spare = trail.shift();
    }
    if (!trail.length || blob.distance - trail.at(-1).distance >= 0.06) {
      const sample = spare || { p: new THREE.Vector3() };
      sample.p.copy(blob.p);
      sample.distance = blob.distance;
      trail.push(sample);
    }
  }

  // Try both sides once when we stop, so a nap is less likely to be hidden under a tree.
  chooseRest(planet, blob) {
    let best = -Infinity;
    for (const angle of [1.1, -1.1, 1.8, -1.8]) {
      const pos = this.goal.copy(blob.p).multiplyScalar(planet.R)
        .addScaledVector(this.side, 1.7 * Math.sin(angle)).addScaledVector(blob.f, 1.7 * Math.cos(angle)).normalize();
      pos.multiplyScalar(planet.heightAt(pos));
      let clearance = 0;
      for (const layer of planet.layers) {
        if (layer.extent < 0.5) continue;
        for (const item of layer.items) {
          if (!item.state && !item.dead) continue;
          const reach = Math.min(1.6, radius + layer.extent * item.scale * 0.4);
          clearance = Math.min(clearance, item.pos.distanceToSquared(pos) - reach * reach);
        }
      }
      if (clearance > best) {
        best = clearance;
        this.restAngle = angle;
      }
      if (best === 0) break;
    }
  }

  // Once per stop, look for a restored prop within a few steps.
  investigate(planet, blob) {
    let nearest = 2.2 ** 2;
    for (const layer of planet.layers) {
      for (const i of layer.aliveAt) {
        const pos = layer.items[i].pos;
        const d = pos.distanceToSquared(this.group.position);
        if (d >= nearest || pos.distanceToSquared(blob.position) < 1.9 ** 2) continue;
        this.interest = pos;
        nearest = d;
      }
    }
  }

  update(dt, planet, blob, hint) {
    const { dir, forward, goal, side, look, group } = this;
    const snap = !group.visible || dir.dot(blob.p) < 0.65;
    this.recordTrail(blob, snap);
    if (snap) this.sleep = this.joy = 0;
    group.visible = this.shadow.visible = true;
    this.time += dt;
    const matching = blob.skinId === this.id;
    if (matching && !this.matching) this.celebrate();
    this.matching = matching;
    const moving = Math.abs(blob.speed) > 0.16 || Math.abs(blob.turnVel) > 0.15;
    if (moving || hint || snap || this.joy > 0) {
      this.idle = 0;
      this.interest = null;
    } else {
      this.idle += dt;
      if (this.idle >= 1.2 && this.idle - dt < 1.2) this.investigate(planet, blob);
    }
    const curious = this.interest && this.idle < 4.5;
    side.crossVectors(blob.p, blob.f);
    if (snap || (this.following && !moving && !hint)) this.chooseRest(planet, blob);
    this.following = moving || !!hint;
    if (hint) {
      // Keep to one side so the arrow remains visible.
      side.crossVectors(blob.p, hint);
      goal.copy(blob.p).multiplyScalar(planet.R).addScaledVector(hint, 2.05).addScaledVector(side, 0.86);
      look.copy(hint);
    } else if (curious) {
      goal.copy(this.interest).lerp(blob.position, 0.22);
      look.copy(this.interest);
    } else if (moving) {
      const [a, b] = this.trail;
      if (b) {
        const behind = Math.max(0, blob.distance - followDistance - a.distance);
        goal.lerpVectors(a.p, b.p, behind / (b.distance - a.distance));
        look.subVectors(b.p, a.p);
      } else {
        // Joining mid-roll, or turning on the spot before the first step.
        if (snap) goal.copy(blob.p).multiplyScalar(planet.R)
          .addScaledVector(blob.f, blob.speed < 0 ? followDistance : -followDistance);
        else goal.copy(dir);
        look.copy(blob.p);
      }
    } else {
      const angle = this.restAngle;
      goal.copy(blob.p).multiplyScalar(planet.R).addScaledVector(side, 1.7 * Math.sin(angle))
        .addScaledVector(blob.f, 1.7 * Math.cos(angle));
      look.copy(blob.p);
    }
    goal.normalize();
    if (snap) dir.copy(goal);
    else if (moving && !hint) {
      // Match the trail exactly once caught up, without cutting across bends.
      const distance = dir.distanceTo(goal) * planet.R;
      if (distance <= 6 * dt) dir.copy(goal);
      else dir.lerp(goal, 6 * dt / distance).normalize();
    } else dir.lerp(goal, 1 - Math.exp(-dt * 6)).normalize();

    // Keep clear of the blob even on tight turns.
    const separation = 1.4 / planet.R;
    if (dir.dot(blob.p) > Math.cos(separation)) {
      dir.projectOnPlane(blob.p);
      if (dir.lengthSq() < 1e-8) dir.copy(side);
      // Walk round the blob when it doubles back straight at us.
      const turn = Math.atan2(side.crossVectors(dir, goal).dot(blob.p), dir.dot(goal));
      dir.applyAxisAngle(blob.p, THREE.MathUtils.clamp(turn, -5 * dt, 5 * dt));
      dir.setLength(Math.sin(separation)).addScaledVector(blob.p, Math.cos(separation));
    }

    look.projectOnPlane(dir).normalize();
    if (snap) forward.copy(look);
    else {
      forward.projectOnPlane(dir).normalize();
      side.crossVectors(forward, look);
      const turn = Math.atan2(dir.dot(side), forward.dot(look));
      forward.applyAxisAngle(dir, turn * Math.min(1, dt * 9));
    }
    const speed = snap || !dt ? 0 : side.copy(group.position).normalize().distanceTo(dir) * planet.R / dt;
    const ground = planet.heightAt(dir);
    group.position.copy(dir).multiplyScalar(ground);
    group.matrix.makeBasis(side.crossVectors(dir, forward), dir, forward).setPosition(group.position);
    group.matrixWorldNeedsUpdate = true;
    const lift = this.animate(dt, speed, curious);
    placeShadow(this.shadow, dir, ground, 1 - 0.22 * lift, 1 - 0.5 * lift);
  }

  animate(dt, speed, curious) {
    const { id, model, time } = this;
    const motion = reducedMotion ? 0 : 1;
    const moving = Math.min(1, speed / 2);
    const asleep = this.idle > 6;
    this.sleep += ((asleep ? 1 : 0) - this.sleep) * Math.min(1, dt * (asleep ? 3 : 9));
    this.joy = Math.max(0, this.joy - dt);
    const cheer = Math.abs(Math.sin(this.joy * 2 * Math.PI));
    this.phase += dt * (5 + moving * 3) * (1 - this.sleep * 0.95);
    const stride = Math.sin(this.phase);
    let lift = 0, sway = 0;
    if (flyers.has(id) || floaters.has(id)) {
      const flying = flyers.has(id);
      lift = (1 - this.sleep) * ((flying ? 0.72 : 0.44) + motion * 0.12 * Math.sin(time * (flying ? 5 : 2.6)));
      sway = 0.09 * Math.sin(time * 3);
    } else if (hoppers.has(id)) {
      lift = motion * moving * (1 - stride * stride) * 0.34;
    } else if (sliders.has(id)) {
      sway = 0.08 * moving * stride;
    } else {
      lift = motion * moving * 0.1 * Math.abs(stride);
      sway = moving * stride * 0.16;
    }
    lift += motion * cheer * 0.55;
    const height = 1 - 0.24 * this.sleep + motion * (0.02 * Math.sin(time * 2.5) + 0.12 * cheer);
    model.position.y = radius * height + lift;
    model.scale.set(radius, radius * height, radius);
    model.rotation.z = motion * sway + (curious ? 0.2 : 0) + 0.24 * this.sleep;
    model.rotation.x = curious ? 0.15 : -0.45;
    this.eyes.userData.setOpen((1 - this.sleep) * Math.min(1, Math.abs(time % 3.7 - 3.5) * 12));
    this.accessories.userData.animate(this.phase * 0.16 * motion);
    this.z.visible = this.sleep > 0.65;
    if (this.z.visible) {
      const t = reducedMotion ? 0.5 : (time % 1.8) / 1.8;
      this.z.position.set(0.2, 0.8 + t * 0.55, 0);
      this.z.scale.setScalar(0.3 + 0.15 * t);
      this.z.material.opacity = Math.sin(Math.PI * t);
    }
    return lift;
  }
}
