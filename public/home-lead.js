/* The lead you follow. A visitor types a customer's name into a cell on the first screen.
   That name becomes a card, and the card goes down the page with them: New, Contacted, In progress, Proposal sent, Won.
   Nothing typed here is sent anywhere. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 1001px)'), still = () => document.documentElement.dataset.still === 'on';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, ease = x => { x = clamp(x); return x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
  const DEFAULT = 'Northstar Studio', STAGES = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won'];
  // What happens to the lead at each stop on the page.
  const STOPS = { hero: [0, 'Call back after 3', ''], how: [1, 'Post the samples', 'Asha'], try: [2, 'Send the proposal', 'Ravi'], control: [3, 'Wait for their answer', 'Ravi'], phone: [3, 'They called. Reply today', 'You'], ask: [3, 'Answer their questions', 'You'], start: [4, 'Agree a start date', 'You'] };
  const input = $('#lead-name'), form = $('#lead-form'), plane = $('#plane'), hero = $('.hero'); if (!input || !plane) return;
  let name = DEFAULT;

  /* The sheet on the first screen: nine rows with a thickness, moving like a slow wave */
  const LIST = [['Harbor & Co.', 'Tom H.', 'New', 0], ['Tidewater Books', 'Nora P.', 'New', 0], ['Maple Lane Foods', 'Anil K.', 'Contacted', 1], ['Brightwell Press', 'Sara B.', 'Contacted', 1], null, ['Kite Bakery', 'Leena D.', 'In progress', 2], ['Oak & Iron', 'Joel M.', 'Proposal sent', 3], ['Fernhill School', 'Mrs. Dutta', 'Won', 4], ['Lakeside Dental', 'Dr. Rao', 'In progress', 2]];
  const rows = LIST.map((l, i) => {
    const row = document.createElement('div'); row.className = 'slab' + (l ? l[3] === 4 ? ' won' : '' : ' yours'); row.style.top = 44 + i * 58 + 'px';
    row.innerHTML = '<div class="top-face"><i></i><b></b><span></span><u></u></div><div class="front-face"></div><div class="side-face"></div>';
    $('i', row).textContent = i + 1; $('b', row).textContent = l ? l[0] : name; $('span', row).textContent = l ? l[1] : ''; const tag = $('u', row); tag.className = 'tag s' + (l ? l[3] : 0); tag.textContent = l ? l[2] : 'New';
    plane.append(row); return { row, z: 0 };
  });
  const YOURS = LIST.indexOf(null);

  /* The card */
  const card = document.createElement('div'); card.className = 'follow'; card.setAttribute('aria-hidden', 'true');
  card.innerHTML = '<div class="follow-front"><span class="tag s0">New</span><strong></strong><p></p><footer><span class="av"></span><span></span></footer><em>Won</em></div><div class="follow-back"><svg viewBox="0 0 64 64" width="64" height="64" fill="none"><path d="M9 15 21 49 32 25 43 49 55 15" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
  document.body.append(card);
  const front = $('.follow-front', card), tag = $('.tag', card), title = $('strong', card), next = $('p', card), who = $('footer', card);
  const docks = $$('[data-dock]').map(e => ({ e, key: e.dataset.dock })); let shown = '';
  function show(key) {
    if (key === shown) return; shown = key; const [stage, step, person] = STOPS[key];
    tag.className = 'tag s' + stage; tag.textContent = STAGES[stage]; next.textContent = step; who.firstChild.textContent = person ? person[0] : '?'; who.lastChild.textContent = person || 'Nobody yet';
    card.classList.toggle('is-won', stage === 4); docks.forEach(d => d.e.classList.toggle('here', d.key === key)); if (stage === 4) party();
  }

  /* Little cells fly out when the lead is won */
  let last = -1e9; const COLOURS = ['#ffe14d', '#fff', '#86efb0', '#ffe14d', '#8d9df0'];
  function party() {
    if (calm.matches || still() || performance.now() - last < 4000) return; last = performance.now();
    setTimeout(() => {
      const r = front.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, box = document.createElement('div'); box.className = 'cells-fly'; box.setAttribute('aria-hidden', 'true'); document.body.append(box);
      for (let i = 0; i < 90; i++) {
        const c = document.createElement('i'), a = Math.random() * 6.28, far = 160 + Math.random() * 420, dx = Math.cos(a) * far, dy = Math.sin(a) * far * .7 - 160, w = 14 + Math.random() * 26, turn = (Math.random() - .5) * 900;
        c.style.cssText = `width:${w}px;height:${8 + Math.random() * 5}px;background:${COLOURS[i % COLOURS.length]}`; box.append(c);
        c.animate([{ transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 1 }, { transform: `translate(${x + dx}px,${y + dy}px) rotate(${turn * .6}deg)`, opacity: 1, offset: .4, easing: 'ease-in' }, { transform: `translate(${x + dx * 1.15}px,${y + dy + 520}px) rotate(${turn}deg)`, opacity: 0 }], { duration: 1900 + Math.random() * 900, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
      }
      setTimeout(() => box.remove(), 3000);
    }, 260);
  }

  /* Typing: the row, the card, the board and the last heading all take the name */
  function rename() {
    name = input.value.replace(/\s+/g, ' ').trim() || DEFAULT; title.textContent = name; $('b', rows[YOURS].row).textContent = name; $$('[data-lead-name]').forEach(e => { e.textContent = name; });
    document.dispatchEvent(new CustomEvent('leadname', { detail: name })); poke = 1; wake();
  }
  input.addEventListener('input', rename);
  form.addEventListener('submit', e => { e.preventDefault(); input.blur(); poke = 1.6; $('#how').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); });

  /* Where the card is: it rests at a stop. When that stop leaves the screen, it waits small at the right edge,
     and when the next stop comes up, it turns over once and lands there. Everything follows the scroll, so it also runs backwards. */
  let poke = 0, clock = 0, prev = 0, running = false, mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const SIZE = { hero: .98, phone: .92, start: 1.32 }, fit = () => { SIZE.hero = .98 * (parseFloat(getComputedStyle(plane).scale) || 1); }; // The card shrinks with the sheet on small laptops.
  function place() {
    const W = document.documentElement.clientWidth, H = innerHeight, end = document.documentElement.scrollHeight - H;
    const stops = docks.filter(d => d.e.offsetParent).map(d => { const r = d.e.getBoundingClientRect(); return { key: d.key, x: r.left + r.width / 2, y: r.top + r.height / 2, s: SIZE[d.key] || 1 }; }); if (!stops.length) return;
    const arrival = i => { let k = clamp((H + 40 - stops[i].y) / (H * .38)); if (i === 1) k *= clamp(scrollY / 160); if (i === stops.length - 1) k = Math.max(k, clamp((scrollY - end + 200) / 180)); return k; };
    let i = 0; while (i < stops.length - 1 && arrival(i + 1) >= 1) i++;
    const a = stops[i], b = stops[i + 1]; let come = b ? arrival(i + 1) : 0, stay = b ? clamp((a.y - 70) / 170) : 1;
    if (!wide.matches) { show((come > .5 ? b : a).key); return; }
    if (calm.matches) { come = come > .5 ? 1 : 0; stay = stay > .3 ? 1 : 0; } else { come = ease(come); stay = ease(stay); }
    show((come > .5 ? b : a).key);
    const wait = { x: W - 88, y: H * .46, s: .5 }, from = { x: mix(wait.x, a.x, stay), y: mix(wait.y, a.y, stay), s: mix(wait.s, a.s, stay) }, to = b || a;
    const inHero = a.key === 'hero', tilt = inHero ? stay * (1 - come) : 0, fly = Math.sin(Math.PI * come), idle = still() || calm.matches ? 0 : Math.sin(clock * 1.5) * mix(3, 9, tilt) * (1 - fly);
    const x = mix(from.x, to.x, come), y = mix(from.y, to.y, come) + idle, size = mix(from.s, to.s, come) * (1 - .12 * fly), rest = (1 - stay) * (1 - come);
    card.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) perspective(1500px) scale(${size}) rotateX(${52 * tilt + mouse.y * mix(3, 5, tilt)}deg) rotateZ(${-36 * tilt + 7 * rest + 6 * fly * (i % 2 ? -1 : 1)}deg) rotateY(${come * 360 + mouse.x * 6 * (1 - tilt)}deg)`;
    card.style.setProperty('--lift', Math.max(tilt, fly * .7, rest * .3)); card.style.opacity = 1;
  }
  function wave() {
    rows.forEach((r, i) => { const to = 16 + 13 * Math.sin(clock * 1.25 - i * .62) + (i === YOURS ? -14 : 0) + poke * 26 * Math.exp(-((i - YOURS) ** 2) / 3); r.row.style.transform = `translateZ(${to}px)`; });
    plane.style.transform = `rotateX(${52 + mouse.y * 4}deg) rotateZ(${-36 + mouse.x * 5}deg)`;
  }
  function frame(t) {
    if (document.documentElement.classList.contains('intro-pending')) { running = false; return; }
    const dt = Math.min(50, t - prev) / 1000; prev = t; const moving = !still() && !calm.matches; if (moving) clock += dt; poke = poke > .01 ? poke * Math.exp(-dt * 3) : 0;
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 4); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 4);
    const top = hero.getBoundingClientRect().bottom > 0; if (top) wave(); place();
    if (!document.hidden && (moving || poke || Math.abs(mouse.tx - mouse.x) > .01)) requestAnimationFrame(frame); else running = false;
  }
  function wake() { if (running || document.hidden || document.documentElement.classList.contains('intro-pending')) return; running = true; prev = performance.now(); requestAnimationFrame(frame); }
  addEventListener('scroll', () => { if (!running) place(); wake(); }, { passive: true }); addEventListener('resize', () => { fit(); wake(); });
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || calm.matches) return; mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = -(e.clientY / innerHeight * 2 - 1); wake(); }, { passive: true });
  document.addEventListener('workmanagvi:home-ready', wake);
  document.addEventListener('visibilitychange', wake); document.fonts?.ready.then(wake); new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['data-still', 'data-theme'] });
  title.textContent = name; fit(); show('hero'); wave(); place(); wake();
})();
