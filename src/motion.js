export let reducedMotion = false;

export function initMotion(save, persist) {
  const system = window.matchMedia('(prefers-reduced-motion: reduce)');
  const picker = document.getElementById('motion-picker');
  function sync() {
    reducedMotion = save.motion === 'on' || (save.motion === 'system' && system.matches);
    document.body.classList.toggle('reduce-motion', reducedMotion);
    for (const button of picker.querySelectorAll('button')) {
      const active = button.dataset.motion === save.motion;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active);
    }
  }
  system.addEventListener('change', sync);
  picker.addEventListener('click', (event) => {
    const choice = event.target.closest('button')?.dataset.motion;
    if (!choice) return;
    save.motion = choice;
    sync();
    persist();
  });
  sync();
}
