/* The covers of the selected pages, moving: the cover beside the list of projects, and the front and back covers inside
   the open book. The drawing is warped on the graphics card: every point of its lines is carried up or down, by a rule
   in two parts.
   1. The swell: two slow waves roll across the drawing from left to right, one every 5 seconds and one every 3.3, at
      different slants. Where they meet the lines lift most, where they cancel the drawing lies still.
   2. Ripples: the pointer drops a ripple where it moves, and the ripples spread by the wave equation. Every point of the
      water is pulled towards the average of its neighbours, so a ring runs outwards, crosses the swell and dies away.
   The two title lines stay still. A cover is still until the mouse is over it: the motion fades in over 0.6 s, and when
   the mouse leaves it settles back in 0.8 s and stops (touch screens have no hover, so there it stays still).
   Sharpness: the picture is read pixel by pixel, at exactly the canvas's size, and where a line falls between two rows
   its pixel is rebuilt from the six rows around it (Lanczos), so the hairlines stay sharp as they move: measured on the
   cover, they keep about 89% of their crispness mid-motion, against 66% for the usual blend of two rows. At rest every
   pixel is the picture's own.
   Inside the book the waves are drawn from the very pixels the book has drawn (book.js sends 'painted' when it redraws),
   on a canvas over the page that is shown only while they move. Nothing moves when the reader asks for reduced motion,
   or where WebGL (or its full-precision arithmetic) is missing. */
