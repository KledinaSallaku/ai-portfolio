/* The menu in the cube, as on the main portfolio's cover: Get in touch grows into a card in its own frame, and Copy
   puts the email address on the clipboard (or selects it, where the browser won't copy). */
(function () {
'use strict';
const btn = document.querySelector('.menu [aria-controls="contact"]'), card = document.getElementById('contact');
if (!btn || !card) return;
const cap = btn.closest('.cap'), inner = card.firstElementChild, room = btn.closest('.cube-slot') || document.body;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const toast = document.getElementById('toast');
let toastT = 0;
function say(msg) {
  if (!toast) return;
  toast.textContent = msg; toast.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 1700);
}
function open(on) {
  if (on) {                                           // the frame widens to its contents as it grows into a card
    inner.style.width = 'max-content'; inner.style.minWidth = '0';
    const w = inner.offsetWidth; inner.style.width = ''; inner.style.minWidth = '';
    cap.style.minWidth = Math.min(w + 3, room.clientWidth) + 'px';
  } else cap.style.minWidth = '';
  card.classList.toggle('open', on);
  btn.setAttribute('aria-expanded', on ? 'true' : 'false');
}
btn.addEventListener('click', () => setTimeout(() => open(!card.classList.contains('open')), reduced ? 0 : 160));   // after the push
const copy = document.getElementById('copyMail'), mail = document.getElementById('mail');
if (copy && mail) copy.addEventListener('click', () => {
  const select = () => {
    const r = document.createRange(); r.selectNodeContents(mail);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); say('Email selected');
  };
  try { navigator.clipboard.writeText(mail.textContent).then(() => say('Email copied'), select); } catch (e) { select(); }
});
})();
