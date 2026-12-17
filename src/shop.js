import { BIOMES } from './biomes.js';
import { GALAXIES, GALAXY_IDS, isGalaxyUnlocked, unlockProgress } from './galaxies.js';
import { SKINS } from './skins.js';
import { RARITY, RATES, TIERS, RANKS, rankInfo, rankStops, drawPack, masteredIn } from './collection.js';
import { track } from './analytics.js';

// Stardust shop: three card packs for every biome, each with better odds than the last.
// Opens on the current galaxy's biomes, with tabs for the other galaxies.

export const PACKS = {
  standard: { name: 'Card pack', icon: '🃏', cost: 25 },
  premium: { name: 'Shiny pack', icon: '💎', cost: 75 },
  prism: { name: 'Prism pack', icon: '🔮', cost: 150 },
};
const BUY_CLASS = { standard: '', premium: 'shiny', prism: 'prism' };


const $ = (id) => document.getElementById(id);
const pct = (x) => `${Math.round(x * 100)}%`;

// tab strip for switching galaxies (shared by the shop and the collection book). Every galaxy
// gets a tab so you know what's out there; locked ones are disabled and show their unlock progress.
// Rebuilds a panel that holds the tabs without losing the tab strip's scroll position, then makes sure
// the active tab is fully in view (the strip scrolls sideways when the tabs don't all fit).
export function renderKeepingTabs(root, render) {
  const old = root.querySelector('.galaxy-tabs')?.scrollLeft || 0;
  render();
  const tabs = root.querySelector('.galaxy-tabs');
  if (!tabs) return;
  tabs.scrollLeft = old;
  const a = tabs.querySelector('.active');
  if (!a) return;
  if (a.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = a.offsetLeft - 4;
  else if (a.offsetLeft + a.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = a.offsetLeft + a.offsetWidth - tabs.clientWidth + 4;
}

export function galaxyTabs(save, active, current) {
  const all = current === 'all' ? `<button role="tab" data-action="tab" data-id="all" class="${active === 'all' ? 'active' : ''}" aria-selected="${active === 'all'}">All galaxies</button>` : '';
  return `<div class="galaxy-tabs" role="tablist">${all}${GALAXY_IDS.map((g) => {
    const def = GALAXIES[g];
    if (!isGalaxyUnlocked(save, g)) {
      // lead with progress toward what's needed, matching the "6/8" on the tab itself
      const [done, need] = unlockProgress(save, g);
      const from = GALAXIES[def.unlockedBy].name;
      const left = need - done;
      const why = `Locked: ${done} of ${need} ${from} friends woken. Wake ${left} more to unlock`;
      return `<button role="tab" class="locked" disabled aria-disabled="true" title="${why}" aria-label="${def.name}. ${why}">🔒 ${def.name} <small>${done}/${need}</small></button>`;
    }
    const here = g === current;
    return `<button role="tab" data-action="tab" data-id="${g}" class="${g === active ? 'active' : ''} ${here ? 'is-here' : ''}" aria-selected="${g === active}"${here ? ' title="The galaxy you\'re in"' : ''}>${def.emoji} ${def.name}${here ? ' <small class="here">(here)</small>' : ''}</button>`;
  }).join('')}</div>`;
}

// the chance of each rarity per card, for every pack, plus what each pack guarantees
function oddsTable() {
  const head = TIERS.map((t) => `<th><span class="tier t-${t}"></span><span class="long">${RARITY[t][0].toUpperCase()}${RARITY[t].slice(1)}</span><span class="short">${t.toUpperCase()}</span></th>`).join('');
  const rows = Object.entries(PACKS).map(([type, pk]) => {
    const r = RATES[type];
    return `<tr><td><span class="pack-symbol">${pk.icon} </span>${pk.name} <small>✨${pk.cost}</small></td>${TIERS.map((t) => `<td>${r[t] ? pct(r[t]) : '–'}</td>`).join('')}<td>${RARITY[r.floor]}+</td></tr>`;
  }).join('');
  return `<details class="odds"><summary>Pack odds</summary>
    <table><thead><tr><th>Pack</th>${head}<th><span class="long">1 card at least</span><span class="short">1 card<br>at least</span></th></tr></thead><tbody>${rows}</tbody></table></details>`;
}

function packDetails(def, type) {
  const rates = RATES[type];
  const finds = def.finds.filter(([, , tier]) => rates[tier] > 0)
    .map(([, name, tier]) => `${name} (${RARITY[tier]})`).join(', ');
  return `<details class="offer-odds"><summary>Possible cards and guarantee</summary>
    <p>${finds}. You can get duplicates.</p>
    <p>If neither of the first two cards is ${RARITY[rates.floor]} or better, the third will be.</p>
  </details>`;
}

function packOdds(def, type) {
  const rates = RATES[type];
  const tiers = TIERS.map((t) => `<div><dt>${RARITY[t]}</dt><dd class="t-${t}">${pct(rates[t])}</dd></div>`).join('');
  return `<div class="pack-odds odds">
    <b>Base odds per card</b>
    <dl>${tiers}</dl>
    <span id="pack-guarantee">At least one ${RARITY[rates.floor]} card or better</span>
    ${packDetails(def, type)}
  </div>`;
}

export class Shop {
  constructor({ save, persist, sound, onCollection, onDust, onClose, onOpenBook, currentGalaxy, ads }) {
    Object.assign(this, { save, persist, sound, onCollection, onDust, onClose, onOpenBook, currentGalaxy, ads });
    $('ad-offer')?.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.closeOffer();
    });
    $('ad-no')?.addEventListener('click', () => this.closeOffer());
    this.tab = currentGalaxy();
    $('shop-close').addEventListener('click', () => this.close());
    $('shop-body').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id, type } = btn.dataset;
      if (action === 'pack') this.showPack(id, type);
      if (action === 'tab') { this.tab = id; this.render(); }
      if (action === 'free') this.offerFree(id);
      if (action === 'book') { this.close(); this.onOpenBook?.(this.tab); }
    });
  }

  isOpen() {
    return !$('shop').classList.contains('hidden') || !$('pack').classList.contains('hidden');
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  open(tab = this.currentGalaxy()) {
    this.tab = tab;
    $('shop').classList.remove('hidden');
    this.render();
  }

  close() {
    clearTimeout(this.packTimer);
    $('shop').classList.add('hidden');
    $('pack').classList.add('hidden');
    this.onClose?.();
  }

  render() {
    renderKeepingTabs($('shop-body'), () => this.renderBody());
  }

  renderBody() {
    $('shop-dust').textContent = this.save.stardust;
    const dust = this.save.stardust;
    $('shop-body').innerHTML = `
      <p class="shop-note">Every pack holds <b>3 cards</b> from one biome's collection. Choose a pack to preview its odds.
      You only spend stardust when you open it.</p>
      ${oddsTable()}
      ${galaxyTabs(this.save, this.tab, this.currentGalaxy())}
      <div class="pack-list">${GALAXIES[this.tab].biomes.map((b) => {
        const def = BIOMES[b];
        const found = def.finds.filter(([, n]) => this.save.finds[`${b}:${n}`]).length;
        const mastered = masteredIn(this.save, [b]);
        return `<div class="pack-row">
          <span class="pack-icon">${SKINS[def.creature].emoji}</span>
          <div class="pack-name"><b>${def.name}</b><button class="link" data-action="book" title="Open the collection">${found}/${def.finds.length} collected</button><button class="link" data-action="book" title="Open the collection">${mastered}/${def.finds.length} mastered</button></div>
          ${this.ads.enabled ? `<button class="buy free" data-action="free" data-id="${b}" title="Watch an ad for a free Card pack" aria-label="Watch an ad for a free ${def.name} Card pack">🎬 Free</button>` : ''}
          ${Object.entries(PACKS).map(([type, pk]) => `<button class="buy ${BUY_CLASS[type]}${dust < pk.cost ? ' short' : ''}" data-action="pack" data-id="${b}" data-type="${type}" title="Preview ${pk.name}" aria-label="Preview ${pk.name} for ${def.name}, ${pk.cost} stardust">${pk.icon} ✨${pk.cost}</button>`).join('')}
        </div>`;
      }).join('')}</div>`;
  }

  offerFree(biomeId) {
    const def = BIOMES[biomeId];
    const odds = TIERS.map((t) => `${pct(RATES.standard[t])} ${RARITY[t]}`).join(' · ');
    this.offerAd({
      title: 'Free Card pack?',
      body: `<p>Watch an ad for 3 random <b>${def.name}</b> cards. At least one will be uncommon or better.</p>
        <p class="offer-odds">Base odds per card<br>${odds}</p>
        ${packDetails(def, 'standard')}`,
      kind: 'pack',
      onReward: () => {
        const cards = drawPack(this.save, biomeId, 'standard');
        this.persist();
        track('pack/free-video');
        return () => {
          this.onCollection();
          this.sound.purchase();
          this.showPack(biomeId, 'standard', cards, { free: true });
        };
      },
    });
  }

  // Save in adViewed. Keep the reveal for afterAd, once Google has closed the ad.
  offerAd({ title, body, kind, onReward }) {
    if (this.offerOpen || !this.ads.ready || !navigator.onLine) return;
    const dialog = $('ad-offer');
    const watch = $('ad-watch');
    const no = $('ad-no');
    this.offerOpen = true;
    let reveal;
    const prompt = (heading, content, action) => {
      $('ad-offer-body').innerHTML = `<div class="offer-emoji">🎬</div><h2 id="ad-offer-title">${heading}</h2>${content}`;
      watch.classList.toggle('hidden', !action);
      watch.onclick = action ?? null;
      no.textContent = action ? 'No thanks' : 'OK';
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      no.focus({ preventScroll: true });
    };
    prompt('Finding an ad…', '');
    no.textContent = 'Cancel';
    this.ads.request(kind, {
      onReady: (show) => {
        track(`ad-offer/${kind}`);
        prompt(title, body, show);
      },
      onStart: () => dialog.close(),
      onReward: () => {
        reveal = onReward();
        track(`ad-watched/${kind}`);
      },
      onFinish: (outcome) => {
        if (outcome === 'viewed') {
          this.closeOffer();
          reveal?.();
        } else if (outcome === 'dismissed') {
          prompt('Ad closed', '<p>No reward this time. You can keep playing.</p>');
        } else if (!navigator.onLine) {
          this.closeOffer();
        } else {
          prompt('No ads available', '<p>Please try again later.</p>');
        }
      },
    });
  }

  closeOffer() {
    if (!this.offerOpen || this.ads.showing) return;
    this.ads.cancel();
    this.offerOpen = false;
    $('ad-watch').onclick = null;
    $('ad-offer').close();
  }

  // ---- pack opening -------------------------------------------------------

  buyPack(biomeId, type) {
    const cost = PACKS[type].cost;
    if (this.save.stardust < cost) {
      this.sound.deny();
      return;
    }
    this.save.stardust -= cost;
    const cards = drawPack(this.save, biomeId, type);
    this.persist();
    track(`pack/${type}`);
    this.onDust();
    this.onCollection();
    this.sound.purchase();
    return cards;
  }

  backToShop(biomeId, type) {
    $('pack').classList.add('hidden');
    const odds = $('shop-body').querySelector('.odds')?.open;
    this.open(this.tab);
    $('shop-body').querySelector('.odds').open = odds;
    $('shop-body').querySelector(`[data-id="${biomeId}"][data-type="${type}"]`)?.focus();
  }

  showPack(biomeId, type, cards, opts = {}) {
    const def = BIOMES[biomeId];
    // Rewarded packs already have their cards saved when the ad finishes.
    const preview = !cards;
    const cost = PACKS[type].cost;
    const short = preview && this.save.stardust < cost;
    const hint = short ? `Need ${cost - this.save.stardust} more stardust`
      : preview ? `Tap to open for ${cost} stardust` : 'Tap the pack to open it';
    $('shop').classList.add('hidden');
    $('pack').classList.remove('hidden');
    const stage = $('pack-stage');
    stage.innerHTML = `
      <div class="pack-preview">
        <div>
          <button class="pack-box ${type}" aria-describedby="pack-hint pack-guarantee" ${short ? 'disabled' : ''}>
            <span class="pack-shine"></span>
            <span class="pack-emoji">${SKINS[def.creature].emoji}</span>
            <b>${def.name}</b>
            <small>${opts.free ? 'Free ' : ''}${PACKS[type].name}</small>
          </button>
          <p class="pack-hint" id="pack-hint">${hint}</p>
          ${preview ? '<button class="pill-btn" id="pack-shop">Back to shop</button>' : ''}
        </div>
        ${packOdds(def, type)}
      </div>`;
    $('pack-actions').innerHTML = '';
    const box = stage.querySelector('.pack-box');
    const back = $('pack-shop');
    back?.addEventListener('click', () => this.backToShop(biomeId, type));
    (short ? back : box).focus({ preventScroll: true });
    box.addEventListener('keydown', (e) => {
      if (e.repeat && e.key === 'Enter') e.preventDefault();
    });
    box.addEventListener('click', () => {
      if (box.classList.contains('shake')) return;
      if (preview) {
        cards = this.buyPack(biomeId, type);
        if (!cards) return;
        back.disabled = true;
      }
      box.classList.add('shake');
      this.sound.packShake();
      this.packTimer = setTimeout(() => {
        this.sound.packRip();
        $('pack-flash').classList.remove('go');
        void $('pack-flash').offsetWidth;
        $('pack-flash').classList.add('go');
        this.showCards(biomeId, type, cards, opts);
      }, 700);
    });
  }

  showCards(biomeId, type, cards, opts = {}) {
    const stage = $('pack-stage');
    stage.innerHTML = `<div class="cards">${cards.map((c, i) => `
      <button class="card ${c.rarity}" style="animation-delay:${i * 0.12}s" data-i="${i}" aria-label="Flip card ${i + 1}">
        <span class="card-inner">
          <span class="card-back" aria-hidden="true">✦</span>
          <span class="card-front">
            ${c.isNew ? '<em class="ribbon">NEW!</em>' : `<em class="dupe">×${c.count}</em>`}
            <span class="card-emoji">${c.emoji}</span>
            <b>${c.name}</b>
            <small>${RARITY[c.rarity]}</small>
            ${this.rankHtml(c)}
          </span>
        </span>
      </button>`).join('')}</div>
      <p class="pack-hint">Tap each card to flip it</p>`;
    let flipped = 0;
    stage.querySelector('.card').focus({ preventScroll: true });
    stage.querySelectorAll('.card').forEach((el) => el.addEventListener('click', (event) => {
      if (el.classList.contains('flipped')) return;
      el.classList.add('flipped');
      el.removeAttribute('aria-label');
      el.setAttribute('aria-disabled', 'true');
      if (!event.detail) stage.querySelector('.card:not(.flipped)')?.focus({ preventScroll: true });
      const c = cards[Number(el.dataset.i)];
      this.sound.cardFlip();
      setTimeout(() => this.sound.discovery(c.rarity, c.isNew), 180);
      if (++flipped === cards.length) this.packDone(biomeId, type, opts);
    }));
  }

  // rank name and a progress bar; a rank-up or mastery gets a headline
  rankHtml(c) {
    const r = rankInfo(c.rarity, c.count);
    const head = c.mastered ? 'Mastered!' : c.rankUp ? `Rank up!<br>${r.name}` : r.name;
    return `<span class="rank-box${c.mastered ? ' gold' : ''}"><em class="rank-head${c.rankUp ? ' up' : ''}">${head}</em>`
      + `<i class="rank-bar" style="background:linear-gradient(90deg, ${rankStops(c.rarity, c.count, 100, 3, '%')})"></i></span>`;
  }

  packDone(biomeId, type, opts = {}) {
    const cost = PACKS[type].cost;
    const can = this.save.stardust >= cost;
    this.packTimer = setTimeout(() => {
      $('pack-stage').querySelector('.pack-hint').textContent = `✨ ${this.save.stardust} stardust left`;
      $('pack-actions').innerHTML = `
        ${opts.free && this.ads.enabled ? '<button class="btn" id="pack-free">🎬 Another free pack</button>' : ''}
        <button class="btn ${opts.free ? 'secondary' : ''}" id="pack-again" ${can ? '' : 'disabled'}>Open another ✨${cost}</button>
        <button class="btn secondary" id="pack-shop">Back to shop</button>
        <button class="btn secondary" id="pack-done">Done</button>`;
      $('pack-again').addEventListener('click', () => this.showPack(biomeId, type));
      $('pack-free')?.addEventListener('click', () => this.offerFree(biomeId));
      $('pack-shop').addEventListener('click', () => this.backToShop(biomeId, type));
      $('pack-done').addEventListener('click', () => this.close());
    }, 600);
  }
}
