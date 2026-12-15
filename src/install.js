// The first worker activates only after Workbox has cached the whole game.
// Updates wait until every window using the previous build has closed.
async function prepareOffline(status) {
  if (import.meta.env.DEV) {
    status.textContent = 'Offline play is available in production builds.';
    return;
  }
  if (!navigator.serviceWorker) {
    status.textContent = 'Offline play is unavailable in this browser.';
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    const worker = registration.active || registration.waiting || registration.installing;
    function update() {
      if (worker.state === 'activated') status.textContent = 'Ready to play offline';
      if (worker.state === 'redundant') status.textContent = 'Connect and reopen Blorbit to try again.';
    }
    worker.addEventListener('statechange', update);
    update();
  } catch {
    status.textContent = 'Couldn’t prepare offline play. Reopen Blorbit while online to try again.';
  }
}

function showInstructions($) {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let steps;
  if (ios) {
    steps = [
      'Open Blorbit in Safari and tap <b>Share</b>. You may need to tap <b>More</b> first.',
      'Choose <b>Add to Home Screen</b>.',
      'Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.',
    ];
  } else if (/Android/.test(ua)) {
    steps = ['Open Blorbit in Chrome and tap the menu.', 'Choose <b>Add to Home screen</b>, then <b>Install</b>.'];
  } else if (/Macintosh/.test(ua) && /Version\/.*Safari/.test(ua)) {
    steps = ['In Safari, choose <b>File → Add to Dock</b>.', 'Click <b>Add</b>.'];
  } else {
    steps = [
      'Look for <b>Install</b> in the address bar or browser menu.',
      'If it’s missing, try Chrome or Edge, or check if Blorbit is already installed.',
    ];
  }
  $('install-steps').innerHTML = steps.map((step) => `<li>${step}</li>`).join('');
  $('install-save').classList.toggle('hidden', !ios);
  $('install-dialog').showModal();
}

export function initInstall($) {
  prepareOffline($('offline-status'));
  const button = $('settings-install');
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
  let prompt;
  function hideInstall() {
    prompt = null;
    button.classList.add('hidden');
    if ($('install-dialog').open) $('install-dialog').close();
  }
  if (installed.matches || navigator.standalone) return hideInstall();

  window.addEventListener('appinstalled', hideInstall);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event;
  });
  async function install() {
    if (!prompt) return showInstructions($);
    const request = prompt;
    prompt = null; // each browser prompt can only be used once
    try {
      await request.prompt();
      if ((await request.userChoice).outcome === 'accepted') hideInstall();
    } catch {
      showInstructions($);
    }
  }
  button.addEventListener('click', install);
}
