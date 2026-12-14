const photos = [
  { id: 'clients', name: 'Client table', width: 268, height: 168 },
  { id: 'control', name: 'Access controls', width: 216, height: 256 },
  { id: 'reviews', name: 'Edit reviews', width: 248, height: 184 },
  { id: 'followups', name: 'Follow-ups', width: 232, height: 232 },
  { id: 'imports', name: 'Import preview', width: 224, height: 280 },
];
const path = (photo, theme) => `/features/${photo.id}-${theme}.svg`;

export function featureStrip() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'day';
  return `<section class="feature-strip" tabindex="0" aria-label="Feature previews. Motion pauses while focused.">
    <div class="feature-strip-window" aria-hidden="true"><div class="feature-strip-track">${Array.from({ length: 3 }, () => `<div class="feature-strip-group">${photos.map((photo, index) => `<div class="feature-strip-photo" data-strip-photo="${index}"><img src="${path(photo, theme)}" alt="" width="${photo.width}" height="${photo.height}" decoding="async"><span>${photo.name}</span></div>`).join('')}</div>`).join('')}</div></div>
    <p class="visually-hidden">Illustrative previews with sample data: client records, access controls, edit reviews, follow-ups, and import previews.</p>
  </section>`;
}

export function mountFeatureStrip(root) {
  if (!root) return;
  const events = new AbortController();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const track = root.querySelector('.feature-strip-track');
  let hover = false, focused = false, inView = false, dead = false, themeTicket = 0;
  let theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'day';
  const on = (target, event, handler) => target.addEventListener(event, handler, { signal: events.signal });

  function paint() {
    root.classList.toggle('strip-running', !dead && !motion.matches && !hover && !focused && inView && !document.hidden && !document.querySelector('.logo-intro[open]'));
  }
  function size() {
    track.style.setProperty('--strip-span', root.querySelector('.feature-strip-group').getBoundingClientRect().width + 'px');
  }
  function destroy() {
    if (dead) return;
    dead = true;
    root.classList.remove('strip-running');
    intersection.disconnect(); body.disconnect(); themes.disconnect(); resize.disconnect(); events.abort();
  }
  async function updateTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'day';
    const ticket = ++themeTicket;
    if (next === theme) return;
    try {
      await Promise.all(photos.map(photo => { const img = new Image(); img.src = path(photo, next); return img.decode(); }));
      if (dead || ticket !== themeTicket) return;
      theme = next;
      root.querySelectorAll('[data-strip-photo]').forEach(item => {
        item.querySelector('img').src = path(photos[Number(item.dataset.stripPhoto)], theme);
      });
    } catch { /* Keep the loaded photos if alternate assets fail. */ }
  }

  const intersection = new IntersectionObserver(entries => { inView = entries[0].isIntersecting; paint(); }, { threshold: .1 });
  intersection.observe(root);
  const body = new MutationObserver(() => { if (!root.isConnected) return destroy(); paint(); });
  body.observe(document.body, { childList: true });
  const themes = new MutationObserver(updateTheme);
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const resize = new ResizeObserver(size);
  resize.observe(root);
  on(root, 'mouseenter', () => { if (matchMedia('(hover:hover)').matches) { hover = true; paint(); } });
  on(root, 'mouseleave', () => { hover = false; paint(); });
  on(root, 'focusin', () => { focused = true; paint(); });
  on(root, 'focusout', () => { focused = false; paint(); });
  on(motion, 'change', paint);
  on(document, 'visibilitychange', paint);
  on(window, 'pagehide', () => { inView = false; paint(); });
  on(window, 'pageshow', () => { const b = root.getBoundingClientRect(); inView = b.bottom > 0 && b.top < innerHeight; paint(); });
  size(); paint();
  return { destroy };
}
