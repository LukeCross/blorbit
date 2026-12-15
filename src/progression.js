import { track } from './analytics.js';
import { drawFind, RATES } from './collection.js';
import { GALAXY_IDS, isGalaxyUnlocked } from './galaxies.js';
import { CREATURE_IDS } from './skins.js';
import { XP, addXp } from './xp.js';

export function rewardSpot(save, biome) {
  addXp(save, XP.patch);
  save.spotsDone++;
  return drawFind(save, biome, RATES.patch);
}

export function rewardRegion(save, biome, creature, galaxy, finished) {
  track(`biome-restored/${biome}`);
  track(`creature-woken/${creature}`);
  addXp(save, XP.biome);
  const unlocked = !save.unlocked.includes(creature);
  let opened;
  if (unlocked) {
    const locked = GALAXY_IDS.filter((g) => !isGalaxyUnlocked(save, g));
    if (!save.unlocked.some((id) => CREATURE_IDS.includes(id))) save.companion = creature;
    save.unlocked.push(creature);
    opened = locked.find((g) => isGalaxyUnlocked(save, g));
    if (opened) track(`galaxy-unlocked/${opened}/creatures`);
  }
  if (finished) {
    save.restored++;
    save.restoredIn[galaxy] = (save.restoredIn[galaxy] || 0) + 1;
    track(`planet-restored/${galaxy}`);
    addXp(save, XP.planet);
  }
  return { unlocked, opened };
}
