// A short celebration when a lead is saved as Won: the stamp from the front page and a few flying cells.
// It is only decoration. The saved message is still shown and read aloud as usual.
const COLOURS = ['#ffe14d', '#2b3fa8', '#86efb0', '#ffe14d', '#16603c'];

export function celebrate(name) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('.won-moment')) return;
  const box = document.createElement('div'), card = document.createElement('div'), title = document.createElement('strong'), stamp = document.createElement('em');
  box.className = 'won-moment'; box.setAttribute('aria-hidden', 'true'); card.className = 'won-card'; title.textContent = name || 'New customer'; stamp.textContent = 'Won';
  card.append(title, stamp); box.append(card); (document.querySelector('dialog[open]') || document.body).append(box);
  const middle = { x: innerWidth / 2, y: innerHeight * .4 };
  for (let i = 0; i < 70; i++) {
    const cell = document.createElement('i'), angle = Math.random() * 6.28, far = 140 + Math.random() * Math.min(420, innerWidth * .45), x = middle.x + Math.cos(angle) * far, y = middle.y + Math.sin(angle) * far * .7 - 120, turn = (Math.random() - .5) * 900;
    cell.style.cssText = `width:${14 + Math.random() * 24}px;height:${8 + Math.random() * 5}px;background:${COLOURS[i % COLOURS.length]}`; box.prepend(cell);
    cell.animate([{ transform: `translate(${middle.x}px,${middle.y}px) scale(.3)`, opacity: 0 }, { transform: `translate(${x}px,${y}px) rotate(${turn * .6}deg)`, opacity: 1, offset: .4, easing: 'ease-in' }, { transform: `translate(${x}px,${y + 520}px) rotate(${turn}deg)`, opacity: 0 }], { duration: 1700 + Math.random() * 700, delay: 260, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
  }
  setTimeout(() => box.remove(), 2700);
}
