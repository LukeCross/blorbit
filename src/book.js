import { SKINS } from './skins.js';
import { BIOMES } from './biomes.js';
import { GALAXIES } from './galaxies.js';
import { RARITY, foundIn, totalFindsIn, FIND_INDEX, RANKS, RANK_DOTS, rankInfo, rankStops, masteredIn } from './collection.js';
import { galaxyTabs, renderKeepingTabs } from './shop.js';

export function initBook({ $, save, currentGalaxy, shop }) {
  let bookTab = 'wild';
  function toggleBook(tab) {
    const book = $('book');
    if (!book.classList.contains('hidden')) return book.classList.add('hidden');
    bookTab = typeof tab === 'string' ? tab : currentGalaxy();
    renderBook();
    book.classList.remove('hidden');
  }
  function renderBook() {
    renderKeepingTabs($('book-grid'), renderBookBody);
  }
  function renderBookBody() {
    const g = bookTab;
    $('book-grid').innerHTML = galaxyTabs(save, g, currentGalaxy()) + GALAXIES[g].biomes.map((b) => {
      const def = BIOMES[b];
      const woke = save.unlocked.includes(def.creature);
      const items = def.finds.map(([emoji, name, rarity]) => {
        const n = save.finds[`${b}:${name}`];
        const r = rankInfo(rarity, n);
        const title = n ? `${name} (${RARITY[rarity]}): ${r.name}, ${r.text}` : `??? (${RARITY[rarity]})`;
        if (!n) return `<div class="slot ${rarity} locked" title="${title}">?</div>`;
        return `<button class="slot ${rarity}${r.rank === RANKS.length ? ' mastered' : ''}" data-key="${b}:${name}" title="${title}" aria-label="${title}">${emoji}`
          + `<i class="rank-bar" style="background:linear-gradient(90deg, ${rankStops(rarity, n, 100, 6, '%')})"></i></button>`;
      }).join('');
      const found = def.finds.filter(([, name]) => save.finds[`${b}:${name}`]).length;
      return `<div class="book-row"><div class="book-head"><span class="${woke ? '' : 'dim'}">${woke ? SKINS[def.creature].emoji : '❔'}</span><b>${def.name}</b><em>${found}/${def.finds.length}</em></div><div class="slots">${items}</div></div>`;
    }).join('');
    $('book-detail').textContent = '';
    const restored = save.restoredIn[g] || 0;
    $('book-total').textContent = `${foundIn(save, g)} of ${totalFindsIn(g)} ${GALAXIES[g].name} finds · ${masteredIn(save, GALAXIES[g].biomes)} mastered · ✨ ${save.stardust} stardust · ${restored} planet${restored === 1 ? '' : 's'} restored here`;
  }
  $('book-legend').innerHTML = `Collect duplicates to rank up your finds: ${RANKS.map((r, i) => `<b><i class="dot${i === RANKS.length - 1 ? ' top' : ''}" style="background:${RANK_DOTS[i]}"></i>${r}</b>`).join(' → ')}. The bar under each find fills with these colours as you collect copies; a full bar means Mastered, which shimmers and earns big XP.`;
  $('book-grid').addEventListener('click', (e) => {
    const slot = e.target.closest('.slot[data-key]');
    if (slot) {
      const f = FIND_INDEX.get(slot.dataset.key), n = save.finds[slot.dataset.key], r = rankInfo(f.rarity, n);
      $('book-detail').textContent = `${f.emoji} ${f.name} · ${RARITY[f.rarity]} · ${r.name} (×${n}) · ${r.text}`;
    }
    const tab = e.target.closest('[data-action="tab"]');
    if (tab) { bookTab = tab.dataset.id; renderBook(); }
  });
  $('book-btn').addEventListener('click', () => toggleBook());
  $('book-close').addEventListener('click', () => toggleBook());
  $('book-shop').addEventListener('click', () => { $('book').classList.add('hidden'); shop.open(bookTab); });

  return toggleBook;
}
