import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { BIOMES } from '../src/biomes.js';
import { GALAXIES, GALAXY_IDS, creaturesOf, isGalaxyUnlocked } from '../src/galaxies.js';
import { SKINS } from '../src/skins.js';
import { Planet } from '../src/planet.js';
import { drawFind, drawPack, MAX_RANK, RATES, TIERS, rankFor } from '../src/collection.js';
import { addXp, dupeXp, levelInfo, levelStardust, XP, xpForLevel } from '../src/xp.js';
import { rewardRegion } from '../src/progression.js';
import { planetKey, loadSave, exportProfile, importProfile, packBits, unpackBits } from '../src/save.js';
import { linkedPlanet } from '../src/travel.js';

function storage() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
}

test('every biome has the promised rarity mix and all icons are unique', () => {
  const used = new Map();
  function check(emoji, name) {
    const key = emoji.replaceAll('\uFE0F', '');
    assert.ok(!used.has(key), `${name} and ${used.get(key)} share ${emoji}`);
    used.set(key, name);
  }
  for (const { emoji, name } of [...Object.values(SKINS), ...Object.values(GALAXIES)]) check(emoji, name);
  for (const [id, biome] of Object.entries(BIOMES)) {
    assert.equal(biome.finds.map((f) => f[2]).sort().join(''), 'cccelruu', id);
    for (const [emoji, name] of biome.finds) check(emoji, id + ':' + name);
  }
});

test('seed reproduces terrain, biomes and spots', () => {
  const layout = () => {
    const p = new Planet(new Scene(), 12345, 'wild');
    assert.deepEqual(p.biomes, ['volcano', 'pond', 'shore', 'desert']);
    const data = p.patches.map(({ name, center }) => [name, center.toArray(), p.heightAt(center)]);
    p.dispose();
    return data;
  };
  const a = layout();
  assert.equal(a.length, 39);
  assert.deepEqual(layout(), a);
});

test('galaxies unlock at 80% or by video and locked links do not bypass progress', () => {
  for (const g of GALAXY_IDS.slice(1)) {
    const save = loadSave(storage());
    const prev = GALAXIES[g].unlockedBy;
    const friends = creaturesOf(prev);
    const need = Math.ceil(friends.length * 0.8);
    save.unlocked.push(...friends.slice(0, need - 1));
    const params = new URLSearchParams({ seed: 42, galaxy: g });
    assert.equal(linkedPlanet(save, params), null);
    assert.ok(isGalaxyUnlocked({ ...save, adUnlocked: [g] }, g));
    const biome = GALAXIES[prev].biomes[need - 1];
    assert.equal(rewardRegion(save, biome, friends[need - 1], prev, false).opened, g);
    assert.deepEqual(linkedPlanet(save, params), { seed: 42, galaxy: g });
  }
});

test('the third card guarantees the pack floor on the lowest possible rolls', (t) => {
  t.mock.method(Math, 'random', () => 0);
  for (const [type, floor] of Object.entries({ standard: 'u', premium: 'r', prism: 'e' })) {
    const cards = drawPack(loadSave(storage()), 'meadow', type);
    assert.equal(cards.length, 3);
    assert.equal(cards[2].rarity, floor);
  }
});

test('mastery and level rewards pay once at their thresholds', () => {
  const save = loadSave(storage());
  for (const [i, n] of [15, 12, 10, 8, 7].entries()) {
    assert.equal(rankFor(TIERS[i], n - 1), MAX_RANK - 1);
    assert.equal(rankFor(TIERS[i], n), MAX_RANK);
  }
  const draw = () => drawFind(save, 'meadow', RATES.patch, 'l');
  for (let i = 0; i < 6; i++) draw();
  const before = save.xp;
  assert.ok(draw().mastered);
  assert.equal(save.xp - before, XP.rankUp + XP.mastered + dupeXp('l'));
  assert.equal(draw().mastered, false);
  const fresh = loadSave(storage());
  addXp(fresh, xpForLevel(3) - 1);
  assert.equal(levelInfo(fresh.xp).level, 2);
  addXp(fresh, 1);
  assert.equal(levelInfo(fresh.xp).into, 0);
  assert.equal(fresh.stardust, levelStardust(2) + levelStardust(3));
});

test('profile transfer restores saves, migrates the legacy planet and clears stale slots', () => {
  const from = storage(), to = storage();
  const bits = Uint8Array.of(1, 0, 1, 0, 0, 1, 1, 0, 1);
  from.setItem('blorbit-planet-v1', JSON.stringify({ seed: 7, painted: packBits(bits) }));
  to.setItem(planetKey('city'), '{}');
  const profile = loadSave(from);
  profile.motion = 'on';
  drawPack(profile, 'meadow', 'standard');
  profile.showcase[0] = Object.keys(profile.finds)[0];
  const backup = JSON.parse(JSON.stringify(exportProfile(profile, from)));
  importProfile(backup, to);
  assert.throws(() => importProfile({}, to));
  assert.deepEqual(loadSave(to), profile);
  assert.equal(to.getItem(planetKey('city')), null);
  const world = JSON.parse(to.getItem(planetKey('wild')));
  assert.equal(world.seed, 7);
  assert.deepEqual(unpackBits(world.painted, bits.length), bits);
});
