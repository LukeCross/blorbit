import * as THREE from 'three';
import { SKINS, buildAccessories, buildEyes } from './skins.js';
import { makeShadow, placeShadow } from './shadow.js';
import { shiny, isSmooth } from './quality.js';

const UP = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const basis = new THREE.Matrix4();

// A wobbly bag of water. Throttle rolls it forward/back, steer turns it.
export class Blob {
  constructor(scene) {
    this.radius = 0.8;
    this.maxSpeed = 3.8;
    this.speed = 0; // signed: negative when rolling backwards
    this.turnRate = 3.4;
    this.turnVel = 0;
    this.rollAngle = 0;
    this.distance = 0;
    this.lift = 0;
    this.p = new THREE.Vector3(0, 1, 0);
    this.f = new THREE.Vector3(0, 0, 1);
    this.position = new THREE.Vector3();

    // springs for squash/stretch and jiggle
    this.sy = 1; this.syVel = 0;
    this.wobble = 0.04; this.wobbleVel = 0;
    this.pop = 0;

    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.squash = new THREE.Group();
    this.squash.scale.setScalar(this.radius);
    this.group.add(this.squash);

    this.uniforms = { uTime: { value: 0 }, uWobble: { value: 0.04 }, uRoll: { value: 0 }, uRipple: { value: 1 }, uRim: { value: new THREE.Color(0xffffff) } };
    // Fake jelly: plain translucency plus a bright, more opaque rim. Real glass (transmission)
    // made the GPU render the whole scene twice every frame, so this keeps the look cheaply.
    this.material = shiny(SKINS.classic.body, {
      transparent: true,
      opacity: 0.8,
      roughness: 0.12,
      emissive: new THREE.Color(SKINS.classic.body).multiplyScalar(0.18),
    });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRim; varying float vHeight;')
        .replace(
          '#include <tonemapping_fragment>',
          `float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          float rim = edge * edge;
          // Two curved reflections from the sky, stretched along the upper edge.
          vec2 arc = vec2(normal.x + 0.38, normal.y - 0.57);
          arc.y += arc.x * (arc.x * 0.78 - 0.54);
          float gleam = 1.0 - smoothstep(0.48, 1.0, dot(arc * arc, vec2(16.0, 180.0)));
          vec2 bead = normal.xy - vec2(-0.66, 0.29);
          gleam += 1.0 - smoothstep(0.001, 0.005, dot(bead, bead));
          gl_FragColor.rgb *= mix(vec3(0.57, 0.64, 0.8), vec3(1.03), smoothstep(-0.9, 0.55, vHeight));
          gl_FragColor.rgb += uRim * (rim * 0.95 + edge * 0.12) + vec3(gleam * 1.3);
          gl_FragColor.a = mix(gl_FragColor.a, 1.0, min(1.0, rim + gleam * 0.85));
          #include <tonemapping_fragment>`,
        );
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime, uWobble, uRoll, uRipple;
          varying float vHeight;`)
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          // Differentiate the travelling wobble in the rolling frame, then
          // rotate its slope back so the specular highlight follows the jelly.
          float cr = cos(uRoll), sr = sin(uRoll);
          mat2 roll = mat2(cr, -sr, sr, cr);
          vec3 freq = vec3(3.1, 3.7, 2.9);
          vec3 phase = vec3(position.x, roll * position.yz) * freq + uTime * vec3(6.0, 5.3, 4.7);
          vec3 wave = sin(phase);
          float offset = wave.x * wave.y * wave.z * uWobble;
          vec3 slope = cos(phase) * wave.yzx * wave.zxy * freq * uWobble;
          slope.yz = slope.yz * roll;
          if (uRipple < 1.0) {
            float a = 0.028 * (1.0 - uRipple);
            float ring = position.y * 10.0 - uRipple * 21.0;
            offset += sin(ring) * a;
            slope.y += cos(ring) * a * 10.0;
          }
          objectNormal = normalize(normal * (1.0 + offset + dot(slope, normal)) - slope);
          float base = 1.0 - smoothstep(-1.0, -0.45, position.y + normal.y * offset);
          objectNormal.y *= 1.0 + base * 1.5;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed += normal * offset;
          transformed.y = mix(transformed.y, -0.62 + (transformed.y + 0.62) * 0.4, base);
          transformed.xz *= 1.0 + base * 0.08;
          vHeight = transformed.y;`,
        );
    };
    this.body = new THREE.Mesh(isSmooth() ? new THREE.SphereGeometry(1, 48, 32) : new THREE.SphereGeometry(1, 72, 48), this.material);
    this.squash.add(this.body);

    // Everything with a face or features lives in the roller, which tumbles as the blob rolls.
    this.roller = new THREE.Group();
    this.squash.add(this.roller);

    // Little bubbles suspended inside: they tumble as the blob rolls
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), bubbleMat, 7);
    this.bubbles.renderOrder = -1;
    const bubble = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    for (let i = 0; i < 7; i++) {
      const r = 0.055 + Math.random() * 0.075;
      pos.randomDirection().multiplyScalar(0.32 + Math.random() * 0.35);
      this.bubbles.setMatrixAt(i, bubble.makeScale(r, r, r).setPosition(pos));
    }
    this.roller.add(this.bubbles);

    this.accessories = new THREE.Group();
    this.roller.add(this.accessories);
    this.eyes = null;
    this.blinkTimer = 2;
    this.setSkin('classic');

    scene.add(this.group);
    this.shadow = makeShadow(2.4);
    scene.add(this.shadow);
  }

  setSkin(id) {
    const skin = SKINS[id];
    this.skinId = id;
    this.material.color.set(skin.body);
    this.material.emissive.set(skin.body).multiplyScalar(0.18);
    this.uniforms.uRim.value.set(skin.body).lerp(new THREE.Color(0xffffff), 0.6);
    this.accessories.clear();
    if (id !== 'classic') this.accessories.add(buildAccessories(id));
    if (this.eyes) this.roller.remove(this.eyes);
    this.eyes = buildEyes(!!skin.eyeLift);
    this.roller.add(this.eyes);
    this.pop = 1;
    this.syVel = -6;
  }

  // Face the camera while paused without changing the roll we resume from.
  previewSkin(open) {
    if (open) this.roller.rotation.set(1, Math.PI, 0);
    else this.roller.rotation.set(this.rollAngle, 0, 0);
  }

  placeAt(dir, forward) {
    this.p.copy(dir).normalize();
    this.f.copy(forward).projectOnPlane(this.p).normalize();
  }

  ripple() {
    this.uniforms.uRipple.value = 0;
  }

  // Squish impulse used when something exciting happens
  jiggle(amount = 1) {
    this.wobbleVel += amount * 1.2;
    this.syVel -= amount * 4;
  }

  update(dt, steer, throttle, time, planet, liftTargets) {
    // smooth steering; positive steer = turn right
    const prevTurn = this.turnVel;
    this.turnVel += (steer * this.turnRate - this.turnVel) * Math.min(1, dt * 8);
    this.f.applyAxisAngle(this.p, -this.turnVel * dt);

    // squishy acceleration; backing up is slower
    const target = throttle * this.maxSpeed * (throttle < 0 ? 0.6 : 1);
    const prevSpeed = this.speed;
    this.speed += (target - this.speed) * Math.min(1, dt * (target === 0 ? 5 : 4));
    if (Math.abs(this.speed) < 0.01 && target === 0) this.speed = 0;
    const accel = (this.speed - prevSpeed) / Math.max(dt, 1e-4);
    if (Math.abs(accel) > 4) this.wobbleVel += Math.min(0.5, Math.abs(accel) * 0.01);

    // roll forward over the sphere
    const angle = (this.speed * dt) / planet.R;
    const axis = RIGHT.crossVectors(this.p, this.f).normalize();
    tmpQ.setFromAxisAngle(axis, angle);
    this.p.applyQuaternion(tmpQ).normalize();
    this.f.applyQuaternion(tmpQ).projectOnPlane(this.p).normalize();
    this.distance += Math.abs(this.speed) * dt;
    this.rollAngle += (this.speed * dt) / this.radius;
    // when it comes to rest, rock back upright so the face ends up looking forward
    if (Math.abs(this.speed) < 0.4) {
      const upright = Math.round(this.rollAngle / (Math.PI * 2)) * Math.PI * 2;
      this.rollAngle += (upright - this.rollAngle) * Math.min(1, dt * 4 * (1 - Math.abs(this.speed) / 0.4));
    }

    // hop gently over sleeping creatures instead of squashing them
    let lift = 0;
    for (const c of liftTargets) {
      const d = this.p.angleTo(c) * planet.R;
      if (d < 1.7) lift = Math.max(lift, 1.0 * Math.pow(Math.cos((d / 1.7) * Math.PI * 0.5), 2));
    }
    this.lift += (lift - this.lift) * Math.min(1, dt * 10);

    const ground = planet.heightAt(this.p);
    const h = ground + this.radius * 0.8 + this.lift;
    placeShadow(this.shadow, this.p, ground, 1 - this.lift * 0.3, 1 - this.lift * 0.5);
    this.position.copy(this.p).multiplyScalar(h);

    // springs
    const turnAccel = Math.abs(this.turnVel - prevTurn) / Math.max(dt, 1e-4);
    this.wobbleVel += (0.035 + Math.min(0.08, turnAccel * 0.01) - this.wobble) * 90 * dt;
    this.wobbleVel *= Math.exp(-6 * dt);
    this.wobble += this.wobbleVel * dt;
    const syTarget = 1 + Math.sin(this.rollAngle * 2) * 0.035 * Math.min(1, Math.abs(this.speed));
    this.syVel += (syTarget - this.sy) * 160 * dt;
    this.syVel *= Math.exp(-7 * dt);
    this.sy += this.syVel * dt;
    this.pop = Math.max(0, this.pop - dt * 2.5);

    const sy = this.sy * (1 + this.pop * 0.15);
    const sxz = 1 / Math.sqrt(Math.max(0.5, this.sy));
    this.squash.scale.set(sxz * this.radius, sy * this.radius, sxz * this.radius);
    this.squash.position.y = (sy - 1) * this.radius * 0.5;
    this.squash.rotation.z = this.turnVel * 0.1 * Math.min(1, 0.4 + Math.abs(this.speed) / this.maxSpeed);
    this.leanX = (this.leanX ?? 0) + (accel * 0.012 - (this.leanX ?? 0)) * Math.min(1, dt * 8);
    this.squash.rotation.x = Math.max(-0.2, Math.min(0.2, this.leanX));
    this.roller.rotation.x = this.rollAngle;
    this.uniforms.uRoll.value = this.rollAngle;
    this.bubbles.rotation.y = time * 0.3;

    this.uniforms.uRipple.value = Math.min(1, this.uniforms.uRipple.value + dt / 0.48);
    this.uniforms.uTime.value = time;
    this.uniforms.uWobble.value = Math.max(0, this.wobble);

    // eyes: look into turns, blink now and then
    this.blinkTimer -= dt;
    let open = 1;
    if (this.blinkTimer < 0.12) open = Math.abs(this.blinkTimer - 0.06) / 0.06;
    if (this.blinkTimer < 0) this.blinkTimer = 2 + Math.random() * 3;
    this.eyes.userData.setOpen(open);
    this.eyes.userData.look(-this.turnVel * 0.035);
    this.accessories.children.forEach((a) => a.userData.animate?.(time));

    UP.copy(this.p);
    const right = RIGHT.crossVectors(UP, this.f);
    basis.makeBasis(right, UP, this.f).setPosition(this.position);
    this.group.matrix.copy(basis);
    this.group.matrixWorldNeedsUpdate = true;
  }
}