(() => {
'use strict';
const still = matchMedia('(prefers-reduced-motion: reduce)');
if (still.matches) return;
const root = document.documentElement;

/* ---- one moving picture on one canvas */
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
const FS = `precision highp float;
uniform sampler2D pic, fld; uniform vec2 size; uniform float t, a;
const float TAU = 6.2831853;
vec3 row(float x, float y) { return texture2D(pic, vec2(x, (y + .5) / size.y)).rgb; }    // one pixel of row y
void main(){
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), q = p / size;                 // from the top left: pixels, shares
  float keep = smoothstep(.075, .13, q.y) * (1. - smoothstep(.86, .915, q.y));          // the title lines stay still
  float swell = .6 * sin(TAU * (q.x * 1.3 - t / 5.0) + q.y * 2.6) + .4 * sin(TAU * (q.x * 2.1 - t / 3.3) - q.y * 3.4);
  float ripple = (texture2D(fld, q).r - .5) * 2.;
  float y = p.y - .5 - (swell * .0105 + ripple * .016) * keep * a * size.y;             // the row this pixel shows
  float i = floor(y), f = y - i;
  vec3 c = row(q.x, i);                                                                 // on a row: that pixel, exactly
  if (f > 1e-4) {                                       // between rows: Lanczos with three lobes, across six rows
    float th = 1.0471976 * f, s = sin(th), A = sin(1.0471976 - th), B = sin(1.0471976 + th);
    float w0 = A / ((2. + f) * (2. + f)), w1 = -B / ((1. + f) * (1. + f)), w2 = s / (f * f),
          w3 = A / ((1. - f) * (1. - f)), w4 = -B / ((2. - f) * (2. - f)), w5 = s / ((3. - f) * (3. - f));
    c = (row(q.x, i - 2.) * w0 + row(q.x, i - 1.) * w1 + c * w2 + row(q.x, i + 1.) * w3 + row(q.x, i + 2.) * w4
         + row(q.x, i + 3.) * w5) / (w0 + w1 + w2 + w3 + w4 + w5);
  }
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
const GX = 141, GY = 100, RATE = 120;            // the ripples' grid, in a cover's proportions; steps a second
const C2 = 0.09, DAMP = 0.99808;                 // wave speed squared (0.3 cells a step, 36 a second); half-life 3 s

function Waves(cv) {
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  if (!hp || hp.precision < 16) return null;     // pixel-exact reading needs full precision
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  function texture(unit, filter) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  const picTex = texture(0, gl.NEAREST), fldTex = texture(1, gl.LINEAR);   // the picture pixel by pixel; the ripples smooth
  gl.uniform1i(gl.getUniformLocation(prog, 'pic'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'fld'), 1);
  const uSize = gl.getUniformLocation(prog, 'size'), uT = gl.getUniformLocation(prog, 't'), uA = gl.getUniformLocation(prog, 'a');
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  /* the ripples: the wave equation on the coarse grid */
  let u = new Float32Array(GX * GY), v = new Float32Array(GX * GY), calm = true, sent = false, acc = 0;
  const bytes = new Uint8Array(GX * GY);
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
    if (peak < 0.004) flat();
  }
  function flat() { if (!calm) { u.fill(0); v.fill(0); calm = true; sent = false; } acc = 0; }
  return {
    picture(src, w, h) {                         // the picture, at exactly the canvas's pixels
      if (cv.width !== w) cv.width = w;
      if (cv.height !== h) cv.height = h;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      gl.viewport(0, 0, w, h); gl.uniform2f(uSize, w, h);
    },
    drop(fx, fy, s) {                            // a ripple at a point of the cover (0..1 across and down)
      const cx = fx * (GX - 1), cy = fy * (GY - 1), R = 2.6;
      for (let y = Math.max(1, Math.floor(cy - 3 * R)); y < Math.min(GY - 1, Math.ceil(cy + 3 * R)); y++)
        for (let x = Math.max(1, Math.floor(cx - 3 * R)); x < Math.min(GX - 1, Math.ceil(cx + 3 * R)); x++)
          u[y * GX + x] += s * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (R * R));
      calm = false;
    },
    run(dt) { if (calm) { acc = 0; return; } acc += dt * RATE; while (acc >= 1 && !calm) { step(); acc -= 1; } },
    flat,
    draw(t, a) {
      if (!(calm && sent)) {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.max(0, Math.min(255, 128 + u[i] * 127));
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fldTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GX, GY, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
        sent = calm;
      }
      gl.uniform1f(uT, t); gl.uniform1f(uA, a);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

/* ---- moving while the mouse is over a cover. o.box(): the cover on screen; o.live(): whether it may move now;
   o.begin() and o.end(): called as the motion starts and once it is still again */
function mover(w, o) {
  let raf = 0, over = false, moving = false, amp = 0, prev = 0, clock = 0, last = null;
  const eased = () => amp * amp * (3 - 2 * amp);      // how much of the motion shows, 0 (still) to 1
  function rest() { amp = 0; prev = 0; w.flat(); w.draw(clock, 0); if (moving) { moving = false; if (o.end) o.end(); } }
  function halt() { over = false; last = null; rest(); }   // still at once: the book opens, a page is taken, the cover goes
  function frame(ts) {
    raf = 0;
    if (!o.live()) { halt(); return; }
    const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0; prev = ts;
    amp = over ? Math.min(1, amp + dt / 0.6) : Math.max(0, amp - dt / 0.8);
    if (!over && amp === 0) { rest(); return; }          // still again: nothing runs until the mouse returns
    clock += dt; w.run(dt); w.draw(clock, eased());
    raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (raf || !o.live()) return;
    if (!moving) { moving = true; if (o.begin) o.begin(); }
    raf = requestAnimationFrame(frame);
  }
  const mouse = e => e.pointerType !== 'touch';       // a finger has no hover: a tap only opens or zooms
  return {
    enter(e) { if (mouse(e)) { over = true; wake(); } },
    move(e) {
      if (!mouse(e) || e.buttons) return;              // a button held: a click or a drag is under way
      if (!over) { over = true; wake(); }              // (the mouse was already there when the page or the book opened)
      const r = o.box(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      if (last && fy > .1 && fy < .9) w.drop(fx, fy, Math.min(0.45, Math.hypot(e.clientX - last.x, e.clientY - last.y) * 0.018));
      last = { x: e.clientX, y: e.clientY };
    },
    leave() { over = false; last = null; },
    halt,
    redraw() { w.draw(clock, eased()); },
  };
}

/* ---- the cover beside the list of projects: a canvas exactly over the picture, which stays underneath for its
   shadow and its alt text; the picture is drawn at the canvas's own size first, so its fine lines shrink smoothly */
(function pageCover() {
  const btn = document.querySelector('.book .cover'), img = btn && btn.querySelector('img');
  if (!btn || !img) return;
  const cv = document.createElement('canvas');
  cv.className = 'cover-waves'; cv.setAttribute('aria-hidden', 'true');
  const w = Waves(cv);
  if (!w) return;
  const scratch = document.createElement('canvas'), sctx = scratch.getContext('2d');
  let seen = false;
  const m = mover(w, { box: () => img.getBoundingClientRect(), live: () => seen && !document.hidden && !root.classList.contains('reading') });
  function fit() {
    const r = img.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(r.width * dpr)), ph = Math.max(1, Math.round(r.height * dpr));
    if (pw === scratch.width && ph === scratch.height) return;
    scratch.width = pw; scratch.height = ph;
    sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, pw, ph); sctx.imageSmoothingQuality = 'high'; sctx.drawImage(img, 0, 0, pw, ph);
    w.picture(scratch, pw, ph); m.redraw();
  }
  function start() {
    img.after(cv); fit(); btn.classList.add('waving');      // the canvas goes under the 'Open portfolio' label
    new ResizeObserver(fit).observe(img);
    new IntersectionObserver(es => { seen = es[0].isIntersecting; }, { rootMargin: '80px' }).observe(btn);
    btn.addEventListener('pointerenter', m.enter); btn.addEventListener('pointermove', m.move); btn.addEventListener('pointerleave', m.leave);
    still.addEventListener('change', () => { if (still.matches) { m.halt(); btn.classList.remove('waving'); cv.remove(); } });
  }
  if (img.complete && img.naturalWidth) start();
  else img.addEventListener('load', start, { once: true });
})();

/* ---- the front and back covers inside the open book: the waves are drawn from the page's own canvas (#rest, which
   book.js paints at the screen's pixels and sharpens) onto a canvas laid over it, shown only while they move. A press
   on the page stops them at once, so a click zooms and a drag turns the page from the still picture. */
(function bookCovers() {
  const pageCv = document.getElementById('rest'), sheet = document.getElementById('sheet');
  const foot = document.getElementById('rfoot'), zoom = document.getElementById('zoom');
  if (!pageCv || !sheet) return;
  const cv = document.createElement('canvas');
  cv.className = 'rest-waves'; cv.hidden = true; cv.setAttribute('aria-hidden', 'true');
  const w = Waves(cv);
  if (!w) return;
  pageCv.after(cv);
  const onCover = () => pageCv.classList.contains('is-r') || pageCv.classList.contains('is-l');   // the cover, or the back cover
  const live = () => root.classList.contains('reading') && onCover() && !sheet.hidden && !document.hidden
    && !(foot && foot.classList.contains('loading')) && !(zoom && !zoom.hidden) && pageCv.style.visibility !== 'hidden';
  function take() {                               // the page exactly as the book drew it, pixel for pixel
    cv.classList.toggle('is-r', pageCv.classList.contains('is-r'));
    w.picture(pageCv, pageCv.width, pageCv.height);
  }
  const m = mover(w, {
    box: () => pageCv.getBoundingClientRect(), live,
    begin() { take(); w.draw(0, 0); cv.hidden = false; },
    end() { cv.hidden = true; },
  });
  pageCv.addEventListener('painted', () => { if (!cv.hidden) { take(); m.redraw(); } });
  pageCv.addEventListener('pointerenter', m.enter); pageCv.addEventListener('pointermove', m.move);
  pageCv.addEventListener('pointerleave', m.leave); pageCv.addEventListener('pointerdown', m.halt);
  still.addEventListener('change', () => { if (still.matches) { m.halt(); cv.remove(); } });
})();
})();
