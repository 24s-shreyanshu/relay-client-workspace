/* A short drawing of how a list becomes a board. It is made of page elements and runs from one clock.
   It plays again and again while it is on screen, rests on the finished board each time, and has a button to pause it. */
(() => {
  'use strict';
  const box = document.querySelector('#film'), button = document.querySelector('#film-play'), steps = [...document.querySelectorAll('#steps button')]; if (!box) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const START = [0, 3.1, 4.3, 6.5], END = 8, REST = 2.6, STAGES = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won'];
  // The same leads as on the board under this. mid is where a lead goes first, end is where it stops.
  const LEADS = [['Harbor & Co.', 'Tom H.', 'Call back after 3', 'Asha', 0, 0], ['Tidewater Books', 'Nora P.', 'Find the right person', 'Meera', 0, 0], ['Maple Lane Foods', 'Anil K.', 'Post the samples', 'Asha', 1, 1], ['Brightwell Press', 'Sara B.', 'Book a visit', 'Ravi', 1, 1], ['Kite Bakery', 'Leena D.', 'Send photos of the shelves', 'Meera', 2, 2], ['Oak & Iron', 'Joel M.', 'Check in about the quote', 'Ravi', 3, 3], ['Fernhill School', 'Mrs. Dutta', 'Agree a start date', 'Meera', 4, 4], ['Northstar Studio', 'Priya N.', 'Send the proposal', 'Ravi', 3, 4]]
    .map(l => ({ name: l[0], contact: l[1], next: l[2], who: l[3], mid: l[4], end: l[5] }));
  const REPEAT = { name: 'Harbor & Co.', contact: 'Tom H.', next: 'Call back after 3', repeat: true }, ROWS = [...LEADS.slice(0, 5), REPEAT, ...LEADS.slice(5)];
  const clamp = x => Math.min(1, Math.max(0, x)), mix = (a, b, k) => a + (b - a) * k, ease = x => { x = clamp(x); return x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; }, part = (t, a, d) => ease((t - a) / d);

  let stage, columns, rows, sheetHead, size, narrow, now = 0, playing = false, prev = 0, held = calm.matches; // held: the visitor paused it
  const add = (name, html = '') => { const e = document.createElement('div'); e.className = name; e.innerHTML = html; stage.append(e); return e; };
  const at = (e, x, y, w, h) => { e.style.transform = `translate(${x}px,${y}px)`; e.style.width = w + 'px'; e.style.height = h + 'px'; };

  // Where everything sits: rows of a sheet, then cards. Wide screens get five columns, phones get five groups in one list.
  function place(where) {
    const out = { heads: [], cards: new Map() };
    if (narrow) { let y = 8; STAGES.forEach((_, s) => { out.heads.push([8, y, size.w - 16, 30]); y += 32; LEADS.filter(l => l[where] === s).forEach(l => { out.cards.set(l, [8, y, size.w - 16, 40]); y += 43; }); y += 2; }); }
    else { const gap = 8, w = (size.w - 24 - gap * 4) / 5; STAGES.forEach((_, s) => { const x = 12 + s * (w + gap); out.heads.push([x, 12, w, size.h - 24]); const tall = where === 'start' ? 38 : 108, step = where === 'start' ? 42 : 114; LEADS.filter(l => l[where] === s).forEach((l, i) => out.cards.set(l, [x + 6, 46 + i * step, w - 12, tall])); }); }
    return out;
  }
  let first, second, third;
  function build() {
    narrow = box.clientWidth < 620; size = narrow ? { w: 350, h: 524 } : { w: 860, h: 400 };
    box.textContent = ''; stage = document.createElement('div'); stage.className = 'fx'; stage.style.width = size.w + 'px'; stage.style.height = size.h + 'px'; box.append(stage);
    LEADS.forEach(l => { l.start = 0; }); first = place('start'); second = place('mid'); third = place('end');
    columns = STAGES.map((s, i) => add('fx-col', `<header><span class="tag s${i}">${s}</span><span></span></header>`)); if (narrow) columns.forEach(c => { c.style.background = 'none'; });
    const c = narrow ? [32, 180, 138] : [44, 250, 180, 386], names = ['', 'Business', 'Contact', 'Next step'];
    sheetHead = add('fx-head', c.map((w, i) => `<${i ? 'span' : 'b'} style="width:${w}px;line-height:35px">${names[i]}</${i ? 'span' : 'b'}>`).join('')); at(sheetHead, 0, 0, size.w, 36);
    rows = ROWS.map((l, i) => { const e = add('fx-lead' + (l === LEADS[LEADS.length - 1] ? ' own' : ''), `<i></i><span class="n" style="width:${c[0]}px">${i + 1}</span><span class="nm"></span><span class="ct" style="left:${c[0] + c[1] + 12}px;width:${c[2] - 20}px"></span>${narrow ? '' : `<span class="nx" style="left:${c[0] + c[1] + c[2] + 12}px;width:${c[3] - 24}px"></span>`}${l.repeat ? '<span class="rp">Repeated, left out</span>' : `${narrow ? '' : '<span class="nc"></span>'}<span class="wh"><span class="av">${l.who[0]}</span><span>${l.who}</span></span>`}`);
      e.querySelector('.nm').textContent = l.name; e.querySelector('.ct').textContent = l.contact; if (!narrow) { e.querySelector('.nx').textContent = l.next; if (!l.repeat) e.querySelector('.nc').textContent = l.next; } return { e, l, i, q: s => e.querySelector(s) }; });
    fit(); draw(now);
  }
  function fit() { const k = box.clientWidth / size.w; box.style.height = size.h * k + 'px'; stage.style.transform = `scale(${k})`; }

  function draw(t) {
    const H = narrow ? 46 : 40, asCards = part(t, 1.7, .9), gather = narrow ? part(t, 4.3, 1.6) : 0, finish = part(t, 6.5, .8), c0 = narrow ? 32 : 44, counts = [0, 0, 0, 0, 0];
    sheetHead.style.opacity = 1 - part(t, 1.6, .4);
    const gone = part(t, 1.5, .35); // the repeated row closes up
    rows.forEach(({ e, l, i, q }) => {
      const after = i > 5 ? 1 : 0, sheet = [0, 36 + i * H - after * gone * H, size.w, H], picked = clamp((t - .35 - i * .06) / .12);
      q('i').style.opacity = picked * (1 - asCards);
      if (l.repeat) { at(e, sheet[0], sheet[1], sheet[2], H * (1 - gone)); e.style.opacity = 1 - gone; const cut = t > 1.05; for (const s of ['.nm', '.ct', '.nx']) { const x = q(s); if (x) { x.style.textDecoration = cut ? 'line-through' : ''; if (s !== '.nm') x.style.opacity = cut ? 0 : 1; } } q('.nm').style.cssText += `;left:${c0 + 12}px;line-height:${H}px`; q('.ct').style.lineHeight = q('.n').style.lineHeight = H + 'px'; if (q('.nx')) q('.nx').style.lineHeight = H + 'px'; q('.rp').style.cssText = `left:${narrow ? 212 : 306}px;line-height:${H}px;opacity:${cut ? 1 : 0}`; e.style.borderBottom = '1px solid var(--line)'; return; }
      const n = LEADS.indexOf(l), k = part(t, 1.75 + n * .06, .8), a = first.cards.get(l), b = second.cards.get(l), c = third.cards.get(l);
      const go = narrow ? gather : n < 2 ? part(t, 5.3, .7) : part(t, 4.3 + (n - 2) * .24, .7), fin = finish;
      let r = sheet.map((v, x) => mix(v, a[x], k)); r = r.map((v, x) => mix(v, b[x], go)); r = r.map((v, x) => mix(v, c[x], fin));
      at(e, ...r); e.style.zIndex = (go > 0 && go < 1) || (l.mid !== l.end && fin > 0 && fin < 1) ? 3 : 1; e.style.borderRadius = 6 * k + 'px'; e.style.borderBottom = `1px solid ${k > .02 ? 'transparent' : 'var(--line)'}`;
      const face = part(t, 3.1 + n * .1, .35), fade = 1 - clamp(k * 3), lh = narrow ? mix(H, 40, k) : mix(mix(H, 38, k), 24, go);
      q('.nm').style.cssText = `left:${mix(c0 + 12, 10, k)}px;top:${narrow ? 0 : 6 * go}px;line-height:${lh}px;font-size:${mix(15, narrow ? 15 : 13, k)}px;max-width:${narrow ? 200 : mix(230, r[2] - 18, k)}px`;
      for (const s of ['.n', '.ct', '.nx']) { const x = q(s); if (x) { x.style.opacity = fade; x.style.lineHeight = H + 'px'; } }
      q('.wh').style.cssText = narrow ? `right:10px;top:9px;opacity:${face};transform:translateX(${(1 - face) * 10}px)` : `left:${mix(r[2] - 28, 10, clamp(go * 2 - 1))}px;top:${mix(8, 78, clamp(go * 2))}px;height:22px;width:100px;opacity:${face}`;
      if (!narrow) { q('.wh').lastElementChild.style.opacity = clamp(go * 3 - 2); q('.nc').style.cssText = `left:10px;top:31px;width:${r[2] - 18}px;opacity:${clamp(go * 3 - 2)}`; }
      if (k > .5) counts[fin > .5 ? l.end : go > .5 ? l.mid : 0]++;
    });
    columns.forEach((e, i) => { const a = first.heads[i], b = second.heads[i], c = third.heads[i]; at(e, ...a.map((v, x) => mix(mix(v, b[x], gather), c[x], finish))); e.style.opacity = asCards; e.querySelector('header').lastElementChild.textContent = counts[i]; });
    steps.forEach((b, i) => b.style.setProperty('--p', clamp((t - START[i]) / ((START[i + 1] ?? END) - START[i]))));
  }

  const label = () => { button.textContent = playing ? 'Pause' : 'Play'; };
  function tick(t) { if (document.documentElement.classList.contains('intro-pending')) { playing = false; label(); return; } if (!playing) return; now += Math.min(50, t - prev) / 1000; prev = t; if (now >= END + REST) now = 0; draw(Math.min(END, now)); requestAnimationFrame(tick); }
  const play = () => { if (playing) return; if (now >= END) now = 0; playing = true; prev = performance.now(); label(); requestAnimationFrame(tick); };
  button.addEventListener('click', () => { held = playing; if (playing) { playing = false; label(); } else play(); });
  steps.forEach((b, i) => b.addEventListener('click', () => { if (calm.matches) { playing = false; now = START[i + 1] ?? END; draw(now); label(); return; } now = START[i]; draw(now); held = false; play(); }));

  // The last lead takes the name that the visitor typed on the first screen.
  const own = LEADS[LEADS.length - 1]; document.addEventListener('leadname', e => { own.name = e.detail; rows.find(r => r.l === own).q('.nm').textContent = own.name; });
  if (calm.matches) now = END; // People who ask for less motion see the finished board and can step through it.
  build(); label();
  let width = box.clientWidth;
  new ResizeObserver(() => { if (box.clientWidth === width) return; width = box.clientWidth; if ((width < 620) !== narrow) build(); else fit(); }).observe(box);
  let seen = false; const follow = () => { if (seen && !document.hidden && !document.documentElement.classList.contains('intro-pending')) { if (!held) play(); } else if (playing) { playing = false; label(); } };
  new IntersectionObserver(e => { seen = e[0].isIntersecting; follow(); }, { threshold: .35 }).observe(box);
  document.addEventListener('workmanagvi:home-ready', follow);
  document.addEventListener('visibilitychange', follow);
})();
