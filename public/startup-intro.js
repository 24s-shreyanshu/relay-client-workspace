(() => {
  'use strict';
  const root = document.documentElement;
  const seenKey = 'workmanagvi-startup-v2-seen';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let seen = false, active = false;
  try { seen = sessionStorage.getItem(seenKey) === '1'; } catch {}
  let pending = !seen && !reduced.matches && Boolean(window.HTMLDialogElement?.prototype.showModal);
  if (pending) root.classList.add('intro-pending');

  // If page scripts or the media fail to load, the homepage remains reachable.
  const reveal = () => { pending = false; root.classList.remove('intro-pending'); document.dispatchEvent(new Event('workmanagvi:home-ready')); };
  const pageTimeout = pending ? setTimeout(reveal, 12000) : null;

  function play(replay = false) {
    if (active || !window.HTMLDialogElement?.prototype.showModal) return;
    if (!replay && !pending) return;
    clearTimeout(pageTimeout);
    active = true;
    root.classList.add('intro-pending');
    const previousFocus = document.activeElement;
    const intro = document.createElement('dialog');
    intro.className = 'startup-intro';
    intro.setAttribute('aria-label', 'WorkManaGVi logo introduction');
    intro.innerHTML = `
      <video muted playsinline preload="auto" poster="/workmanagvi-intro-poster.webp" aria-label="Light streams form the WorkManaGVi logo, followed by Your work. In flow."></video>
      <div class="startup-controls"><button type="button" data-intro-sound aria-pressed="false">Sound off</button><button type="button" data-intro-skip autofocus>Skip intro <span aria-hidden="true">→</span></button></div>
      <span class="startup-caption" aria-hidden="true">WORK, IN FLOW</span>
      <span class="startup-progress" aria-hidden="true"><i></i></span>`;
    const video = intro.querySelector('video');
    const progress = intro.querySelector('.startup-progress i');
    let closing = false, cleaned = false, watchdog, closeTimer;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearTimeout(loadingTimeout); clearTimeout(watchdog); clearTimeout(closeTimer);
      video.pause(); intro.remove(); active = false; reveal();
      try { sessionStorage.setItem(seenKey, '1'); } catch {}
      if (previousFocus?.isConnected && previousFocus !== document.body) previousFocus.focus({ preventScroll: true });
      else {
        const main = document.querySelector('#main-content');
        main?.setAttribute('tabindex', '-1'); main?.focus({ preventScroll: true });
      }
    };
    const dismiss = () => {
      if (closing || cleaned) return;
      closing = true; intro.classList.add('is-closing');
      closeTimer = setTimeout(() => { if (intro.open) intro.close(); else cleanup(); }, reduced.matches ? 0 : 220);
    };
    const loadingTimeout = setTimeout(dismiss, 12000);
    intro.addEventListener('close', cleanup, { once: true });
    intro.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    intro.querySelector('[data-intro-skip]').addEventListener('click', dismiss);
    intro.querySelector('[data-intro-sound]').addEventListener('click', event => {
      video.muted = !video.muted;
      event.currentTarget.textContent = video.muted ? 'Sound off' : 'Sound on';
      event.currentTarget.setAttribute('aria-pressed', String(!video.muted));
    });
    video.addEventListener('playing', () => {
      clearTimeout(loadingTimeout); clearTimeout(watchdog);
      watchdog = setTimeout(dismiss, Math.max(15000, ((video.duration || 7.4) + 8) * 1000));
    });
    video.addEventListener('timeupdate', () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 7.4;
      progress.style.transform = `scaleX(${Math.min(1, video.currentTime / duration)})`;
    });
    video.addEventListener('ended', dismiss, { once: true });
    video.addEventListener('error', dismiss, { once: true });
    document.body.append(intro);
    try {
      intro.showModal();
      video.muted = true;
      video.src = matchMedia('(max-width: 600px)').matches ? '/workmanagvi-intro-portrait.mp4' : '/workmanagvi-intro.mp4';
      video.play().catch(dismiss);
    } catch { cleanup(); }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-replay-logo]')) play(true);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => play(), { once: true });
  else play();
})();
