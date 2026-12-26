/* The moving background. Lines start as the rows of a sheet on the left, cross over each other,
   and sort themselves into the marks on the right. Short strokes travel along them.
   It is drawn on a canvas behind the text, only while it is on screen. */
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), button = document.querySelector('#flow-play');
  const clamp = x => Math.min(1, Math.max(0, x)), mix = (a, b, k) => a + (b - a) * k, ease = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
  const random = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const flows = []; let paused = calm.matches, clock = 0, prev = 0, running = false;

  function flow(section, marks, options) {
    const canvas = document.createElement('canvas'); canvas.className = 'flow'; canvas.setAttribute('aria-hidden', 'true'); section.prepend(canvas);
    const c = canvas.getContext('2d'), next = random(options.seed), f = { section, seen: false, draw, move, size };
    const veil = document.createElement('canvas'), cover = document.createElement('canvas'); let W = 0, H = 0, look = options.look(), lines = [], strokes = [], ends = [], left = 0, tint = {}, pointer = null;
    // Every line belongs to one mark, in a mixed order, so that they cross on the way.
    const owner = Array.from({ length: options.lines }, (_, i) => i % marks.length); for (let i = owner.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [owner[i], owner[j]] = [owner[j], owner[i]]; }

    function size() {
      const box = section.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), css = getComputedStyle(section);
      look = options.look(); W = box.width; // Only as tall as the drawing needs, which keeps it quick.
      H = box.width && Math.min(box.height, look.area.getBoundingClientRect().bottom - box.top + look.bottom + 70); canvas.style.height = H + 'px'; canvas.width = W * dpr; canvas.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
      tint = { line: css.getPropertyValue('--flow').trim(), marks: marks.map((_, i) => css.getPropertyValue('--flow-' + (options.tints ? options.tints[i] : i)).trim()) };
      ends = marks.map(m => { const r = m.getBoundingClientRect(); return { x: r.left - box.left - 6, y: r.top - box.top + r.height / 2, h: r.height }; });
      const area = look.area.getBoundingClientRect(), top = area.top - box.top + look.top, bottom = area.bottom - box.top + look.bottom; left = -20;
      if (look.flip) { left = W + 20; ends = marks.map((m, i) => ({ ...ends[i], x: m.getBoundingClientRect().right - box.left + 6 })); }
      const seen = marks.map(() => 0), total = marks.map((_, m) => owner.filter(o => o === m).length);
      lines = owner.map((m, i) => { const n = seen[m]++, spread = options.gather ? options.gather / total[m] : Math.min(4.2, (ends[m].h - 4) / total[m]); return { m, from: mix(top, bottom, (i + .5) / owner.length), to: ends[m].y + (n - (total[m] - 1) / 2) * spread, x: ends[m].x, a: 1 + next() * .8, b: next() * 6.28, w: .22 + next() * .3, swing: (bottom - top) * (.05 + next() * .09) }; });
      // Small text needs a calm place behind it, so the drawing is softened there.
      // Behind the heading the thin lines stay, but the bright strokes do not cross it.
      [[veil, options.calm], [cover, [options.heading]]].forEach(([mask, parts]) => { mask.width = Math.max(1, Math.round(W / 4)); mask.height = Math.max(1, Math.round(H / 4)); const v = mask.getContext('2d'); v.filter = 'blur(3px)'; v.fillStyle = '#000';
      parts.forEach(q => section.querySelectorAll(q).forEach(e => { const range = document.createRange(); range.selectNodeContents(e); for (const r of range.getClientRects()) v.fillRect((r.left - box.left - 12) / 4, (r.top - box.top - 4) / 4, (r.width + 24) / 4, (r.height + 8) / 4); })); });
      if (!strokes.length) strokes = Array.from({ length: options.strokes }, () => fresh(next()));
      draw();
    }
    const fresh = u => ({ line: Math.floor(next() * options.lines), u: u ?? -.06 - next() * .1, v: .05 + next() * .05, len: .022 + next() * .03 });
    // Height of a line at u, where u runs from 0 at the left edge to 1 at the mark.
    function y(l, u) {
      const sort = ease((u - look.from) / (look.to - look.from)), bell = Math.sin(Math.PI * clamp((u - .04) / .92)) ** 1.6;
      let v = mix(l.from, l.to, sort) + bell * l.swing * Math.sin(u * 5.2 * l.a + l.b + clock * l.w);
      if (pointer) { const dx = mix(left, l.x, u) - pointer.x, dy = v - pointer.y, d = dx * dx / 26000 + dy * dy / 9000; if (d < 6) v += Math.sign(dy || 1) * 26 * Math.exp(-d) * pointer.k * bell; }
      return v;
    }
    function trace(l, a, b, n) { c.beginPath(); for (let i = 0; i <= n; i++) { const u = mix(a, b, i / n), x = mix(left, l.x, u); i ? c.lineTo(x, y(l, u)) : c.moveTo(x, y(l, u)); } }
    function draw() {
      if (!W || !H) return; c.clearRect(0, 0, W, H); c.lineCap = c.lineJoin = 'round';
      const points = Math.round(clamp(W / 1400) * 50 + 34), shade = marks.map((_, m) => { const g = c.createLinearGradient(left, 0, ends[m].x, 0); look.fade.forEach(([at, alpha]) => g.addColorStop(at, `rgb(${tint.line} / ${alpha})`)); return g; });
      c.lineWidth = look.weight; for (const s of strokes) { const l = lines[s.line], a = Math.max(0, s.u), b = Math.min(1, s.u + s.len); if (b <= a) continue; const u = (a + b) / 2, quiet = look.quiet; c.globalAlpha = mix(quiet, 1, ease((u - look.from * .7) / .34)) * clamp((1.02 - u) * 18); trace(l, a, b, 7); c.strokeStyle = tint.marks[l.m]; c.stroke(); }
      c.globalAlpha = .9; c.globalCompositeOperation = 'destination-out'; c.drawImage(cover, 0, 0, W, H); c.globalAlpha = 1; c.globalCompositeOperation = 'destination-over';
      c.lineWidth = 1.1; for (const l of lines) { trace(l, 0, 1, points); c.strokeStyle = shade[l.m]; c.stroke(); }
      c.globalAlpha = .96; c.globalCompositeOperation = 'destination-out'; c.drawImage(veil, 0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    function move(dt) {
      if (pointer) { pointer.k += ((pointer.on ? 1 : 0) - pointer.k) * Math.min(1, dt * 5); if (!pointer.on && pointer.k < .01) pointer = null; }
      strokes.forEach((s, i) => { s.u += s.v * dt; if (s.u < 1) return; const mark = marks[lines[s.line].m]; if (options.greet) mark.animate([{ transform: 'none' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); strokes[i] = fresh(); });
    }
    section.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = section.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top, on: true, k: pointer?.k || 0 }; });
    section.addEventListener('pointerleave', () => { if (pointer) pointer.on = false; });
    new ResizeObserver(size).observe(section); marks.forEach(m => new ResizeObserver(size).observe(m));
    new IntersectionObserver(e => { f.seen = e[0].isIntersecting; wake(); }).observe(section);
    flows.push(f);
  }

  function frame(t) {
    const busy = flows.filter(f => f.seen); if (paused || document.hidden || document.documentElement.classList.contains('intro-pending') || !busy.length) { running = false; return; }
    const dt = Math.min(50, t - prev) / 1000; prev = t; clock += dt; busy.forEach(f => { f.move(dt); f.draw(); }); requestAnimationFrame(frame);
  }
  function wake() { if (running || paused || document.hidden || document.documentElement.classList.contains('intro-pending') || !flows.some(f => f.seen)) return; running = true; prev = performance.now(); requestAnimationFrame(frame); }

  document.addEventListener('workmanagvi:home-ready', wake);
  const marks = [...document.querySelectorAll('#flow-marks span')], hero = document.querySelector('.hero'), start = document.querySelector('.start'), phone = document.querySelector('.phone');
  const wide = matchMedia('(min-width: 1001px)');
  // The lines run behind the headline and end under the sheet. Small screens only have the sheet.
  if (marks.length && wide.matches) flow(hero, marks, { seed: 41, lines: 45, strokes: 46, greet: false, heading: 'h1', calm: ['.words .sub', '.acts span'], look: () => ({ area: hero.querySelector('.words'), top: -40, bottom: 40, from: .42, to: .94, quiet: .34, weight: 3.4, fade: [[0, .1], [.45, .17], [.72, .34], [1, .7]] }) });
  // From the right edge, past the words, into the two phones.
  if (phone && wide.matches) flow(phone, [...phone.querySelectorAll('.phones div')].slice(1), { seed: 23, lines: 30, strokes: 24, tints: [2], heading: 'h2', calm: ['.sub'], gather: 300, look: () => ({ area: phone, flip: true, top: 10, bottom: -10, from: .3, to: .97, quiet: .5, weight: 3.2, fade: [[0, .16], [.5, .26], [1, .6]] }) });
  if (start) flow(start, [start.querySelector('.btn')], { seed: 7, lines: 22, strokes: 16, tints: [3], heading: 'h2', calm: ['.sub'], look: () => {
    const go = start.querySelector('.btn'); // On a phone the button is on the left, so the lines come in from the right.
    return go.getBoundingClientRect().left < innerWidth * .4 ? { area: go, flip: true, top: -26, bottom: 44, from: .1, to: .95, quiet: .7, weight: 3, fade: [[0, .14], [1, .55]] }
      : { area: start, top: 8, bottom: -8, from: .3, to: .97, quiet: .3, weight: 3.2, fade: [[0, .06], [.5, .14], [1, .5]] };
  } });

  const label = () => { button.setAttribute('aria-label', paused ? 'Play the moving parts' : 'Pause the moving parts'); button.dataset.paused = paused; document.documentElement.dataset.still = paused ? 'on' : 'off'; }; // The strip of words follows the same button.
  button?.addEventListener('click', () => { paused = !paused; label(); wake(); }); if (button) label();
  document.addEventListener('visibilitychange', wake);
  new MutationObserver(() => flows.forEach(f => f.size())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.fonts?.ready.then(() => flows.forEach(f => f.size()));
})();
