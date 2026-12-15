import { GALAXIES, GALAXY_IDS, wokenIn, isGalaxyUnlocked, unlockProgress, unlockHint } from './galaxies.js';
import { foundIn, totalFindsIn, masteredIn } from './collection.js';

// a progress ring: floors the percentage so only a truly finished set reads 100%
function ring(icon, label, n, total, mastered) {
  const floor = (a) => (total ? (a >= total ? 100 : Math.floor((a / total) * 100)) : 0);
  const pct = floor(n);
  const m = mastered === undefined ? '' : `;--m:${floor(mastered)}`;
  const tip = mastered === undefined ? '' : ` · ${mastered} mastered`;
  return `<div class="ring ${pct === 100 ? 'done' : ''}${m ? ' has-outer' : ''}" style="--p:${pct}${m}" title="${n}/${total} ${label}${tip}">
    <div class="disc"><span>${pct === 100 ? '★' : `${pct}%`}</span></div><small>${icon} ${n}/${total} ${label}</small>${mastered === undefined ? '' : `<small class="mastered-note"><i></i>${mastered} mastered</small>`}</div>`;
}

export function galaxyCards(mode, { save, here, ads, hasSavedPlanet, visiting }) {
  return GALAXY_IDS.map((g) => {
    const def = GALAXIES[g];
    const open = isGalaxyUnlocked(save, g);
    const [woke, total] = wokenIn(save, g);
    const isNew = open && !save.seenGalaxies.includes(g);
    const isHere = mode === 'travel' && g === here;
    const complete = open && woke >= total && foundIn(save, g) >= totalFindsIn(g);
    let foot;
    if (!open) {
      const [d, need] = unlockProgress(save, g);
      foot = `<div class="lock">${unlockHint(save, g)} · ${d}/${need}<div class="bar"><i style="width:${Math.min(1, d / need) * 100}%"></i></div></div>`;
    } else {
      let label = isHere ? 'You are here' : 'Travel here';
      if (mode === 'title') label = hasSavedPlanet(g) ? 'Continue' : 'Play';
      if (visiting && g === here) label = isHere ? 'Visiting' : 'Visit shared planet';
      const found = foundIn(save, g), finds = totalFindsIn(g);
      foot = `<div class="rings">${ring('🐾', 'friends', woke, total)}${ring('📖', 'finds', found, finds, masteredIn(save, def.biomes))}</div><div class="go">${label}</div>`;
    }
    const restored = open ? `<span class="restored" title="Planets restored" aria-label="${save.restoredIn[g] || 0} planets restored">🪐 ${save.restoredIn[g] || 0}</span>` : '';
    const inner = `<div class="art"><span>${def.emoji}</span></div><div class="head"><b>${def.name}</b>${restored}</div><p>${def.blurb}</p>${foot}`;
    const style = `style="--a:${def.art[0]};--b:${def.art[1]}"`;
    if (open) return `<button class="galaxy-card ${isHere ? 'here' : ''} ${complete ? 'complete' : ''}" data-g="${g}" ${style}>${isNew ? '<span class="badge">NEW</span>' : complete ? '<span class="badge done">COMPLETE</span>' : ''}${inner}</button>`;
    // locked: a plain card (it can't be a button, since it holds one) with an optional video unlock
    const video = ads.enabled && ads.supported ? `<button class="unlock-video" data-unlock="${g}">🎬 Watch a video to unlock</button>` : '';
    return `<div class="galaxy-card locked" data-g="${g}" role="group" aria-label="${def.name} (locked)" ${style}>
      <span class="badge locked">LOCKED</span><span class="padlock" aria-hidden="true">🔒</span>${inner}${video}</div>`;
  }).join('');
}

export const VISIT_KEY = 'blorbit-visit-v1';

export function linkedPlanet(save, params) {
  const seed = Number(params.get('seed'));
  const galaxy = params.get('galaxy') ?? save.galaxy;
  if (!params.get('seed')?.trim() || !Number.isSafeInteger(seed)) return null;
  if (!GALAXY_IDS.includes(galaxy) || !isGalaxyUnlocked(save, galaxy)) return null;
  return { seed, galaxy };
}

export function clearVisit() {
  sessionStorage.removeItem(VISIT_KEY);
  const url = new URL(location.href);
  url.searchParams.delete('seed');
  url.searchParams.delete('galaxy');
  history.replaceState(history.state, '', url);
}
