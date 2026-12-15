import * as THREE from 'three';
import { SKINS, buildAccessories, buildEyes, bodyMaterial } from './skins.js';
import { makeShadow, placeShadow } from './shadow.js';

let zTexture = null;
function getZTexture() {
  if (zTexture) return zTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.font = 'bold 52px ui-rounded, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('z', 32, 34);
  zTexture = new THREE.CanvasTexture(c);
  zTexture.colorSpace = THREE.SRGBColorSpace;
  return zTexture;
}

export function sleepSprite() {
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: getZTexture(), transparent: true, depthWrite: false }));
}

const GREY = new THREE.Color(0x77707e);
const tmp = new THREE.Color();
const basis = new THREE.Matrix4();
const local = new THREE.Vector3();

// Resident creatures and travelling companions share the same faces and features.
export function creatureModel(id, small = false) {
  const model = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, small ? 24 : 40, small ? 16 : 28), bodyMaterial(id));
  const accessories = buildAccessories(id);
  const eyes = buildEyes(!!SKINS[id].eyeLift);
  model.add(body, accessories, eyes);
  return { model, accessories, eyes };
}

// A sleeping creature curled up in the middle of its region. Wakes when the region blooms.
export class Creature {
  constructor(scene, planet, id, dir) {
    this.id = id;
    this.dir = dir.clone().normalize();
    this.state = 'sleeping';
    this.t = 0;
    this.scene = scene;
    this.size = 0.5;
    this.blink = 2.6 + dir.x;
    this.greeting = 0;
    this.matching = false;
    this.curious = 0;
    this.visit = 0;
    this.visitor = null;

    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    const forward = new THREE.Vector3(0, 1, 0).projectOnPlane(this.dir);
    if (forward.lengthSq() < 0.01) forward.set(1, 0, 0).projectOnPlane(this.dir);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(this.dir, forward);
    this.ground = planet.heightAt(this.dir);
    basis.makeBasis(right, this.dir, forward).setPosition(this.dir.clone().multiplyScalar(this.ground));
    this.group.matrix.copy(basis);
    this.group.matrixWorldNeedsUpdate = true;

    this.yaw = new THREE.Group();
    const { model, accessories, eyes } = creatureModel(id);
    this.model = model;
    this.accessories = accessories;
    this.eyes = eyes;
    this.model.scale.setScalar(this.size);
    this.yaw.add(this.model);
    this.group.add(this.yaw);

    this.eyes.userData.setOpen(0);

    // remember true colours so we can fade from grey
    this.mats = [];
    this.model.traverse((o) => {
      if (o.isMesh && !this.eyes.children.some((e) => e.getObjectById(o.id))) {
        this.mats.push({ mat: o.material, base: o.material.color.clone() });
      }
    });
    this.setSaturation(0);

    this.zs = [];
    this.zTimer = 0;
    scene.add(this.group);
    this.shadow = makeShadow(1.5);
    placeShadow(this.shadow, this.dir, this.ground);
    scene.add(this.shadow);
  }

  setSaturation(s) {
    for (const { mat, base } of this.mats) mat.color.copy(tmp.copy(GREY).lerp(base, s));
  }

  // resuming a planet: already awake, skip the animation
  setAwake() {
    this.state = 'awake';
    this.t = 0;
    this.setSaturation(1);
    this.eyes.userData.setOpen(1);
    this.model.rotation.z = 0;
    this.zs.forEach((z) => this.group.remove(z));
    this.zs = [];
  }

  wake() {
    if (this.state !== 'sleeping') return;
    this.state = 'waking';
    this.t = 0;
  }

  spawnZ() {
    const s = sleepSprite();
    s.position.set(0.3, 0.9, 0);
    s.scale.setScalar(0.3);
    s.userData.age = 0;
    this.group.add(s);
    this.zs.push(s);
  }

