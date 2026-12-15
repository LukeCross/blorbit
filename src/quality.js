import * as THREE from 'three';

// Graphics quality. 'smooth' is built for low-end laptops and phones: native resolution,
// no post-processing, cheaper materials. 'pretty' adds multisampling, bloom and the colour grade.

export const quality = { tier: 'pretty' };

export const TIERS = {
  smooth: { pixelRatio: 1, post: false },
  pretty: { pixelRatio: 1.5, post: true },
};

// Auto always starts on Smooth; Pretty is only used when the player picks it in Settings.
export const detectTier = () => 'smooth';

export const isSmooth = () => quality.tier === 'smooth';

// ---- materials -------------------------------------------------------------
// Cheap by design: no sheen / clearcoat / transmission / iridescence anywhere.
// Smooth tier uses Lambert (matte) and Phong (shiny); Pretty uses standard PBR.


const PBR_ONLY = ['roughness', 'metalness', 'envMapIntensity'];
const strip = (extra) => {
  const out = { ...extra };
  for (const k of PBR_ONLY) delete out[k];
  return out;
};

export function matte(color, extra = {}) {
  return isSmooth()
    ? new THREE.MeshLambertMaterial({ color, ...strip(extra) })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });
}

export function shiny(color, extra = {}) {
  return isSmooth()
    ? new THREE.MeshPhongMaterial({ color, shininess: 70, specular: 0x3a3440, ...strip(extra) })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0, ...extra });
}

// Measure rendered frames over whole windows so uneven refresh intervals and
// a single expensive frame don't change resolution. Recover more slowly.
export class AutoResolution {
  constructor() {
    this.scale = 1;
    this.reduced = false;
    this.reset();
  }

  reset() {
    this.elapsed = this.frames = this.good = this.slow = 0;
  }

  sample(ms, deviceRatio) {
    this.elapsed += ms;
    this.frames++;
    if (this.elapsed < 1500) return false;
    const average = this.elapsed / this.frames;
    this.elapsed = this.frames = 0;
    this.slow = average > 21 ? this.slow + 1 : 0;
    this.good = average < 17.5 ? this.good + 1 : 0;
    const previous = this.scale;
    if (this.slow >= 2) {
      if (this.scale <= 0.7) this.reduced = true;
      else this.scale = Math.max(0.7, this.scale - 0.1);
    } else if (this.good >= 5) {
      if (this.reduced) this.reduced = false;
      else this.scale = Math.min(Math.max(1, Math.min(1.25, deviceRatio)), this.scale + 0.1);
    } else return false;
    this.scale = Math.round(this.scale * 100) / 100;
    this.reset();
    return this.scale !== previous;
  }
}
