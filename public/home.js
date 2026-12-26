(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.22,1,.36,1)';

  /* Header: a line appears once the page moves. On small screens the links open from a button. */
  const head = $('#top'), nav = $('#nav'), menu = $('#menu');
  const hero = $('.hero'); // Over the first section the header takes its colour.
  const onScroll = () => { head.classList.toggle('on', scrollY > 8); head.classList.toggle('over', Boolean(hero) && hero.getBoundingClientRect().bottom > 72); }; addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const showMenu = open => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); };
  menu.addEventListener('click', () => showMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) showMenu(false); });
  document.addEventListener('click', e => { if (!e.target.closest('#top')) showMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { showMenu(false); menu.focus(); } });

  if (!$('#board')) return; // Privacy, Terms and the 404 page only need the header.

  /* Board */
  const NEXT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  const STAGES = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won'], WON = 4, board = $('#board'), say = $('#boardSay'), undo = $('#boardUndo');
  const leads = [], cards = []; let last = null;
  board.innerHTML = STAGES.map((s, i) => `<section class="col" data-col="${i}" aria-label="${s}"><header><span class="tag s${i}">${s}</span><i></i></header><div class="list"></div></section>`).join('');
  const cols = $$('.col', board), count = () => cols.forEach((c, i) => { $('header i', c).textContent = leads.filter(l => l.at === i).length; });
  const paint = l => {
    const go = $('.go', cards[l.id]); go.hidden = l.at === WON; if (l.at === WON) return; // Won is the last step, so there is no arrow.
    go.setAttribute('aria-label', `Move ${l.name} to ${STAGES[l.at + 1]}`); go.title = `Move to ${STAGES[l.at + 1]}`;
  };
  const addLead = (name, next, who, at) => {
    const l = { id: leads.length, name, next, who, at }, c = document.createElement('div'); leads.push(l); cards.push(c); c.className = 'lead';
    c.innerHTML = `<b></b><p></p><div class="foot">${who ? `<span class="av" aria-hidden="true">${who[0]}</span>` : ''}<span></span><button type="button" class="go">${NEXT}</button></div>`;
    $('b', c).textContent = name; $('p', c).textContent = next || 'No next step yet'; $('.foot span:not(.av)', c).textContent = who || 'Nobody yet';
    $('.go', c).addEventListener('click', () => move(l, l.at + 1, true)); c.addEventListener('pointerdown', e => grab(e, l, c));
    $('.list', cols[at]).append(c); paint(l); return l;
  };
  const move = (l, to, focus, before, from) => {
    const c = cards[l.id], a = from || c.getBoundingClientRect(), was = l.at, others = cards.filter(o => o !== c).map(o => [o, o.getBoundingClientRect()]), list = $('.list', cols[to]);
    if (before && before !== c) list.insertBefore(c, before); else if (before !== c) list.append(c);
    l.at = to; paint(l); count();
    if (focus) { const go = $('.go', c); if (go.hidden) { c.tabIndex = -1; c.focus({ preventScroll: true }); } else go.focus({ preventScroll: true }); }
    if (board.scrollWidth > board.clientWidth && focus) board.scrollTo({ left: cols[to].offsetLeft - cols[0].offsetLeft, behavior: calm.matches ? 'auto' : 'smooth' });
    if (!calm.matches) { const slide = (o, r, d) => { const n = o.getBoundingClientRect(), x = r.left - n.left, y = r.top - n.top; if (x || y) { o.style.zIndex = o === c ? 5 : ''; o.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: d, easing: EASE }).onfinish = () => { o.style.zIndex = ''; }; } }; slide(c, a, 420); others.forEach(([o, r]) => slide(o, r, 320)); }
    if (was !== to) { last = [l, was]; undo.hidden = false; say.textContent = `${l.name} moved to ${STAGES[to]}.`; }
  };
  [['Harbor & Co.', 'Call back after 3', 'Asha', 0], ['Tidewater Books', 'Find the right person', 'Meera', 0], ['Maple Lane Foods', 'Post the samples', 'Asha', 1], ['Brightwell Press', 'Book a visit', 'Ravi', 1], ['Northstar Studio', 'Send the proposal', 'Ravi', 2], ['Kite Bakery', 'Send photos of the shelves', 'Meera', 2], ['Oak & Iron', 'Check in about the quote', 'Ravi', 3], ['Fernhill School', 'Agree a start date', 'Meera', 4]].forEach(l => addLead(...l)); count();
  // The visitor's own customer is on this board too.
  const own = leads.find(l => l.name === 'Northstar Studio'); document.addEventListener('leadname', e => { own.name = e.detail; $('b', cards[own.id]).textContent = own.name; paint(own); }); cards[own.id].classList.add('own');
  undo.addEventListener('click', () => { if (!last) return; const [l, was] = last; move(l, was, false); say.textContent = `${l.name} is back in ${STAGES[was]}.`; last = null; undo.hidden = true; });
  function grab(e, l, c) {
    if (e.button || e.pointerType === 'touch' || e.target.closest('button')) return; e.preventDefault();
    const r = c.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; let g = null, over = null;
    const go = m => {
      if (!g) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5) return; g = c.cloneNode(true); g.className = 'lead ghost'; g.style.width = r.width + 'px'; document.body.append(g); c.classList.add('lift'); }
      g.style.transform = `translate(${m.clientX - ox}px,${m.clientY - oy}px)`;
      const t = cols.find(k => { const b = k.getBoundingClientRect(); return m.clientX >= b.left - 6 && m.clientX < b.right + 6 && m.clientY > b.top - 40 && m.clientY < b.bottom + 40; }); if (t !== over) { over && over.classList.remove('over'); over = t; t && t.classList.add('over'); }
    };
    const end = m => {
      removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!g) return;
      const at = g.getBoundingClientRect(); g.remove(); c.classList.remove('lift'); over && over.classList.remove('over');
      if (over && m.type === 'pointerup') { const before = $$('.lead', over).filter(o => o !== c).find(o => { const b = o.getBoundingClientRect(); return m.clientY < b.top + b.height / 2; }); move(l, +over.dataset.col, false, before, at); } else move(l, l.at, false, c.nextElementSibling, at);
    };
    addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  /* Paste rows. The rows you keep go onto the board. */
  const box = $('#pasteBox'), cells = $('#cells'), rows = $('#rows'), pgo = $('#pasteGo'), pag = $('#pasteAgain'), note = $('#pasteNote'), title = $('#pasteTitle');
  const SAMPLE = 'Alder Outdoor\tKim L.\tAsk what they need\nJuniper Yoga\tDev S.\tSend the welcome pack\nHarbor & Co.\tTom H.\tCall back after 3\nCopperline Cafe\tFarah Q.\tAnswer their questions\nJuniper Yoga\tDev S.\tSend the welcome pack';
  let data = []; const words = n => n + (n === 1 ? ' lead' : ' leads');
  const tally = () => { const n = data.filter(d => d.keep).length, out = data.length - n; note.textContent = out ? `${words(out)} left out.` : ''; pgo.textContent = 'Add ' + words(n); pgo.disabled = !n; };
  const show = () => {
    let d = box.value.split(/\r?\n/).filter(l => l.trim()).map(l => (l.includes('\t') ? l.split('\t') : l.split(',')).map(c => c.trim()));
    if (d.length > 1 && /^(name|business|company|client|lead)( name)?$/i.test(d[0][0])) d = d.slice(1); d = d.filter(x => x[0]).slice(0, 60); if (!d.length) return;
    const here = new Set(leads.map(l => l.name.toLowerCase())), had = new Set(); rows.textContent = '';
    data = d.map(x => { const k = x[0].toLowerCase(), why = here.has(k) ? 'Already on the board' : had.has(k) ? 'Repeated' : ''; had.add(k); return { name: x[0], who: x[1] || '', next: x[2] || '', why, keep: !why }; });
    data.forEach((x, i) => {
      const li = document.createElement('li'), b = document.createElement('b'), who = document.createElement('span'), end = document.createElement('span'), next = document.createElement('span'), k = document.createElement('button');
      b.textContent = x.name; who.className = 's'; who.textContent = x.who; end.className = 'last'; next.className = x.why ? 's why' : 's'; next.textContent = x.why || x.next; k.type = 'button'; k.className = 'btn';
      const mark = () => { k.textContent = x.keep ? 'Leave out' : 'Keep'; k.setAttribute('aria-label', (x.keep ? 'Leave out ' : 'Keep ') + x.name); li.classList.toggle('no', !x.keep); tally(); };
      k.addEventListener('click', () => { x.keep = !x.keep; mark(); }); end.append(next, k); li.append(b, who, end); rows.append(li); mark();
    });
    title.textContent = 'Check your rows'; cells.hidden = true; rows.hidden = false; pag.hidden = false;
  };
  const again = text => { data = []; box.value = ''; title.textContent = 'Paste rows from Excel'; note.textContent = text || ''; cells.hidden = false; rows.hidden = true; pag.hidden = true; pgo.disabled = false; pgo.textContent = 'Use sample rows'; };
  let wait; box.addEventListener('input', e => { pgo.textContent = box.value.trim() ? 'Check rows' : 'Use sample rows'; clearTimeout(wait); if (e.inputType === 'insertFromPaste') wait = setTimeout(show, 120); });
  pgo.addEventListener('click', () => {
    if (!data.length) { if (!box.value.trim()) box.value = SAMPLE; return show(); }
    const kept = data.filter(d => d.keep), added = kept.map(d => cards[addLead(d.name, d.next, '', 0).id]); count(); again(`${words(kept.length)} added to New.`);
    say.textContent = `${words(kept.length)} added to New.`; last = null; undo.hidden = true;
    if (!calm.matches) added.forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(-40px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 70, easing: EASE, fill: 'backwards' }));
    board.scrollTo({ left: 0 }); cols[0].scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  });
  pag.addEventListener('click', () => { again(); box.focus({ preventScroll: true }); });

  /* Roles, and changes that act on the board above */
  const ROLE = { Viewer: 'can look at leads and tasks, and comment.', Member: 'can add and edit leads, and add tasks.', Admin: 'can also delete leads, change columns and manage people.' }, can = $('#can'), told = $('#logSay');
  $$('#team select').forEach((s, i) => { const tell = () => { can.textContent = s.dataset.who + ' ' + ROLE[s.value]; }; s.addEventListener('change', tell); s.addEventListener('focus', tell); if (!i) tell(); });
  const put = (name, to) => { const l = leads.find(x => x.name === name); move(l, to, false); told.textContent = `${name} is now in ${STAGES[to]} on the board.`; };
  $$('[data-undo]').forEach(b => b.addEventListener('click', () => { const off = b.closest('li').classList.toggle('off'); b.textContent = off ? 'Redo' : 'Undo'; put(b.dataset.undo, +(off ? b.dataset.from : b.dataset.to)); }));
  $$('[data-ok]').forEach(b => b.addEventListener('click', () => { const s = document.createElement('span'); s.className = 'done'; s.textContent = 'Approved'; s.tabIndex = -1; put(b.dataset.ok, +b.dataset.to); b.replaceWith(s); s.focus({ preventScroll: true }); }));
})();
