import { SKINS, CREATURE_IDS, skinIcon } from './skins.js';
import { BIOMES } from './biomes.js';
import { GALAXIES, GALAXY_IDS, wokenIn, isGalaxyUnlocked, galaxyOfBiome } from './galaxies.js';
import { RARITY, TIERS as RARITY_TIERS, TOTAL_FINDS, foundCount, foundIn, totalFindsIn, rarityCounts, cardsCollected, FIND_INDEX, cleanShowcase, rarestFinds, masteredCount } from './collection.js';
import { levelInfo, levelTitle } from './xp.js';
import { galaxyTabs, renderKeepingTabs } from './shop.js';
import { blobName } from './names.js';

export function initProfile({ $, save, persist, currentGalaxy, unlockedGalaxies, refreshLevel, equip, selectCompanion }) {
  function showAvatar(el) {
    el.innerHTML = save.avatar ? skinIcon(save.avatar) : '';
    el.classList.toggle('empty', !save.avatar);
    el.title = save.avatar ? SKINS[save.avatar].name : 'No avatar yet';
  }
  function refreshProfileBadge() {
    showAvatar($('profile-btn-avatar'));
    refreshLevel();
  }
  function openProfile() {
    renderProfile();
    $('profile').classList.remove('hidden');
  }
  function closeProfile() {
    $('profile').classList.add('hidden');
    $('share-box').classList.add('hidden');
    pickSlot = null;
    for (const kind of pickers) showPicker(kind, false);
  }

  function showPicker(kind, open) {
    $(`${kind}-picker`).classList.toggle('hidden', !open);
    $(`${kind}-toggle`).setAttribute('aria-expanded', open);
  }
  function renderPicker(kind, id, choices) {
    const label = (key) => SKINS[key].name.replace(/ Blob$/, '');
    $(`${kind}-toggle`).innerHTML = id ? `${skinIcon(id)} ${label(id)}` : 'Choose';
    $(`${kind}-picker`).innerHTML = choices.map((key) => {
      const name = key ? label(key) : 'None';
      return `<button class="${key ? '' : 'none'} ${key === id ? 'active' : ''}" data-id="${key || ''}" aria-pressed="${key === id}" title="${name}" aria-label="${name}">${key ? skinIcon(key) : name}</button>`;
    }).join('');
  }
  const pickers = ['skin', 'companion', 'avatar'];
  for (const kind of pickers) {
    const toggle = $(`${kind}-toggle`);
    const picker = $(`${kind}-picker`);
    toggle.addEventListener('click', () => showPicker(kind, picker.classList.contains('hidden')));
    picker.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const id = button.dataset.id || null;
      if (id && !save.unlocked.includes(id)) return;
      if (kind === 'skin') {
        equip(id);
      } else if (kind === 'companion') {
        selectCompanion(id);
      } else {
        save.avatar = id;
        persist();
        showAvatar($('profile-avatar'));
        refreshProfileBadge();
      }
      if (kind !== 'skin') renderChoices(unlockedCreatures());
      showPicker(kind, false);
      toggle.focus({ preventScroll: true });
    });
  }

  const unlockedCreatures = () => CREATURE_IDS.filter((id) => save.unlocked.includes(id));
  function renderSkin(mine = unlockedCreatures()) {
    renderPicker('skin', save.equipped, ['classic', ...mine]);
  }
  function renderChoices(mine) {
    const id = save.companion;
    renderSkin(mine);
    renderPicker('companion', id, [null, ...mine]);
    renderPicker('avatar', save.avatar, [null, 'classic', ...mine]);
    $('companion-toggle').classList.toggle('hidden', !mine.length);
    $('companion-note').textContent = !mine.length ? 'The first creature you wake will join you on your travels.'
      : id ? 'Your friend leads the way when you use Find spot. Tap their name to switch or choose None.'
      : 'Bring an awakened friend along. You can wear any skin you like.';
    $('avatar-note').textContent = mine.length < CREATURE_IDS.length
      ? `Wake more creatures to unlock more avatars (${mine.length} of ${CREATURE_IDS.length} so far).`
      : 'You have every avatar!';
  }

  function renderProfile() {
    $('profile-name').textContent = save.name;
    const { level, into, need, frac } = levelInfo(save.xp);
    $('profile-level').innerHTML = `<span class="lv-badge">${level}</span><div><b>Level ${level} · ${levelTitle(level)}</b>`
      + `<span class="lv-bar"><i style="width:${(frac * 100).toFixed(1)}%"></i></span><small>${into} / ${need} XP to level ${level + 1} · ${save.xp} XP in total</small></div>`;
    showAvatar($('profile-avatar'));
    renderShowcase();
    // Classic Goo is always yours, so only creature skins count (across every galaxy)
    const mine = unlockedCreatures();
    renderChoices(mine);

    const open = unlockedGalaxies().length;
    $('profile-stats').innerHTML = [
      ['Skins unlocked', `${mine.length}/${CREATURE_IDS.length}`],
      ['Collection', `${foundCount(save)}/${TOTAL_FINDS}`],
      ['Cards collected', cardsCollected(save)],
      ['Mastered finds', `${masteredCount(save)}/${TOTAL_FINDS}`],
      ['Stardust', save.stardust],
      ['Planets restored', save.restored],
      ['Galaxies unlocked', `${open}/${GALAXY_IDS.length}`],
    ].map(([label, value]) => `<div class="stat"><small>${label}</small><b>${value}</b></div>`).join('');
    const rarityPips = (counts) => RARITY_TIERS.map((t) => `<span><span class="tier t-${t}"></span>${RARITY[t]} ${counts[t][0]}/${counts[t][1]}</span>`).join('');
    $('profile-rarity').innerHTML = rarityPips(rarityCounts(save));

    const bar = (label, done, total) => `<div class="g-bar"><small><span>${label}</span><span>${done}/${total}</span></small><i style="--p:${total ? (done / total) * 100 : 0}%"></i></div>`;
    $('profile-galaxies').innerHTML = GALAXY_IDS.map((g) => {
      const def = GALAXIES[g];
      if (!isGalaxyUnlocked(save, g)) return `<div class="g-row locked"><header>🔒 ${def.name}<em>Locked</em></header></div>`;
      const [woken, creatures] = wokenIn(save, g);
      const restored = save.restoredIn[g] || 0;
      return `<div class="g-row"><header>${def.emoji} ${def.name}<em>🪐 ${restored} restored</em></header><div class="g-bars">`
        + bar('Creatures woken', woken, creatures)
        + bar('Finds', foundIn(save, g), totalFindsIn(g))
        + `<div class="g-rarity">${rarityPips(rarityCounts(save, def.biomes))}</div></div></div>`;
    }).join('');
  }
  // the three showcase slots on the profile card; tapping one opens a picker of the finds you've discovered
  let pickSlot = null; // which slot the picker is choosing for
  let pickTab = 'wild';
  const findTitle = (k) => {
    const f = FIND_INDEX.get(k);
    return `${f.name} (${RARITY[f.rarity]}) · ${BIOMES[f.biomeId].name}, ${GALAXIES[galaxyOfBiome(f.biomeId)].name}`;
  };
  function renderShowcase() {
    $('showcase').innerHTML = save.showcase.map((k, i) => {
      const sel = i === pickSlot ? ' picking' : '';
      if (!k) return `<button class="slot empty${sel}" data-i="${i}" title="Choose a find to show off" aria-label="Empty showcase slot ${i + 1}">+</button>`;
      const f = FIND_INDEX.get(k);
      return `<button class="slot ${f.rarity}${sel}" data-i="${i}" title="${findTitle(k)}" aria-label="${findTitle(k)}">${f.emoji}</button>`;
    }).join('');
    const any = foundCount(save) > 0;
    const rarest = rarestFinds(save);
    const same = rarest.length === save.showcase.filter(Boolean).length && rarest.every((k) => save.showcase.includes(k));
    $('showcase-note').innerHTML = any
      ? `Tap a slot to show off up to 3 of your favourite finds.${same ? '' : ' <button class="link" id="showcase-rarest">Pick my rarest</button>'}`
      : 'Restore spots and open card packs to find something to show off.';
    renderShowcasePicker();
  }
  function renderShowcasePicker() {
    const el = $('showcase-picker');
    el.classList.toggle('hidden', pickSlot === null);
    if (pickSlot === null) return;
    renderKeepingTabs(el, () => {
      const cur = save.showcase[pickSlot];
      const rows = GALAXIES[pickTab].biomes.map((b) => {
        const items = BIOMES[b].finds.filter(([, name]) => save.finds[`${b}:${name}`]).map(([emoji, name, rarity]) => {
          const k = `${b}:${name}`;
          return `<button class="slot ${rarity} ${k === cur ? 'chosen' : ''}" data-key="${k}" title="${findTitle(k)}" aria-label="${findTitle(k)}">${emoji}</button>`;
        }).join('');
        return items ? `<div class="book-row"><div class="book-head"><b>${BIOMES[b].name}</b></div><div class="slots">${items}</div></div>` : '';
      }).join('');
      el.innerHTML = `<div class="picker-head">Choose a find for slot ${pickSlot + 1}${cur ? '<button class="btn secondary small" data-action="clear">Remove</button>' : ''}</div>`
        + galaxyTabs(save, pickTab, currentGalaxy()) + (rows || '<p class="none">Nothing found in this galaxy yet.</p>');
    });
  }
  $('showcase').addEventListener('click', (e) => {
    const i = e.target.closest('.slot')?.dataset.i;
    if (i === undefined) return;
    pickSlot = pickSlot === Number(i) ? null : Number(i);
    const cur = save.showcase[pickSlot];
    pickTab = (cur && galaxyOfBiome(FIND_INDEX.get(cur).biomeId)) || currentGalaxy();
    renderShowcase();
  });
  $('showcase-note').addEventListener('click', (e) => {
    if (!e.target.closest('#showcase-rarest')) return;
    save.showcase = cleanShowcase({ finds: save.finds, showcase: rarestFinds(save) });
    pickSlot = null;
    persist();
    renderShowcase();
  });
  $('showcase-picker').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-action="tab"]');
    if (tab) { pickTab = tab.dataset.id; return renderShowcasePicker(); }
    if (e.target.closest('[data-action="clear"]')) save.showcase[pickSlot] = null;
    else {
      const key = e.target.closest('[data-key]')?.dataset.key;
      if (!key) return;
      // a find can only fill one slot, so picking one that's already showcased swaps the two
      const other = save.showcase.indexOf(key);
      if (other >= 0) save.showcase[other] = save.showcase[pickSlot];
      save.showcase[pickSlot] = key;
    }
    pickSlot = null;
    persist();
    renderShowcase();
  });
  $('profile-btn').addEventListener('click', openProfile);
  $('profile-close').addEventListener('click', closeProfile);
  $('name-regen').addEventListener('click', () => {
    let name;
    do name = blobName(); while (name === save.name);
    save.name = name;
    persist();
    $('profile-name').textContent = name;
    refreshProfileBadge();
    const b = $('name-regen');
    b.classList.remove('spin');
    void b.offsetWidth;
    b.classList.add('spin');
  });
  // "come and play" message with the player's stats, shown in a box they can copy from
  const shareText = () => {
    const shown = save.showcase.filter(Boolean).map((k) => FIND_INDEX.get(k).emoji).join(' ');
    return `${save.avatar ? SKINS[save.avatar].emoji + ' ' : ''}${save.name} is playing Blorbit, a cosy game about bringing tiny planets back to life!\n\n`
      + `Level ${levelInfo(save.xp).level} ${levelTitle(levelInfo(save.xp).level)} · 🃏 ${foundCount(save)}/${TOTAL_FINDS} cards · 🌸 ${unlockedGalaxies().length}/${GALAXY_IDS.length} galaxies · 🪐 ${save.restored} planets restored`
      + `${shown ? `\n\nMy favourite finds: ${shown}` : ''}\n\nCome and play: https://blorbit.io`;
  };
  $('profile-share').addEventListener('click', () => {
    const box = $('share-box');
    box.classList.toggle('hidden');
    if (box.classList.contains('hidden')) return;
    $('share-text').value = shareText();
    $('share-copy').textContent = 'Copy';
  });
  $('share-copy').addEventListener('click', async () => {
    const ta = $('share-text');
    try { await navigator.clipboard.writeText(ta.value); }
    catch { ta.select(); document.execCommand('copy'); } // older browsers and plain-http pages
    $('share-copy').textContent = 'Copied!';
  });
  refreshProfileBadge();

  return { closeProfile, renderProfile, renderSkin };
}