  update(dt, time, blob, neighbours) {
    this.t += dt;
    this.accessories.userData.animate(time * (this.state === 'sleeping' ? 0.2 : 1));

    for (let i = this.zs.length - 1; i >= 0; i--) {
      const z = this.zs[i];
      z.userData.age += dt;
      const a = z.userData.age;
      z.position.set(0.3 + Math.sin(a * 2.5) * 0.2 + a * 0.15, 0.9 + a * 0.55, 0);
      z.scale.setScalar(0.25 + a * 0.12);
      z.material.opacity = Math.max(0, 1 - a / 2.4);
      if (a > 2.4) {
        this.group.remove(z);
        z.material.dispose();
        this.zs.splice(i, 1);
      }
    }

    if (this.state === 'sleeping') {
      const breathe = Math.sin(time * 1.6);
      this.model.scale.set(this.size * (1 + breathe * 0.03), this.size * (0.78 + breathe * 0.04), this.size * (1 + breathe * 0.03));
      this.model.position.y = this.size * 0.72;
      this.model.rotation.z = 0.25;
      // Stir a little as the player rolls past, without waking up early.
      const near = this.dir.dot(blob.p) > 0.94;
      this.eyes.userData.setOpen(near ? 0.24 * Math.max(0, Math.sin(time * 3)) : 0);
      this.zTimer -= dt;
      if (this.zTimer <= 0) {
        this.spawnZ();
        this.zTimer = 1.1;
      }
    } else if (this.state === 'waking') {
      const t = this.t;
      this.setSaturation(Math.min(1, t / 0.6));
      this.model.rotation.z = 0.25 * Math.max(0, 1 - t * 3);
      if (t < 0.25) {
        // crouch
        const k = t / 0.25;
        this.model.scale.set(this.size * (1 + k * 0.25), this.size * (0.78 - k * 0.2), this.size * (1 + k * 0.25));
        this.model.position.y = this.size * 0.6;
      } else if (t < 0.95) {
        // big happy spinning hop
        const k = (t - 0.25) / 0.7;
        this.eyes.userData.setOpen(Math.min(1, k * 6, 0.04 + Math.abs(k - 0.38) * 8));
        this.model.position.y = this.size * 0.75 + Math.sin(k * Math.PI) * 1.6;
        this.model.scale.set(this.size * 0.92, this.size * 1.12, this.size * 0.92);
        this.yaw.rotation.y = k * Math.PI * 2;
      } else if (t < 1.25) {
        const k = (t - 0.95) / 0.3;
        const squish = Math.sin(k * Math.PI) * 0.25;
        this.model.scale.set(this.size * (1 + squish), this.size * (1 - squish), this.size * (1 + squish));
        this.model.position.y = this.size * (1 - squish);
      } else {
        this.state = 'awake';
        this.t = 0;
      }
    } else {
      const near = this.dir.dot(blob.p) > 0.87;
      const match = near && blob.skinId === this.id;
      if (match && !this.matching) this.greeting = 0.9;
      this.matching = match;
      this.greeting = Math.max(0, this.greeting - dt);
      const hello = Math.abs(Math.sin(this.greeting * 2 * Math.PI / 0.9));

      // Now and then, nod at a passing local and let it bob in reply.
      this.visit -= dt;
      if (this.visit <= 0) {
        this.visit = 5 + this.dir.y;
        this.visitor = !near && neighbours.find(c => !c.def.jumper && this.dir.dot(c.dir) > 0.955);
        if (this.visitor) this.visitor.reply = 1;
      }
      const visiting = !near && this.visitor && this.visitor.reply > 0;
      if (visiting) local.copy(this.visitor.dir).multiplyScalar(this.ground);
      else local.copy(blob.position);
      this.group.worldToLocal(local);
      const d = Math.atan2(local.x, local.z) - this.yaw.rotation.y;
      const turn = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw.rotation.y += turn * Math.min(1, dt * (near ? 6 : 3));
      this.eyes.userData.look(0.045 * Math.sin(turn));

      this.blink -= dt;
      if (this.blink < 0) this.blink = 3.4 + Math.sin(this.t);
      this.eyes.userData.setOpen(Math.min(1, Math.abs(this.blink - 0.085) / 0.085));
      const stopped = near && Math.abs(blob.speed) < 0.15;
      this.curious += ((stopped ? 1 : 0) - this.curious) * Math.min(1, dt * 4);
      this.model.rotation.z = this.curious * (0.19 + 0.04 * Math.sin(this.t * 3));
      this.model.rotation.x = visiting ? 0.24 * Math.sin(this.visitor.reply * Math.PI * 2) : 0;
      const k = (this.t % 1.6) / 1.6;
      const hop = k < 0.3 ? Math.sin((k / 0.3) * Math.PI) : 0;
      const jump = Math.max(hop * (1 - this.curious) * 0.35, hello * 0.65);
      this.model.position.y = this.size + jump;
      this.model.scale.set(this.size, this.size * (1 + jump * 0.24), this.size);
    }
  }

  worldTop() {
    return this.dir.clone().multiplyScalar(this.ground + 1.2);
  }

  dispose() {
    this.scene.remove(this.group);
    this.scene.remove(this.shadow);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}
