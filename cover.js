/* The cover of the selected pages, moving. The portfolio's own cover drawing is warped on the graphics card: every point
   of its lines is carried up or down, by a rule in two parts.
   1. The swell: two slow waves roll across the drawing from left to right, one every 5 seconds and one every 3.3, at
      different slants. Where they meet the lines lift most, where they cancel the drawing lies still.
   2. Ripples: the pointer drops a ripple where it moves, and the ripples spread by the wave equation. Every point of the
      water is pulled towards the average of its neighbours, so a ring runs outwards, crosses the swell and dies away.
   The two title lines stay still. The cover is a still picture until the mouse is over it: the motion then fades in
   over 0.6 s, and when the mouse leaves it settles back to the still cover in 0.8 s and stops (on touch screens, which
   have no hover, it stays still). Nothing moves when the reader asks for reduced motion or when WebGL is missing: the
   cover image is then shown as it is. It only runs while the cover is on screen and the book is closed. */
(() => {
'use strict';
const btn = document.querySelector('.book .cover'), img = btn && btn.querySelector('img');
if (!btn || !img) return;
const still = matchMedia('(prefers-reduced-motion: reduce)');
if (still.matches) return;

const cv = document.createElement('canvas');
cv.className = 'cover-waves'; cv.setAttribute('aria-hidden', 'true');
const gl = cv.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
if (!gl) return;

/* the ripples: the wave equation on a coarse grid in the cover's proportions */
const GX = 141, GY = 100, RATE = 120;            // grid; steps a second, whatever the screen's frame rate
const C2 = 0.09, DAMP = 0.99808;                 // wave speed squared (0.3 cells a step, 36 a second); half-life 3 s
let u = new Float32Array(GX * GY), v = new Float32Array(GX * GY);   // now, and one step ago
const bytes = new Uint8Array(GX * GY);
let calm = true;                                  // no ripples left: the grid is skipped until the pointer moves again
function step() {
  let peak = 0;
  for (let y = 1; y < GY - 1; y++) {
    const r = y * GX;
    for (let x = 1; x < GX - 1; x++) {
      const i = r + x, lap = u[i - 1] + u[i + 1] + u[i - GX] + u[i + GX] - 4 * u[i];
      const w = (2 * u[i] - v[i] + C2 * lap) * DAMP;
      v[i] = w; if (w > peak) peak = w; else if (-w > peak) peak = -w;
    }
  }
  for (let y = 0; y < GY; y++) { v[y * GX] = v[y * GX + 1]; v[y * GX + GX - 1] = v[y * GX + GX - 2]; }   // the edges let the rings out
  for (let x = 0; x < GX; x++) { v[x] = v[GX + x]; v[(GY - 1) * GX + x] = v[(GY - 2) * GX + x]; }
  const t = u; u = v; v = t;
  if (peak < 0.004) { calm = true; u.fill(0); v.fill(0); }
}
function drop(fx, fy, s) {                       // a ripple at a point of the cover (0..1 across and down)
  const cx = fx * (GX - 1), cy = fy * (GY - 1), R = 2.6;
  for (let y = Math.max(1, Math.floor(cy - 3 * R)); y < Math.min(GY - 1, Math.ceil(cy + 3 * R)); y++)
    for (let x = Math.max(1, Math.floor(cx - 3 * R)); x < Math.min(GX - 1, Math.ceil(cx + 3 * R)); x++)
      u[y * GX + x] += s * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (R * R));
  calm = false;
}

/* drawing: the cover, sampled where the swell and the ripples carry it */
const VS = 'attribute vec2 p; varying vec2 q; void main(){ q = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }';
const FS = `precision mediump float;
uniform sampler2D pic, fld; uniform float t, a; varying vec2 q;
const float TAU = 6.2831853;
void main(){
  float keep = smoothstep(.075, .13, q.y) * (1. - smoothstep(.86, .915, q.y));     // the title lines stay still
  float swell = .6 * sin(TAU * (q.x * 1.3 - t / 5.0) + q.y * 2.6) + .4 * sin(TAU * (q.x * 2.1 - t / 3.3) - q.y * 3.4);
  float ripple = (texture2D(fld, q).r - .5) * 2.;
  float d = (swell * .0105 + ripple * .016) * keep * a;                             // shares of the cover's height
  gl_FragColor = vec4(texture2D(pic, vec2(q.x, q.y - d)).rgb, 1.);
}`;
function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
const prog = gl.createProgram();
gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
gl.useProgram(prog);
const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
function texture(unit) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const picTex = texture(0), fldTex = texture(1);
gl.uniform1i(gl.getUniformLocation(prog, 'pic'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'fld'), 1);
const tLoc = gl.getUniformLocation(prog, 't'), aLoc = gl.getUniformLocation(prog, 'a');
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

/* the picture is drawn at the canvas's own size first, so the browser shrinks its fine lines smoothly (no shimmer) */
const scratch = document.createElement('canvas'), sctx = scratch.getContext('2d');
let W = 0, H = 0;
function fit() {
  const r = img.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (w === W && h === H) return;
  W = cv.width = scratch.width = w; H = cv.height = scratch.height = h;
  sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, w, h); sctx.imageSmoothingQuality = 'high'; sctx.drawImage(img, 0, 0, w, h);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, scratch);
  gl.viewport(0, 0, w, h);
}
let sent = false;                                 // the grid on the card is flat and up to date
function draw(sec, a) {
  if (!(calm && sent)) {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.max(0, Math.min(255, 128 + u[i] * 127));
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fldTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GX, GY, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
    sent = calm;
  }
  gl.uniform1f(tLoc, sec); gl.uniform1f(aLoc, a);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

/* running, only while the mouse is over the cover (and for the moment it takes to settle after it leaves) */
let raf = 0, seen = false, hover = false, amp = 0, last = null, prev = 0, acc = 0, clock = 0;
const eased = () => amp * amp * (3 - 2 * amp);      // how much of the motion shows, 0 (still) to 1
function settle() {                               // back to the still cover: no motion, no ripples left
  hover = false; amp = 0; last = null; prev = 0;
  if (!calm) { u.fill(0); v.fill(0); calm = true; sent = false; }
}
function frame(ts) {
  raf = 0;
  if (document.documentElement.classList.contains('reading') || document.hidden) { settle(); draw(clock, 0); return; }
  if (!seen) { prev = 0; return; }
  const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0; prev = ts;
  amp = hover ? Math.min(1, amp + dt / 0.6) : Math.max(0, amp - dt / 0.8);
  if (!hover && amp === 0) { settle(); draw(clock, 0); return; }   // still again: nothing runs until the mouse returns
  clock += dt;
  if (!calm) { acc += dt * RATE; while (acc >= 1 && !calm) { step(); acc -= 1; } } else acc = 0;
  draw(clock, eased());
  raf = requestAnimationFrame(frame);
}
function wake() { if (!raf) raf = requestAnimationFrame(frame); }
const isMouse = e => e.pointerType !== 'touch';   // a finger has no hover: the cover stays still and a tap opens the book
btn.addEventListener('pointerenter', e => { if (isMouse(e)) { hover = true; wake(); } });
btn.addEventListener('pointermove', e => {
  if (!isMouse(e)) return;
  if (!hover) { hover = true; wake(); }           // (the mouse was already over the cover when the page loaded)
  const r = img.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
  if (last && fy > .1 && fy < .9) drop(fx, fy, Math.min(0.45, Math.hypot(e.clientX - last.x, e.clientY - last.y) * 0.018));
  last = { x: e.clientX, y: e.clientY };
});
btn.addEventListener('pointerleave', () => { hover = false; last = null; });

function start() {
  img.after(cv); fit(); draw(clock, 0); btn.classList.add('waving');  // the canvas goes under the 'Open portfolio' label
  new ResizeObserver(() => { fit(); draw(clock, eased()); }).observe(img);
  new IntersectionObserver(es => { seen = es[0].isIntersecting; if (seen) wake(); }, { rootMargin: '80px' }).observe(btn);
  document.addEventListener('visibilitychange', wake);
  new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  still.addEventListener('change', () => { if (still.matches) { seen = false; btn.classList.remove('waving'); cv.remove(); } });
}
if (img.complete && img.naturalWidth) start();
else img.addEventListener('load', start, { once: true });
})();
