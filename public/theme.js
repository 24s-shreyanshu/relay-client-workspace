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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#eceef0' : '#101112');
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    });
  }

  function followPreference() {
    apply(preference || (systemTheme.matches ? 'dark' : 'day'));
  }

  followPreference();
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-theme-choice]');
    if (!button || !['day', 'dark'].includes(button.dataset.themeChoice)) return;
    preference = button.dataset.themeChoice;
    apply(preference);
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
