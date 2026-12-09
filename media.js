/* The project videos and pictures.
   Videos: each plays silently and on a loop while it is on screen, and stops when scrolled away or while the book is
   open. Buttons on the video: pause/play, sound on/off (only one video has sound at a time) and full screen. People
   who ask for reduced motion get no autoplay: the video waits for Play. Without this script the browser's own
   controls are shown instead. Silent loops (a .vid with data-silent) get no sound button.
   Pictures: clicking a project picture shows it larger, with its caption.
   Side columns: a column taller than the window sticks by its bottom edge instead of its top, so none of it is hidden. */
(function () {
'use strict';
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON = {
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3h2.2v10H4.5zM9.3 3h2.2v10H9.3z"/></svg>',
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2.8v10.4L13.2 8z"/></svg>',
  mute: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h2.6L8 3v10L4.6 10H2z"/><path class="ln" d="M10.6 6.1l3.6 3.8M14.2 6.1l-3.6 3.8"/></svg>',
  sound: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h2.6L8 3v10L4.6 10H2z"/><path class="ln" d="M10.4 5.6a3.4 3.4 0 0 1 0 4.8M12.2 3.9a5.8 5.8 0 0 1 0 8.2"/></svg>',
  full: '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="ln" d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>'
};
const players = [];

function button(cls, html, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'vid-btn ' + cls;
  b.innerHTML = html;
  b.setAttribute('aria-label', label);
  return b;
}

function setup(box) {
  const v = box.querySelector('video');
  if (!v) return;
  v.controls = false;
  v.removeAttribute('controls');
  v.muted = true;
  const p = { box, v, ratio: 0, userPaused: false };
  const ui = document.createElement('div');
  ui.className = 'vid-ui';
  const playBtn = button('vid-play', ICON.play, 'Play');
  const soundBtn = box.hasAttribute('data-silent') ? null : button('vid-sound', ICON.mute + '<span>Sound on</span>', 'Sound on');
  const fullBtn = button('vid-full', ICON.full, 'Full screen');
  const bar = document.createElement('div');
  bar.className = 'vid-bar';
  bar.innerHTML = '<i></i>';
  ui.append(...[playBtn, soundBtn, fullBtn].filter(Boolean));
  box.append(ui, bar);
  p.playBtn = playBtn; p.soundBtn = soundBtn; p.bar = bar.firstChild;

  const paint = () => {
    const playing = !v.paused && !v.ended;
    playBtn.innerHTML = playing ? ICON.pause : ICON.play;
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    box.classList.toggle('is-playing', playing);
    if (!soundBtn) return;
    const on = !v.muted;
    soundBtn.innerHTML = (on ? ICON.sound : ICON.mute) + '<span>' + (on ? 'Sound off' : 'Sound on') + '</span>';
    soundBtn.setAttribute('aria-label', on ? 'Sound off' : 'Sound on');
    box.classList.toggle('has-sound', on);
  };
  p.paint = paint;
  ['play', 'pause', 'ended', 'volumechange'].forEach(e => v.addEventListener(e, paint));
  v.addEventListener('timeupdate', () => {
    if (v.duration) p.bar.style.transform = 'scaleX(' + (v.currentTime / v.duration).toFixed(4) + ')';
  });

  playBtn.addEventListener('click', () => {
    if (v.paused) { p.userPaused = false; start(p); }
    else { p.userPaused = true; v.pause(); }
  });
  v.addEventListener('click', () => playBtn.click());
  if (soundBtn) soundBtn.addEventListener('click', () => {
    if (v.muted) {
      players.forEach(o => { if (o !== p && !o.v.muted) o.v.muted = true; });   // one video with sound at a time
      v.muted = false;
      p.userPaused = false;
      start(p);
    } else {
      v.muted = true;
    }
  });
  fullBtn.addEventListener('click', () => {
    if (document.fullscreenElement === box) { document.exitFullscreen(); return; }
    if (box.requestFullscreen) box.requestFullscreen().catch(() => { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();          // iPhone: the system player
  });
  paint();
  players.push(p);
}

function start(p) {
  const r = p.v.play();
  if (r && r.catch) r.catch(() => {
    // a browser that refuses sound without a fresh tap: carry on silently
    if (!p.v.muted) { p.v.muted = true; p.v.play().catch(() => {}); }
  });
}

/* play what is on screen, pause the rest */
function update(p) {
  const reading = root.classList.contains('reading');
  const full = document.fullscreenElement === p.box;
  if (full) return;
  if (reading || p.ratio < 0.15) { if (!p.v.paused) p.v.pause(); return; }
  if (p.ratio >= 0.4 && p.v.paused && !p.userPaused && !reduced) start(p);
}

document.querySelectorAll('.vid').forEach(setup);
if (players.length) {
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      es.forEach(e => {
        const p = players.find(o => o.box === e.target);
        if (!p) return;
        p.ratio = e.isIntersecting ? e.intersectionRatio : 0;
        update(p);
      });
    }, { threshold: [0, 0.15, 0.4, 0.7] });
    players.forEach(p => io.observe(p.box));
  }
  // the book: pause while it is open, pick up again when it closes
  new MutationObserver(() => players.forEach(update)).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('fullscreenchange', () => players.forEach(p => {
    p.box.classList.toggle('is-full', document.fullscreenElement === p.box);
    update(p);
  }));
}

/* ------------------------------------------------------------ pictures, larger */
const pics = Array.from(document.querySelectorAll('.project .shot img'));
if (pics.length && typeof HTMLDialogElement === 'function') {
  const dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.setAttribute('aria-label', 'Picture, enlarged');
  dlg.innerHTML = '<button type="button" class="lb-close" aria-label="Close">&times;</button><img alt=""><p class="lb-cap"></p>';
  document.body.append(dlg);
  const big = dlg.querySelector('img'), cap = dlg.querySelector('.lb-cap');
  let last = null;
  const show = img => {
    last = img;
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    const fc = img.closest('figure') && img.closest('figure').querySelector('figcaption');
    cap.textContent = fc ? fc.textContent.trim() : '';
    cap.hidden = !fc;
    dlg.showModal();
  };
  pics.forEach(img => {
    img.classList.add('zoomable');
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.title = 'Enlarge';
    img.addEventListener('click', () => show(img));
    img.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(img); }
    });
  });
  dlg.querySelector('.lb-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // a click on the dark surround
  dlg.addEventListener('close', () => { big.removeAttribute('src'); if (last) last.focus({ preventScroll: true }); });
}

/* ------------------------------------------------------------ tall side columns */
const sides = Array.from(document.querySelectorAll('.project .side'));
const wide = matchMedia('(min-width: 880px)');
function placeSides() {
  sides.forEach(s => {
    s.style.top = wide.matches ? Math.min(24, innerHeight - s.offsetHeight - 24) + 'px' : '';
  });
}
if (sides.length) {
  placeSides();
  addEventListener('resize', placeSides);
  if (wide.addEventListener) wide.addEventListener('change', placeSides);
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(placeSides);
    sides.forEach(s => ro.observe(s));
  }
}
})();
