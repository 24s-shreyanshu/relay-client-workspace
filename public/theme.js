(() => {
  const root = document.documentElement;
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  let preference = null;
  try {
    preference = localStorage.getItem('relay-theme');
  } catch {}
  if (!['day', 'dark'].includes(preference)) preference = null;

  function apply(theme) {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#f5f6f4' : '#121316');
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    });
  }

  function followPreference() {
    apply(preference || (systemTheme.matches ? 'dark' : 'day'));
  }

  // The new theme opens from the button that was pressed.
  function reveal(theme, button) {
    if (theme === root.dataset.theme) return;
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply(theme);
    const box = button.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => apply(theme)).ready.then(() => root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 500, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' },
    )).catch(() => {});
  }

  followPreference();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply(root.dataset.theme), { once: true });
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-theme-choice]');
    if (!button || !['day', 'dark'].includes(button.dataset.themeChoice)) return;
    preference = button.dataset.themeChoice;
    reveal(preference, button);
    try {
      localStorage.setItem('relay-theme', preference);
    } catch {}
  });
  systemTheme.addEventListener('change', () => {
    if (!preference) followPreference();
  });
  window.addEventListener('storage', event => {
    if (event.key !== 'relay-theme' && event.key !== null) return;
    preference = ['day', 'dark'].includes(event.newValue) ? event.newValue : null;
    followPreference();
  });
})();
