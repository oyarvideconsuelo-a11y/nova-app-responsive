/* Nova — movimiento
   Entradas escalonadas, mensajes nuevos, cuenta de porcentajes y un estallido de formas en los logros.
   Todo se apaga con prefers-reduced-motion. Solo anima transform y opacity. */
(() => {
'use strict';
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const view = document.getElementById('view');
if (!view || !view.animate) return;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const ITEMS = '.menu-list li, .greet, .greet__sub, .logo--s, .card, .feature, .kicker, .prior, .chip, .group, .q, .note, .sec-title, .empty, .intro__title, .intro__sub, .actions-bar, .stack > .btn, .field, .switch-row, .line-row, .agenda li, .hour';

function rise(els, o = {}) {
  const step = o.step ?? 45, max = o.max ?? 10;
  els.slice(0, 24).forEach((el, i) => {
    el.animate([{opacity: 0, transform: `translateY(${o.dy ?? 14}px)`}, {opacity: 1, transform: 'none'}],
      {duration: 380, delay: 120 + Math.min(i, max) * step, easing: EASE, fill: 'backwards'});
  });
}
function countUp(el) {
  const txt = el.firstChild; if (!txt || txt.nodeType !== 3) return;
  const end = parseInt(txt.textContent, 10); if (isNaN(end) || end === 0) return;
  const t0 = performance.now(), d = 700;
  (function tick(t) {
    const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3);
    txt.textContent = Math.round(end * e) + '%';
    if (p < 1) requestAnimationFrame(tick); else txt.textContent = end + '%';
  })(t0);
}
function burst(host) {
  const colors = ['#FF9100', '#8B1E2D', '#F1EEE6', '#E96500'], n = 16;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('span'); c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
    c.style.background = colors[i % colors.length];
    const a = (Math.PI * 2 * i) / n + Math.random() * .4, r = 120 + Math.random() * 90, s = .5 + Math.random() * .9;
    host.appendChild(c);
    c.animate([{transform: 'translate(-50%,-50%) scale(0)', opacity: 1},
      {transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(${s})`, opacity: 1, offset: .65},
      {transform: `translate(calc(-50% + ${Math.cos(a) * r * 1.15}px), calc(-50% + ${Math.sin(a) * r * 1.15 + 24}px)) scale(0)`, opacity: 0}],
      {duration: 1100, easing: 'cubic-bezier(.2,.7,.3,1)', delay: 150}).onfinish = () => c.remove();
  }
}
function enterScreen(main) {
  rise([...main.querySelectorAll(ITEMS)]);
  main.querySelectorAll('.progress__label').forEach(countUp);
  if (/felicitaciones/.test(location.hash)) { const card = main.querySelector('.card--modal'); if (card) { card.style.position = 'relative'; burst(card); } }
}
{ const first = document.getElementById('contenido'); if (first && !mq.matches) enterScreen(first); }
new MutationObserver(list => {
  if (mq.matches) return;
  for (const m of list) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    if (n.id === 'contenido') { enterScreen(n); continue; }
    if (n.matches('.bubble') && n === n.parentElement.lastElementChild) {
      n.animate([{opacity: 0, transform: n.classList.contains('bubble--out') ? 'translate(12px,8px) scale(.96)' : 'translateY(10px) scale(.97)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: EASE});
    }
  }
}).observe(view, {childList: true, subtree: true});
})();
