(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.22,1,.36,1)';
  const ICON = { next: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>`, back: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg>` };

  /* Picture wall: a circle of pictures seen from inside. It turns slowly and can be dragged. */
  const PIC = {
    "monitor": '/home/wall-monitor.webp',
    "pair": '/home/wall-phones.webp',
    "c_board": '/home/wall-board.webp',
    "blue": '/home/wall-monitor-blue.webp',
    "phone": '/home/wall-phone.webp',
    "laptop": '/home/wall-laptop.webp',
    "c_home": '/home/wall-home.webp',
    "flat": '/home/wall-phone-flat.webp',
    "c_boardD": '/home/wall-board-dark.webp',
    "macro": '/home/wall-leads-close.webp',
    "c_paste": '/home/wall-paste.webp'
  }, ORDER = ["monitor", "pair", "c_board", "blue", "phone", "laptop", "c_home", "flat", "c_boardD", "macro", "c_paste", "monitor", "pair", "flat", "blue", "laptop"];
  const wall = $('#wall'), ring = $('#ring'), N = ORDER.length, STEP = 360 / N;
  const panels = ORDER.map(k => { const d = document.createElement('div'); d.style.backgroundImage = `url(${PIC[k]})`; ring.append(d); return d; });
  let R = 0, P = 0, turn = innerWidth < 640 ? -STEP + 2 : 0, speed = 0, open = calm.matches ? 1 : 0, seen = true, held = false, prev = 0, started = 0;
  const size = () => {
    const w = wall.clientWidth, h = wall.clientHeight, ph = Math.max(h * .72, w * .2), pw = ph * 4 / 3; R = pw / 2 / Math.tan(Math.PI / N) / .965; P = R * .68; wall.style.perspective = P + 'px';
    panels.forEach(d => { d.style.width = pw * 2 + 'px'; d.style.height = ph * 2 + 'px'; d.style.left = -pw + 'px'; d.style.top = -ph + 'px'; }); draw();
  };
  const draw = () => panels.forEach((d, i) => {
    let a = (((i * STEP + turn) % 360) + 540) % 360 - 180; a *= open; const far = Math.abs(a) > 66; d.style.visibility = far ? 'hidden' : ''; if (far) return;
    d.style.transform = `translateZ(${R}px) rotateY(${-a}deg) translateZ(${-R}px) scale(.5)`; d.style.zIndex = Math.round(100 - Math.abs(a));
  });
  const tick = t => {
    const dt = Math.min(50, t - prev) / 1000; prev = t;
    if (seen && !document.hidden && !document.documentElement.classList.contains('intro-pending')) {
      if (open < 1) { started = started || t; const k = Math.min(1, (t - started) / 1700); open = 1 - Math.pow(1 - k, 4); if (k === 1) open = 1; }
      if (!held) { speed += ((calm.matches ? 0 : -2.6) - speed) * Math.min(1, dt * 1.8); turn += speed * dt; }
      if (open < 1 || Math.abs(speed) > .01 || held) draw();
    }
    requestAnimationFrame(tick);
  };
  new ResizeObserver(size).observe(wall); size(); requestAnimationFrame(tick);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(wall);
  wall.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button')) return; if (e.pointerType === 'mouse') e.preventDefault(); held = true; wall.classList.add('held'); let x = e.clientX, t = e.timeStamp; speed = 0; const k = 57.3 / P * .8;
    const go = m => { const d = (m.clientX - x) * k, s = Math.max(1, m.timeStamp - t) / 1000; turn += d; speed = speed * .6 + Math.max(-160, Math.min(160, d / s)) * .4; x = m.clientX; t = m.timeStamp; };
    const end = m => { if (m.timeStamp - t > 90) speed = 0; held = false; wall.classList.remove('held'); removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
    addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });

  const bar = $('#top'), onScroll = () => bar.classList.toggle('on', scrollY > innerHeight * .7); addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* Paste rows */
  const box = $('#pasteBox'), sheet = $('#sheet'), rows = $('#rows'), pgo = $('#pasteGo'), pag = $('#pasteAgain'), note = $('#pasteNote'), ptl = $('#pasteTitle'), HINT = note.textContent, SAMPLE = 'Northstar Studio\tPriya N.\nHarbor & Co.\tTom H.\nMaple Lane Foods\tAnil K.\nHarbor & Co.\tTom H.\nKite Bakery\tLeena D.';
  let data = []; const words = n => n + (n === 1 ? ' lead' : ' leads');
  const tally = () => { const n = data.filter(d => d.keep).length; pgo.textContent = 'Add ' + words(n); pgo.disabled = !n; };
  const show = () => {
    let d = box.value.split(/\r?\n/).filter(l => l.trim()).map(l => (l.includes('\t') ? l.split('\t') : l.split(',')).map(c => c.trim())); if (d.length > 1 && /^(name|business|company|client|lead)( name)?$/i.test(d[0][0])) d = d.slice(1); d = d.filter(x => x[0]).slice(0, 60); if (!d.length) return;
    const had = new Set(); data = d.map(x => { const k = x.join('|').toLowerCase(), rep = had.has(k); had.add(k); return { name: x[0], who: x[1] || '', rep, keep: !rep }; }); rows.textContent = '';
    data.forEach((x, i) => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'), k = document.createElement('button'); b.textContent = x.name; s.className = 's'; s.textContent = x.rep ? 'Repeated' : x.who; k.type = 'button'; k.className = 'b2'; const paint = () => { k.textContent = x.keep ? 'Leave out' : 'Keep'; k.setAttribute('aria-label', (x.keep ? 'Leave out ' : 'Keep ') + x.name); li.classList.toggle('no', !x.keep); tally(); }; k.addEventListener('click', () => { x.keep = !x.keep; paint(); }); li.append(b, s, k); rows.append(li); paint(); if (!calm.matches && i < 8) li.animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: i * 55, easing: EASE, fill: 'backwards' }); });
    const r = data.filter(x => x.rep).length; ptl.textContent = 'Check your rows'; note.textContent = words(data.length - r) + ' ready' + (r ? ', ' + r + ' repeated and left out' : ''); sheet.hidden = true; rows.hidden = false; pag.hidden = false;
  };
  const again = () => { data = []; box.value = ''; ptl.textContent = 'Paste rows from Excel'; note.textContent = HINT; sheet.hidden = false; rows.hidden = true; pag.hidden = true; pgo.hidden = false; pgo.disabled = false; pgo.textContent = 'Use sample rows'; };
  let wait; box.addEventListener('input', e => { pgo.textContent = box.value.trim() ? 'Check rows' : 'Use sample rows'; clearTimeout(wait); if (e.inputType === 'insertFromPaste') wait = setTimeout(show, 120); });
  pgo.addEventListener('click', () => { if (!data.length) { if (!box.value.trim()) box.value = SAMPLE; return show(); } const n = data.filter(d => d.keep).length; ptl.textContent = words(n) + ' added'; note.textContent = 'In your project, your team could start on them now.'; $$('li', rows).forEach((l, i) => { if (!data[i].keep) return l.remove(); $('button', l).replaceWith(Object.assign(document.createElement('span'), { className: 'tag', textContent: 'New', style: '--bg:var(--s0);--fg:var(--t0)' })); }); pgo.hidden = true; pag.focus(); });
  pag.addEventListener('click', () => { again(); box.focus({ preventScroll: true }); });

  /* Roles and changes */
  const ROLE = { Viewer: 'can look at leads and tasks, and comment.', Member: 'can add and edit leads, and add tasks.', Admin: 'can also delete leads, change columns and manage people.' }, can = $('#can');
  $$('#team select').forEach((s, i) => { const say = () => { can.textContent = s.dataset.who + ' ' + ROLE[s.value]; }; s.addEventListener('change', say); s.addEventListener('focus', say); if (!i) say(); });
  $$('[data-undo]').forEach(b => b.addEventListener('click', () => { b.textContent = b.closest('li').classList.toggle('off') ? 'Undone' : 'Undo'; }));
  $$('[data-ok]').forEach(b => b.addEventListener('click', () => { const s = document.createElement('span'); s.className = 'st'; s.textContent = 'Approved'; s.tabIndex = -1; b.replaceWith(s); s.focus({ preventScroll: true }); }));


  /* Board */
  const STAGES = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won'], board = $('#board'), say = $('#boardSay'), undo = $('#boardUndo');
  const leads = [['Harbor & Co.', 'Call back after 3', 'Asha', 0], ['Tidewater Books', 'Find the right person', 'Meera', 0], ['Maple Lane Foods', 'Post the samples', 'Asha', 1], ['Brightwell Press', 'Book a visit', 'Ravi', 1], ['Northstar Studio', 'Send the proposal', 'Ravi', 2], ['Kite Bakery', 'Send photos of the shelves', 'Meera', 2], ['Oak & Iron', 'Check in about the quote', 'Ravi', 3], ['Fernhill School', 'Agree a start date', 'Meera', 4]].map((l, id) => ({ id, name: l[0], next: l[1], who: l[2], at: l[3] }));
  board.innerHTML = STAGES.map((s, i) => `<section class="col" data-col="${i}" aria-label="${s}"><header><span class="tag" style="--bg:var(--s${i});--fg:var(--t${i})">${s}</span><i></i></header><div class="list"></div></section>`).join('');
  const cols = $$('.col', board), esc = s => s.replace(/&/g, '&amp;'); let last = null;
  const cards = leads.map(l => { const c = document.createElement('div'); c.className = 'lead'; c.dataset.id = l.id; c.innerHTML = `<b>${esc(l.name)}</b><p></p><div class="foot"><span class="av ${l.who[0].toLowerCase()}" aria-hidden="true">${l.who[0]}</span><span>${l.who}</span><button type="button" class="go"></button></div>`; $('.go', c).addEventListener('click', () => move(l, l.at === 4 ? 0 : l.at + 1, true)); c.addEventListener('pointerdown', e => grab(e, l, c)); return c; });
  const paint = (l, fresh) => {
    const c = cards[l.id], g = $('.go', c), n = l.at === 4 ? 0 : l.at + 1; g.innerHTML = l.at === 4 ? ICON.back : ICON.next; g.setAttribute('aria-label', `Move ${l.name} to ${STAGES[n]}`); g.title = `Move to ${STAGES[n]}`; $('p', c).textContent = l.at === 4 ? 'Agree a start date' : l.next === 'Agree a start date' ? 'Check in about the quote' : l.next;
  };
  const count = () => cols.forEach((c, i) => { $('header i', c).textContent = leads.filter(l => l.at === i).length; });
  const move = (l, to, focus, before, from) => {
    const c = cards[l.id], a = from || c.getBoundingClientRect(), was = l.at, others = cards.filter(o => o !== c).map(o => [o, o.getBoundingClientRect()]), list = $('.list', cols[to]);
    if (before && before !== c) list.insertBefore(c, before); else if (before !== c) list.append(c);
    l.at = to; paint(l, was !== to); count(); if (focus) $('.go', c).focus({ preventScroll: true });
    if (innerWidth <= 1100 && focus) board.scrollTo({ left: cols[to].offsetLeft - board.offsetLeft - 20, behavior: calm.matches ? 'auto' : 'smooth' });
    if (!calm.matches) { const slide = (o, r, d) => { const n = o.getBoundingClientRect(), x = r.left - n.left, y = r.top - n.top; if (x || y) { o.style.zIndex = o === c ? 5 : ''; o.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: d, easing: EASE }).onfinish = () => { o.style.zIndex = ''; }; } }; slide(c, a, 420); others.forEach(([o, r]) => slide(o, r, 320)); }
    if (was !== to) { last = [l, was]; undo.hidden = false; say.textContent = `${l.name} moved to ${STAGES[to]}`; }
  };
  leads.forEach(l => { $('.list', cols[l.at]).append(cards[l.id]); paint(l); }); count();
  undo.addEventListener('click', () => { if (!last) return; const [l, was] = last; move(l, was, false); say.textContent = `${l.name} is back in ${STAGES[was]}`; last = null; undo.hidden = true; });
  function grab(e, l, c) {
    if (e.button || e.pointerType === 'touch' || e.target.closest('button')) return; e.preventDefault();
    const r = c.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; let g = null, over = null, lx = e.clientX, tilt = 0;
    const go = m => {
      if (!g) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5) return; g = c.cloneNode(true); g.className = 'lead ghost'; g.style.width = r.width + 'px'; document.body.append(g); c.classList.add('lift'); }
      tilt = tilt * .8 + Math.max(-6, Math.min(6, (m.clientX - lx) * .7)) * .2; lx = m.clientX; g.style.transform = `translate(${m.clientX - ox}px,${m.clientY - oy}px) rotate(${tilt}deg)`;
      const t = cols.find(k => { const b = k.getBoundingClientRect(); return m.clientX >= b.left - 6 && m.clientX < b.right + 6 && m.clientY > b.top - 40 && m.clientY < b.bottom + 40; }); if (t !== over) { over && over.classList.remove('over'); over = t; t && t.classList.add('over'); }
    };
    const end = m => {
      removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!g) return;
      const at = g.getBoundingClientRect(); g.remove(); c.classList.remove('lift'); over && over.classList.remove('over');
      if (over && m.type === 'pointerup') { const before = $$('.lead', over).filter(o => o !== c).find(o => { const b = o.getBoundingClientRect(); return m.clientY < b.top + b.height / 2; }); move(l, +over.dataset.col, false, before, at); } else move(l, l.at, false, c.nextElementSibling, at);
    };
    addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
})();
