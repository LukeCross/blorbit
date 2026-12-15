import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSave, SAVE_KEY, exportProfile, importProfile } from '../src/save.js';
import { rewardRegion } from '../src/progression.js';
import { CREATURE_IDS } from '../src/skins.js';
import { creatureModel } from '../src/creature.js';

function storage(profile) {
  const data = new Map([[SAVE_KEY, JSON.stringify(profile)]]);
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
}

test('only the first creature joins automatically, even after choosing None', () => {
  const save = loadSave(storage());
  assert.equal(save.companion, null);
  rewardRegion(save, 'pond', 'frog', 'wild', false);
  assert.equal(save.companion, 'frog');
  assert.equal(save.equipped, 'classic');
  rewardRegion(save, 'meadow', 'bunny', 'wild', false);
  assert.equal(save.companion, 'frog');
  save.companion = null;
  rewardRegion(save, 'snow', 'penguin', 'wild', false);
  assert.equal(loadSave(storage(save)).companion, null);
});

test('older profiles use unlock order and saved choices survive profile transfers', () => {
  const unlocked = ['classic', 'moth', 'bunny'];
  const source = storage({ unlocked });
  const save = loadSave(source);
  assert.equal(save.companion, 'moth');
  const destination = storage();
  for (const choice of ['bunny', null]) {
    save.companion = choice;
    importProfile(exportProfile(save, source), destination);
    assert.equal(loadSave(destination).companion, choice);
  }
  for (const companion of ['frog', 'classic', 'missing']) {
    assert.equal(loadSave(storage({ unlocked, companion })).companion, null);
  }
});

test('every companion has animated features and can close its eyes', () => {
  for (const id of CREATURE_IDS) {
    const { model, eyes, accessories } = creatureModel(id, true);
    accessories.userData.animate(1);
    eyes.userData.setOpen(0);
    assert.ok(eyes.children[0].userData.closed.visible, id);
    model.updateMatrixWorld();
    model.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite), id));
  }
});
