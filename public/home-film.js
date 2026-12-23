/* The introduction film. The page draws it live from one clock, so there is no video file to load. */
(() => {
  'use strict';
  const box = document.querySelector('#film'), chapters = [...document.querySelectorAll('#chap button')]; if (!box) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), END = 17.6, W = 1600, H = 900;
  const STATUS = [['New', '#1d63ed', '#fff', 'Call back after 3'], ['Contacted', '#ffc42e', '#141519', 'Book a visit'], ['In progress', '#ff6b2c', '#141519', 'Send the photos'], ['Proposal sent', '#7443ee', '#fff', 'Check in about the quote'], ['Won', '#0f9d58', '#fff', 'Agree a start date']];
  const TEAM = { Asha: '#3b404b', Ravi: '#1d63ed', Meera: '#b93c0b' };
  const LEADS = [['Harbor & Co.', 'Tom H.', 'Moving in March', 0, 'Asha'], ['Maple Lane Foods', 'Anil K.', 'Asked for samples', 1, 'Asha'], ['Brightwell Press', 'Sara B.', 'Met at the book fair', 1, 'Ravi'], ['Kite Bakery', 'Leena D.', 'Send photos of the shelves', 2, 'Meera'], ['Northstar Studio', 'Priya N.', 'Wants a quote for the new site', 4, 'Ravi'], ['Oak & Iron', 'Joel M.', 'Needs a price', 3, 'Ravi'], ['Fernhill School', 'Mrs. Dutta', 'New signs for the hall', 4, 'Meera'], ['Tidewater Books', 'Nora P.', 'Wants a call back', 0, 'Meera'], ['Lakeside Dental', 'Dr. Rao', 'Waiting room and front desk', 2, 'Asha'], ['Rowan Print', 'Imran S.', 'Needs a price list', 1, 'Ravi']];
  const HERO = 4, FIRST = 9; // the hero is the fifth lead; the leads start on the tenth row of the sheet
  const safe = s => s.replace(/&/g, '&amp;'), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, part = (t, a, b) => clamp((t - a) / (b - a));
  const inOut = x => { x = clamp(x); return x < .5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2; }, out = x => 1 - (1 - clamp(x)) ** 4, back = x => { x = clamp(x) - 1; return 1 + 2.3 * x ** 3 + 1.3 * x ** 2; };
  const add = (parent, name, html = '') => { const e = document.createElement('div'); e.className = name; e.innerHTML = html; parent.append(e); return e; };
  const put = (e, transform, opacity = 1) => { const on = opacity > .004; e.style.display = on ? '' : 'none'; if (!on) return; e.style.transform = transform; e.style.opacity = opacity; };
  const words = text => text.split(' ').map(w => `<span><i>${w}</i></span>`).join(' '), avatar = who => `<em style="background:${TEAM[who]}">${who[0]}</em>`;
  const rise = (e, t, a, b, step = .07) => { const live = t > a && t < b + .6; e.style.visibility = live ? 'visible' : 'hidden'; if (live) [...e.querySelectorAll('i')].forEach((w, i) => { w.style.transform = `translateY(${mix(118, 0, out((t - a - i * step) / .7)) - 118 * inOut((t - b - i * .03) / .5)}%)`; }); };
  const mark = '<svg viewBox="0 0 64 64" fill="none"><path d="M9 15 21 49 32 25 43 49 55 15" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const stage = add(box, 'fx'), room = add(stage, 'fx-room');
  /* 1. The spreadsheet */
  const sheet = add(room, 'fx-sheet'), rows = [];
  for (let i = 0; i < 26; i++) { const l = LEADS[(i - FIRST + 40) % 10], r = add(sheet, 'fx-row', `<b>${i + 1}</b><span>${safe(l[0])}</span><span>${l[1]}</span><span>${l[2]}</span>`); r.style.top = i * 66 - 26 * 33 + 'px'; rows.push(r); }
  const rowY = i => (FIRST + i) * 66 - 26 * 33 + 33;
  /* 3. One wall of colour for each status */
  const walls = STATUS.map(s => { const e = add(stage, 'fx-wall'); e.style.background = s[1]; return e; }), names = STATUS.map(s => { const e = add(stage, 'fx-name', words(s[0].replace(' ', '\u00a0'))); e.style.color = s[2]; return e; });
  const bits = [...Array(84)].map((_, i) => { const e = add(stage, 'fx-bit'), r = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }; e.style.background = i % 6 === 5 ? '#fff' : STATUS[i % 5 === 4 ? 1 : i % 5][1]; e.style.width = 14 + r(1) * 26 + 'px'; e.style.height = 10 + r(2) * 16 + 'px'; return { e, a: r(3) * 6.283, v: 520 + r(4) * 900, up: 420 + r(5) * 700, spin: 200 + r(6) * 900, d: r(7) * .12 }; });
  const night = add(stage, 'fx-wall fx-night');
  /* 2 and 3. The cards */
  const deck = add(stage, 'fx-room'), small = LEADS.map((l, i) => i === HERO ? null : add(deck, 'fx-small', `<div class="fx-front"><strong>${safe(l[0])}</strong><small>${l[2]}</small><u style="background:${STATUS[l[3]][1]};color:${STATUS[l[3]][2]}">${STATUS[l[3]][0]}</u></div><div class="fx-back" style="background:${STATUS[l[3]][1]};color:${STATUS[l[3]][2]}">${mark}</div>`));
  const hero = add(deck, 'fx-hero', `<div class="fx-front"><u></u><strong>Northstar Studio</strong><p></p><footer><span class="fx-face">${avatar('Ravi')}</span><span class="fx-who">Ravi</span></footer></div><div class="fx-back">${mark}</div><div class="fx-strip"><span>Northstar Studio</span><span>Priya N.</span><span>Wants a quote for the new site</span></div>`);
  const H1 = s => hero.querySelector(s), tag = H1('u'), line = H1('p'), front = H1('.fx-front'), reverse = H1('.fx-back'), strip = H1('.fx-strip'), face = H1('.fx-face'), who = H1('.fx-who');
  /* 4. The board */
  const board = add(add(stage, 'fx-room'), 'fx-board'), bars = STATUS.map(s => { const e = add(board, 'fx-bar', `<h4>${s[0]}</h4>`); e.style.background = s[1]; e.style.color = s[2]; return e; }), heights = [0, 0, 0, 0, 0];
  const tiles = [LEADS[HERO], ...LEADS.filter((_, i) => i !== HERO)].map((l, i) => { const e = add(board, 'fx-tile', `<strong>${safe(l[0])}</strong><footer>${avatar(l[4])}<span>${l[4]}</span></footer>`); return { e, col: l[3], row: heights[l[3]]++, at: 12.05 + i * .075 }; });
  const stripes = STATUS.map(s => { const e = add(stage, 'fx-stripe'); e.style.background = s[1]; return e; });
  const lines = [['From a spreadsheet', .25, 2.05], ['to one person', 3.15, 4.85], ['all on one board', 12.1, 13.75], ['Your work. In flow.', 14.75, 17]].map(l => ({ e: add(stage, 'fx-line', words(l[0])), a: l[1], b: l[2], size: 0 }));

  let view = W;
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight, k = Math.max(w / W, h / H); view = Math.min(W, w / k); stage.style.transform = `translate(-50%,-50%) scale(${k})`;
    const size = (e, most, share) => { e.style.fontSize = '100px'; e.style.fontSize = Math.min(most, view * share / Math.max(1, e.scrollWidth) * 100) + 'px'; };
    names.forEach(e => size(e, 330, .92)); lines.forEach((l, i) => size(l.e, i === 3 ? 200 : 146, i === 3 ? .9 : .86)); names.forEach(e => { e.style.left = (W - view) / 2 + view * .04 + 'px'; }); stripes.forEach(e => { e.style.width = view / 5 + 1 + 'px'; });
  };
  const STEP = [5.25, 6.3, 7.3, 8.3, 9.35];
  const seek = t => {
    /* The sheet rushes in, ten rows are selected, then it drops away */
    const land = out(t / 2.2), tilt = mix(74, 57, land), roll = mix(-24, -7, land), slide = mix(-980, -40, land), lift = i => inOut((t - 2.05 - Math.abs(i - HERO) * .05) / .95), gone = inOut((t - 2.35) / .9);
    put(sheet, `translate3d(800px,${mix(590, 1000, gone)}px,${-900 * gone}px) rotateX(${tilt}deg) rotateZ(${roll}deg) translateY(${slide}px)`, t < 3.4 ? 1 - part(t, 2.7, 3.3) : 0);
    if (t < 3.4) rows.forEach((r, i) => { const n = i - FIRST, on = n >= 0 && n < 10 && t > 1.02 + n * .06; r.classList.toggle('on', on); r.style.opacity = n >= 0 && n < 10 ? 1 - part(lift(n), .02, .12) : 1; });
    /* Cards circle the lead that we follow */
    const spin = 560 * out((t - 2.5) / 3.2), leave = inOut((t - 4.75) / .75), circle = Math.min(620, view * .44);
    small.forEach((e, i) => { if (!e) return; const k = lift(i), n = i > HERO ? i - 1 : i, a = n * 40 + spin, rad = a * Math.PI / 180, far = circle * mix(1, 3.2, leave), sx = 800, sy = mix(590, 450, k), x = mix(0, Math.sin(rad) * far, k), y = mix(0, (n - 4) * 34, k), z = mix(0, Math.cos(rad) * far - 160, k);
      put(e, `translate3d(${sx + x}px,${sy + y}px,${z}px) rotateX(${tilt * (1 - k)}deg) rotateZ(${roll * (1 - k)}deg) translateY(${(slide + rowY(i)) * (1 - k)}px) rotateY(${a * k}deg) scale(${mix(.75, 1, k)})`, t > 2 && t < 5.6 ? part(k, .02, .1) * (1 - part(leave, .5, 1)) : 0); });
    /* The lead: a row, then a card that turns over at every status */
    const k = lift(HERO); let at = -1; STEP.forEach((s, j) => { if (t >= s + .2) at = j; }); const now = Math.max(0, at), turn = STEP.reduce((d, s) => d + 360 * inOut((t - s + .1) / .72), 0), deg = turn % 360, moving = STEP.reduce((d, s) => Math.max(d, Math.sin(Math.PI * part(t, s - .1, s + .62))), 0), inColour = inOut((t - 5.1) / .6), win = back((t - 9.75) / .5) * (t > 9.75), quit = inOut((t - 11.3) / .75);
    const up = t < 5.1 ? 450 : mix(450, 345, inColour), big = mix(1, mix(.86, .92, inColour), k) * (1 + .1 * win) * mix(1, .34, quit), wide = Math.min(1, view / 900);
    hero.style.width = mix(1500, 720, k) + 'px'; hero.style.height = mix(66, 400, k) + 'px'; hero.style.marginLeft = -mix(1500, 720, k) / 2 + 'px'; hero.style.marginTop = -mix(66, 400, k) / 2 + 'px';
    put(hero, `translate3d(${mix(800, 1290, quit)}px,${mix(mix(590, up, k), 330, quit)}px,${80 * k + 120 * moving}px) rotateX(${tilt * (1 - k) + 9 * moving}deg) rotateZ(${roll * (1 - k) + 5 * moving - 3 * win * (1 - quit)}deg) translateY(${(slide + rowY(HERO)) * (1 - k)}px) rotateY(${-deg + Math.sin(t * 1.3) * 5 * k * (1 - moving)}deg) scale(${big * mix(1, wide, k)})`, t > 2 ? 1 - part(quit, .75, 1) : 0);
    strip.style.opacity = 1 - part(k, .3, .55); hero.classList.toggle('flat', k < .28); const s = STATUS[now];
    if (hero.dataset.now !== String(now)) { hero.dataset.now = now; tag.textContent = s[0]; tag.style.background = s[1]; tag.style.color = s[2]; line.textContent = s[3]; reverse.style.color = s[1]; }
    const drop = back((t - 3.75) / .5), has = t > 3.75; face.style.transform = `translateY(${mix(-260, 0, has ? clamp(drop, 0, 1.2) : 0)}px) scale(${has ? mix(2.4, 1, clamp(drop, 0, 1.1)) : 1})`; face.style.opacity = part(t, 3.75, 3.85); who.style.opacity = part(t, 4.1, 4.3);
    /* Walls of colour */
    walls.forEach((e, j) => { const a = STEP[j], q = inOut((t - a + .12) / .62), next = j < 4 ? inOut((t - STEP[j + 1] + .12) / .62) : inOut((t - 11.15) / .62); put(e, `translateX(${mix(2300, 0, q) - 420 * next}px) skewX(-11deg)`, q > 0 && t < 12 && next < 1 ? 1 : 0); rise(names[j], t, a + .12, (j < 4 ? STEP[j + 1] : 11.2) - .08); });
    bits.forEach(b => { const u = t - 9.72 - b.d; put(b.e, `translate(${800 + Math.cos(b.a) * b.v * (1 - Math.exp(-u * 1.9))}px,${360 + Math.sin(b.a) * b.v * .4 * (1 - Math.exp(-u * 1.9)) - b.up * u + 900 * u * u}px) rotate(${b.spin * u}deg) rotateX(${b.spin * 1.7 * u}deg)`, u > 0 && u < 1.9 ? 1 : 0); });
    const dark = inOut((t - 11.15) / .62); put(night, `translateX(${mix(2300, 0, dark)}px) skewX(-11deg)`, dark > 0 && t < END ? 1 : 0);
    /* The board swings round to face us, then its colours fill the screen */
    const turnIn = out((t - 11.5) / 1.7), size = Math.min(1, view / 1540), fill = inOut((t - 13.85) / .6), show = t > 11.4 && t < 14.6;
    put(board, `translate3d(800px,${mix(560, 450, turnIn)}px,0) rotateX(${mix(58, 0, turnIn)}deg) rotateZ(${mix(-26, 0, turnIn)}deg) scale(${size * mix(.72, 1, turnIn)})`, show ? 1 : 0);
    if (show) { bars.forEach((e, j) => put(e, `translate(${(j - 2) * 296 - 140}px,${mix(1500, -190, back((t - 11.5 - j * .09) / .8))}px)`)); tiles.forEach(d => { const q = back((t - d.at) / .5); put(d.e, `translate(${(d.col - 2) * 296 - 126}px,${mix(-900, -112 + d.row * 146, q)}px) rotate(${mix(14 - d.col * 7, 0, clamp(q))}deg)`, t > d.at ? 1 : 0); }); }
    stripes.forEach((e, j) => { const open = inOut((t - 14.4 - j * .07) / .75); put(e, `translate(${(W - view) / 2 + j * view / 5}px,${mix(900, 0, inOut((t - 13.7 - j * .05) / .6)) + 872 * open + 60 * inOut((t - 17 - j * .05) / .35)}px)`, t > 13.7 ? 1 : 0); });
    lines.forEach(l => rise(l.e, t, l.a, l.b));
    const starts = chapters.map(b => +b.dataset.at); chapters.forEach((b, i) => b.style.setProperty('--p', part(t, starts[i], starts[i + 1] || END).toFixed(3)));
  };

  /* It plays by itself whenever it is on screen. People who ask for less motion get a slow change of still scenes. */
  let clock = 0, last = 0, seen = true, still = 0; const STILLS = [1.75, 4.6, 7.1, 10.4, 13.6, 16];
  const frame = now => { const dt = Math.min(60, now - last) / 1000; last = now; if (seen && !document.hidden && !document.documentElement.classList.contains('intro-pending') && !calm.matches) { clock = (clock + dt) % END; seek(clock); } requestAnimationFrame(frame); };
  const showStill = i => { still = i; stage.animate([{ opacity: 0 }, { opacity: 1 }], 600); seek(STILLS[i]); };
  setInterval(() => { if (calm.matches && seen && !document.hidden && !document.documentElement.classList.contains('intro-pending')) showStill((still + 1) % STILLS.length); }, 3000);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }, { rootMargin: '-15% 0px' }).observe(box); new ResizeObserver(() => { fit(); seek(clock); }).observe(box);
  if (document.fonts) document.fonts.ready.then(() => { fit(); seek(clock); }); fit(); seek(calm.matches ? STILLS[0] : 0); requestAnimationFrame(frame);
  const jump = s => { clock = s; if (calm.matches) showStill(Math.max(0, STILLS.findIndex(x => x >= s))); else seek(s); };
  chapters.forEach(b => b.addEventListener('click', () => jump(+b.dataset.at)));
  document.querySelector('#watch')?.addEventListener('click', () => { document.querySelector('#how').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); jump(0); });
  box.film = { seek: s => { clock = s; seek(s); }, stop: () => { seen = false; } };
})();
