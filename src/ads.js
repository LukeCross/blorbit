// Google AdSense H5 Games Ads. https://developers.google.com/ad-placement/apis
// The dev server always uses Google's test mode, even with a publisher ID set.
const DEV = import.meta.env.DEV;
const client = __MONETIZED__ ? (import.meta.env.VITE_ADSENSE_CLIENT || '').trim().replace(/^pub-/, 'ca-pub-') : '';
const CLIENT = DEV ? 'ca-pub-123456789' : /^ca-pub-\d{16}$/.test(client) ? client : '';

export class RewardedAds {
  constructor(sound) {
    this.enabled = __MONETIZED__ && !!CLIENT;
    this.sound = sound;
    this.ready = false;
    this.showing = false;
    this.consentApplies = false;
    if (!this.enabled) return;

    window.addEventListener('offline', () => {
      document.body.classList.remove('ads-ready');
      if (!this.showing) this.active?.finish();
    });
    window.addEventListener('online', () => {
      if (!this.script) this.load();
      document.body.classList.toggle('ads-ready', this.ready);
    });
    if (navigator.onLine) this.load();
  }

  load() {
    window.googlefc ??= {};
    window.googlefc.callbackQueue ??= [];
    // AdSense supplies its own US opt-out link. Only Ad Manager supports overriding it.
    window.googlefc.callbackQueue.push({
      CONSENT_API_READY: () => window.__tcfapi?.('addEventListener', 0, (data, success) => {
        if (!success) return;
        this.consentApplies = !!data?.gdprApplies;
        this.onConsentChange?.();
      }),
    });

    window.adsbygoogle ??= [];
    window.adBreak = window.adConfig = (options) => window.adsbygoogle.push(options);
    const script = this.script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.adClient = CLIENT;
    if (DEV) script.dataset.adbreakTest = 'on';
    script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT;
    script.onerror = () => {
      this.ready = false;
      document.body.classList.remove('ads-ready');
      this.active?.finish();
    };
    this.lastSound = this.soundState();
    window.adConfig({
      preloadAdBreaks: 'on',
      sound: this.lastSound,
      onReady: () => {
        this.ready = true;
        document.body.classList.toggle('ads-ready', navigator.onLine);
      },
    });
    document.head.appendChild(script);
  }

  soundState() {
    return this.sound.muted || !this.sound.volume ? 'off' : 'on';
  }

  syncSound() {
    const sound = this.soundState();
    if (!this.script || sound === this.lastSound) return;
    this.lastSound = sound;
    window.adConfig({ sound });
  }

  openConsentSettings() {
    if (!this.consentApplies || !window.googlefc?.showRevocationMessage) return false;
    window.googlefc.callbackQueue.push(window.googlefc.showRevocationMessage);
    return true;
  }

  cancel() {
    if (this.showing || !this.active) return;
    clearTimeout(this.active.timer);
    this.active = null;
  }

  // One placement per tap. Google can finish an ignored placement during the next
  // request, so callbacks must still belong to the current offer.
  request(kind, { onReady, onStart, onReward, onFinish }) {
    if (!this.ready || !navigator.onLine || this.active) return onFinish('unavailable');
    const offer = this.active = {};
    let outcome = 'unavailable';
    const finish = offer.finish = () => {
      if (this.active !== offer) return;
      clearTimeout(offer.timer);
      this.active = null;
      this.showing = false;
      if (offer.started) this.sound.pauseForAd(false);
      onFinish(outcome);
    };
    const show = () => {
      if (this.active !== offer || this.showing) return;
      if (!navigator.onLine) return finish();
      this.showing = true;
      // A stale showAdFn can silently do nothing. Never time out a playing ad.
      offer.timer = setTimeout(finish, 8000);
      try {
        if (offer.showAd() === false) finish();
      } catch {
        finish();
      }
    };
    offer.timer = setTimeout(finish, 8000);
    try {
      window.adBreak({
        type: 'reward',
        name: kind,
        beforeReward: (showAd) => {
          if (this.active !== offer || offer.showAd) return;
          clearTimeout(offer.timer);
          offer.showAd = showAd;
          onReady(show);
        },
        beforeAd: () => {
          if (this.active !== offer || !this.showing || offer.started) return;
          clearTimeout(offer.timer);
          offer.started = true;
          this.sound.pauseForAd(true);
          onStart();
        },
        adViewed: () => {
          if (this.active !== offer || !offer.started || outcome !== 'unavailable') return;
          outcome = 'viewed';
          onReward();
        },
        adDismissed: () => {
          if (this.active === offer && offer.started && outcome !== 'viewed') outcome = 'dismissed';
        },
        afterAd: finish,
        adBreakDone: finish,
      });
    } catch {
      finish();
    }
  }
}
