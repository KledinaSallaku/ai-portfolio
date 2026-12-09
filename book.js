/* The selected pages, between the covers, as a book turned
   and zoomed as on the main portfolio site. Any button outside the book with data-page="N" (a printed page number, or
   "cover") opens it there, and an address ending in #p20 (or #cover) does the same; Close or the Back button shuts it
   again. On narrow upright screens the pages are a scrolling list instead of spreads. The pictures are copied from the
   portfolio's own page files in images/pages: s01 is the cover and s44 the back cover (one page each, 1400 px), and
   s04 to s28 are the spreads (2800 px), sheet NN holding the printed pages 2NN-4 and 2NN-3. The z files are the same
   at twice the size, for zoom and sharp screens. */
(function () {
'use strict';
const COUNT = 27, LAST = COUNT - 1;       // the cover, the 25 spreads s04 to s28, the back cover
const PAGE0 = 4, PAGES = 50;              // the selected pages, by their printed numbers
const ITEMS = PAGES + 2;                  // the page list on narrow screens: the covers and every page
const RATIO = 840 / 297;                  // a spread of two A3 landscape pages
const FILE = i => (i === 0 ? 1 : (i === LAST ? 44 : i + 3));   // sheet 0 is s01, sheet 1 is s04, the last one is s44
const isSingle = i => i === 0 || i === LAST;                   // a cover is one page, not a spread
const SECTIONS = [                        // where each project starts, for the label under the book
  { title: 'Computational work', page: 4 },
  { title: 'Surrogate Models of Residential Energy Use', page: 6 },
  { title: 'Neuroevolutionary Voxel Towers', page: 14 },
  { title: 'Emergence Tower', page: 20 },
  { title: 'Evolving Tower Morphologies', page: 30 },
  { title: 'Sun Apertures', page: 36 },
  { title: 'The Reclamation of Time', page: 42 },
  { title: 'Urban Morphology Generation', page: 46 }
];
const $ = (s, r) => (r || document).querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const reader = $('#reader'), stage = $('#stage'), sheet = $('#sheet'), rest = $('#rest'), flip = $('#flip'), leaf = $('#leaf');
const scroller = $('#scroller'), foot = $('#rfoot'), where = $('#where'), pnum = $('#pnum'), prog = $('#prog');
const prevBtn = $('#prev'), nextBtn = $('#next'), closeBtn = $('#readerClose');
if (!reader || !stage || !rest) return;
const cv = { ul: $('#cUL'), ur: $('#cUR'), f: $('#cF'), b: $('#cB') };
const tints = { ul: $('#tUL'), ur: $('#tUR'), f: $('#tF'), b: $('#tB') };
let cur = 0, painted = false, busy = false, pending = null, heading = null, mode = '', sheetW = 0, sheetH = 0, upT = 0, swiped = 0;
let open = false, fromPage = false, opener = null;
const aim = () => (pending !== null ? pending : (heading !== null ? heading : cur));   // where the reader is heading, turns in progress included
const url = (i, tier) => 'images/pages/' + tier + String(FILE(i)).padStart(2, '0') + '.webp';
const leftPage = i => PAGE0 + 2 * (i - 1);                     // the printed number of a spread's left page
/* a place in the book: a printed page number, or 'cover' */
const sheetOf = t => (t === 'cover' ? 0 : Math.max(1, Math.min(LAST - 1, Math.floor((t - PAGE0) / 2) + 1)));
const itemOf = t => (t === 'cover' ? 0 : Math.max(1, Math.min(PAGES, t - PAGE0 + 1)));        // its row in the page list
const itemOfSheet = i => (i === 0 ? 0 : (i === LAST ? ITEMS - 1 : leftPage(i) - PAGE0 + 1));
const target = v => (v === 'cover' ? 'cover' : +v);
function labelFor(page) { let t = SECTIONS[0].title; for (const s of SECTIONS) { if (s.page <= page) t = s.title; } return t; }

/* ---- pictures */
const imgs = new Map(), ready = new Map();          // ready: pictures already decoded, for turns that cannot wait
function img(i, tier) {
  tier = tier || 's';
  const key = tier + i; let p = imgs.get(key);
  if (!p) {
    p = new Promise((res, rej) => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { if (imgs.has(key)) ready.set(key, im); res(im); }); };
      im.onerror = () => { imgs.delete(key); rej(new Error('Could not load ' + url(i, tier))); };
      im.src = url(i, tier);
    });
    imgs.set(key, p);
  }
  return p;
}
function trim() { for (const key of Array.from(imgs.keys())) { const i = +key.slice(1); if (Math.abs(i - cur) > (key[0] === 'z' ? 0 : 3)) { imgs.delete(key); ready.delete(key); } } }
function fit(c, w, h) {
  const d = Math.min(window.devicePixelRatio || 1, 2), pw = Math.max(1, Math.round(w * d)), ph = Math.max(1, Math.round(h * d));
  if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, pw, ph); return g;
}
function paintHalf(c, im, i, side) {
  const g = fit(c, sheetW / 2, sheetH);
  if (isSingle(i)) g.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight, 0, 0, c.width, c.height);
  else { const sw = im.naturalWidth / 2; g.drawImage(im, side === 'L' ? 0 : sw, 0, sw, im.naturalHeight, 0, 0, c.width, c.height); }
}
/* a light unsharp pass on a finished picture: after scaling, small text and hairlines keep their edge */
function sharpen(c, a) {
  const g = c.getContext('2d'), w = c.width, h = c.height, row = w * 4, k = 1 + 4 * a; let id;
  try { id = g.getImageData(0, 0, w, h); } catch (e) { return; }
  const s = id.data, o = new Uint8ClampedArray(s);
  for (let y = 1; y < h - 1; y++) {
    let p = y * row + 4;
    for (let x = 1; x < w - 1; x++, p += 4) {
      s[p] = k * o[p] - a * (o[p - 4] + o[p + 4] + o[p - row] + o[p + row]);
      s[p + 1] = k * o[p + 1] - a * (o[p - 3] + o[p + 5] + o[p + 1 - row] + o[p + 1 + row]);
      s[p + 2] = k * o[p + 2] - a * (o[p - 2] + o[p + 6] + o[p + 2 - row] + o[p + 2 + row]);
    }
  }
  g.putImageData(id, 0, 0);
}
/* fine: the picture is brought down to the screen's own pixels in halving steps (so no detail is skipped over) and then
   sharpened. Used with the large image once a spread has settled; the quick version shows first. */
function paintRest(im, i, fine) {
  rest.className = 'rest' + (i === 0 ? ' is-r' : (i === LAST ? ' is-l' : ''));      // the cover lies on the right, the back cover on the left
  const g = fit(rest, isSingle(i) ? sheetW / 2 : sheetW, sheetH);
  let src = im, w = im.naturalWidth, h = im.naturalHeight;
  if (fine) {
    while (w > rest.width * 2.2) {
      const t = document.createElement('canvas'); t.width = Math.round(w / 2); t.height = Math.round(h / 2);
      const tg = t.getContext('2d'); tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high'; tg.drawImage(src, 0, 0, w, h, 0, 0, t.width, t.height);
      src = t; w = t.width; h = t.height;
    }
  }
  g.drawImage(src, 0, 0, w, h, 0, 0, rest.width, rest.height);
  if (fine) sharpen(rest, 0.2);
  rest.dispatchEvent(new Event('painted'));             // the moving covers (cover.js) take their pixels from here
}
/* a closed book sits in the middle of the stage: the sheet slides by a quarter so the one page is centred, and the
   paper under it narrows to that page */
const shiftOf = i => (i === 0 ? -25 : (i === LAST ? 25 : 0));
function frameFor(i, ms) {
  sheet.style.setProperty('--turn', ms + 'ms');
  sheet.style.setProperty('--shift', shiftOf(i) + '%');
  sheet.style.setProperty('--pl', i === 0 ? '50%' : '0%');
  sheet.style.setProperty('--pr', i === LAST ? '50%' : '0%');
}

/* ---- fallback where WebGL is missing: a rigid leaf turns about the spine, its front the right page of the earlier
   spread, its back the left page of the later one */
async function turnFlat(to, fast) {
  const lo = Math.min(cur, to), hi = Math.max(cur, to), fwd = to > cur, dur = fast ? 400 : 820;
  const pair = await Promise.all([img(lo), img(hi)]), A = pair[0], B = pair[1];
  $('#hL').style.visibility = lo === 0 ? 'hidden' : ''; $('#hR').style.visibility = hi === LAST ? 'hidden' : '';
  if (lo !== 0) paintHalf(cv.ul, A, lo, 'L');
  if (hi !== LAST) paintHalf(cv.ur, B, hi, 'R');
  paintHalf(cv.f, A, lo, 'R'); paintHalf(cv.b, B, hi, 'L');
  leaf.style.transform = fwd ? 'rotateY(0deg)' : 'rotateY(-180deg)';
  flip.hidden = false; rest.style.visibility = 'hidden';
  frameFor(to, dur);
  const o = { duration: dur, easing: 'cubic-bezier(.42,.08,.2,1)', fill: 'both', direction: fwd ? 'normal' : 'reverse' };
  const anims = [
    leaf.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], o),
    tints.f.animate([{ opacity: 0 }, { opacity: 0.1, offset: 0.5 }, { opacity: 0.1 }], o),
    tints.b.animate([{ opacity: 0.1 }, { opacity: 0.1, offset: 0.5 }, { opacity: 0 }], o),
    tints.ur.animate([{ opacity: 0.04 }, { opacity: 0 }], o),
    tints.ul.animate([{ opacity: 0 }, { opacity: 0.035 }], o)
  ];
  await anims[0].finished;
  cur = to; paintRest(fwd ? B : A, to);
  rest.style.visibility = ''; flip.hidden = true; anims.forEach(a => a.cancel());
}

/* ---- the page turn proper: a curl. The turning leaf is one continuous surface, a mesh rolled over a cylinder that
   travels from the page's outer corner to the spine, drawn with WebGL and lit per pixel. t = 0: the leaf lies on the
   right; t = 1: it lies on the left. Units: one page width; x from the spine, y down. Started on the first opening of
   the book, so a visitor who never opens it costs no graphics memory. */
const Curl = (function () {
  const cvs = $('#curl'), M = 0.16, AR = 297 / 420, NX = 96, NY = 36, AL0 = 0.3, R0 = 0.085, C0 = Math.cos(AL0) + AR * Math.sin(AL0);
  let gl = null, ok = false, started = false, leafP = null, pageP = null, nIdx = 0, vaoLeaf = null, vaoQuad = null, now = null;
  const tex = new Map();
  const HEAD = '#version 300 es\nprecision highp float;\nconst float PI = 3.14159265, A = ' + AR.toFixed(6) + ', M = ' + M.toFixed(3) + ', CAM = 3.4;\n' +
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n';
  const VS_LEAF = HEAD + `in vec2 a_pos;
uniform float u_c, u_r, u_al;
out vec2 v_uv; out vec3 v_n;
void main() {
  vec2 n = vec2(cos(u_al), sin(u_al)), p = vec2(a_pos.x, a_pos.y * A);
  float d = dot(p, n) - u_c;
  vec3 P = vec3(p, 0.0), N = vec3(0.0, 0.0, 1.0);
  if (d > 0.0) {
    float th = d / u_r;
    if (th < PI) { P.xy += n * (u_r * sin(th) - d); P.z = u_r * (1.0 - cos(th)); N = vec3(-sin(th) * n, cos(th)); }
    else { P.xy += n * (PI * u_r - 2.0 * d); P.z = 2.0 * u_r; N = vec3(0.0, 0.0, -1.0); }
  }
  v_uv = a_pos; v_n = N;
  float k = CAM / (CAM - P.z);
  gl_Position = vec4(P.x * k / (1.0 + M), -(P.y - A * 0.5) * k / (A * 0.5 + M), -P.z * 0.4 - 0.002, 1.0);
}`;
  const FS_LEAF = HEAD + `uniform sampler2D u_front, u_back; uniform vec2 u_fuv, u_buv; uniform float u_settle;
in vec2 v_uv; in vec3 v_n; out vec4 o;
const vec3 L = vec3(-0.30, -0.34, 0.89);
void main() {
  vec3 N = normalize(v_n), col; float lam;
  if (gl_FrontFacing) { col = texture(u_front, vec2(u_fuv.x + v_uv.x * u_fuv.y, v_uv.y), -0.6).rgb; lam = dot(N, L) / L.z; }
  else { col = texture(u_back, vec2(u_buv.x + (1.0 - v_uv.x) * u_buv.y, v_uv.y), -0.6).rgb * mix(0.975, 1.0, u_settle); lam = dot(-N, L) / L.z; }
  float shade = clamp(1.0 + 0.36 * (lam - 1.0), 0.72, 1.03);
  o = vec4(col * shade + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
  const VS_PAGE = HEAD + `in vec2 a_pos;
out vec2 v_p;
void main() { v_p = vec2(a_pos.x, a_pos.y * A); gl_Position = vec4(v_p.x / (1.0 + M), -(v_p.y - A * 0.5) / (A * 0.5 + M), 0.0, 1.0); }`;
  const FS_PAGE = HEAD + `uniform sampler2D u_tex; uniform vec2 u_uv; uniform float u_side, u_c, u_r, u_al, u_env;
in vec2 v_p; out vec4 o;
void main() {
  float x = u_side > 0.0 ? v_p.x : v_p.x + 1.0;
  vec3 col = texture(u_tex, vec2(u_uv.x + x * u_uv.y, v_p.y / A), -0.6).rgb;
  vec2 n = vec2(cos(u_al), sin(u_al)), ta = vec2(-sin(u_al), cos(u_al));
  float un = dot(v_p, n), d = un - u_c, sh = 0.0;
  if (u_side > 0.0) { if (d > 0.0) sh = 0.24 * (1.0 - smoothstep(0.0, 1.6 * u_r + 0.1, d)); }
  else {
    float over = (1.0 + dot(v_p, ta) * sin(u_al)) / cos(u_al) - u_c - PI * u_r;
    if (over > 0.0) { float gap = (u_c - over) - un; if (gap > 0.0) sh = 0.2 * (1.0 - smoothstep(0.0, 2.0 * u_r + 0.08, gap)); }
  }
  o = vec4(col * (1.0 - sh * u_env) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  function program(vs, fs, names) {
    const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'a_pos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u = {}; names.forEach(k => { u[k] = gl.getUniformLocation(p, k); }); return { p, u };
  }
  function init() {
    ok = false; tex.clear(); now = null;
    try {
      gl = cvs.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
      if (!gl) return;
      leafP = program(VS_LEAF, FS_LEAF, ['u_c', 'u_r', 'u_al', 'u_front', 'u_back', 'u_fuv', 'u_buv', 'u_settle']);
      pageP = program(VS_PAGE, FS_PAGE, ['u_tex', 'u_uv', 'u_side', 'u_c', 'u_r', 'u_al', 'u_env']);
      const v = new Float32Array((NX + 1) * (NY + 1) * 2), ix = new Uint16Array(NX * NY * 6); let k = 0;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { v[k++] = i / NX; v[k++] = j / NY; }
      k = 0;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; ix[k++] = a; ix[k++] = b; ix[k++] = c; ix[k++] = b; ix[k++] = d; ix[k++] = c; }
      nIdx = ix.length;
      vaoLeaf = gl.createVertexArray(); gl.bindVertexArray(vaoLeaf);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
      vaoQuad = gl.createVertexArray(); gl.bindVertexArray(vaoQuad);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 0, 0, -1, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.frontFace(gl.CW);
      ok = true;
    } catch (e) { ok = false; }
  }
  function texture(i, im) {
    let t = tex.get(i); if (t) return t;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE); let src = im;
    if (im.naturalWidth > max) { const c = document.createElement('canvas'); c.width = max; c.height = Math.round(im.naturalHeight * max / im.naturalWidth); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); src = c; }
    t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    tex.set(i, t);
    for (const k of Array.from(tex.keys())) if (Math.abs(k - i) > 2) { gl.deleteTexture(tex.get(k)); tex.delete(k); }
    return t;
  }
  function size(w2, h2) {
    const w = w2 / 2, d = Math.min(window.devicePixelRatio || 1, 2), cw = (2 + 2 * M) * w, ch = h2 + 2 * M * w;
    cvs.style.left = (-M * w) + 'px'; cvs.style.top = (-M * w) + 'px'; cvs.style.width = cw + 'px'; cvs.style.height = ch + 'px';
    const pw = Math.round(cw * d), ph = Math.round(ch * d);
    if (cvs.width !== pw || cvs.height !== ph) { cvs.width = pw; cvs.height = ph; }
  }
  /* the leaf between spreads lo and hi: its front is lo's right page, its back hi's left page; under it lie lo's left and
     hi's right. A cover is the whole of its picture, and nothing lies beside it. */
  function set(lo, hi, A, B) {
    if (!ok) return;
    const ta = texture(lo, A), tb = texture(hi, B);
    now = { tl: lo === 0 ? null : ta, tr: hi === LAST ? null : tb, tf: ta, tb: tb, fuv: lo === 0 ? [0, 1] : [0.5, 0.5], buv: hi === LAST ? [0, 1] : [0, 0.5] };
  }
  const sm = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  function render(t) {
    if (!ok || !now) return;
    t = Math.max(0, Math.min(1, t));
    const al = AL0 * Math.pow(1 - t, 1.6), c = C0 * (1 - t), r = Math.max(1e-4, R0 * Math.pow(1 - t, 0.75));   // the corner lifts first; the roll tightens towards the spine
    gl.viewport(0, 0, cvs.width, cvs.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pageP.p); gl.bindVertexArray(vaoQuad); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pageP.u.u_tex, 0);
    gl.uniform1f(pageP.u.u_c, c); gl.uniform1f(pageP.u.u_r, r); gl.uniform1f(pageP.u.u_al, al); gl.uniform1f(pageP.u.u_env, sm(0, 0.1, t) * (1 - sm(0.9, 1, t)));
    if (now.tl) { gl.bindTexture(gl.TEXTURE_2D, now.tl); gl.uniform2f(pageP.u.u_uv, 0, 0.5); gl.uniform1f(pageP.u.u_side, -1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (now.tr) { gl.bindTexture(gl.TEXTURE_2D, now.tr); gl.uniform2f(pageP.u.u_uv, 0.5, 0.5); gl.uniform1f(pageP.u.u_side, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 4, 4); }
    gl.useProgram(leafP.p); gl.bindVertexArray(vaoLeaf);
    gl.uniform1f(leafP.u.u_c, c); gl.uniform1f(leafP.u.u_r, r); gl.uniform1f(leafP.u.u_al, al); gl.uniform1f(leafP.u.u_settle, sm(0.8, 1, t));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, now.tf); gl.uniform1i(leafP.u.u_front, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, now.tb); gl.uniform1i(leafP.u.u_back, 1);
    gl.uniform2f(leafP.u.u_fuv, now.fuv[0], now.fuv[1]); gl.uniform2f(leafP.u.u_buv, now.buv[0], now.buv[1]);
    gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }
  cvs.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; });
  cvs.addEventListener('webglcontextrestored', init);
  return {
    get ok() { return ok; }, size, set, render, el: cvs,
    start() { if (!started) { started = true; init(); } },
    warm(i, im) { if (ok) { try { texture(i, im); } catch (e) {} } }
  };
})();
let curlHide = 0;
function curlFrame(lo, hi, t) {                         // one moment of the turn; the book slides as its cover opens or closes
  const u = t * t * (3 - 2 * t);
  sheet.style.setProperty('--shift', (shiftOf(lo) + (shiftOf(hi) - shiftOf(lo)) * u) + '%');
  sheet.style.setProperty('--pl', (lo === 0 ? 50 * (1 - u) : 0) + '%');
  sheet.style.setProperty('--pr', (hi === LAST ? 50 * u : 0) + '%');
  Curl.render(t);
}
function curlBegin(lo, hi, A, B, t) {
  clearTimeout(curlHide); sheet.style.setProperty('--turn', '0ms');
  Curl.size(sheetW, sheetH); Curl.set(lo, hi, A, B);
  curlFrame(lo, hi, t); Curl.el.hidden = false; Curl.el.style.opacity = '1';
}
function curlEnd() { Curl.el.style.opacity = '0'; curlHide = setTimeout(() => { Curl.el.hidden = true; }, 200); }
function curlRun(lo, hi, from, to, dur, out) {          // out: ease out only, for a page let go of mid-turn
  return new Promise(res => {
    const t0 = performance.now();
    (function f(t) {
      const q = Math.min(1, Math.max(0, (t - t0) / dur)), e = out ? 1 - Math.pow(1 - q, 3) : (q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2);
      curlFrame(lo, hi, from + (to - from) * e);
      if (q < 1) requestAnimationFrame(f); else res();
    })(t0);
  });
}
async function turn(to, fast) {
  if (!Curl.ok) return turnFlat(to, fast);
  const lo = Math.min(cur, to), hi = Math.max(cur, to), fwd = to > cur;
  const pair = await Promise.all([img(lo), img(hi)]);
  curlBegin(lo, hi, pair[0], pair[1], fwd ? 0 : 1);
  await curlRun(lo, hi, fwd ? 0 : 1, fwd ? 1 : 0, fast ? 560 : 1150);
  cur = to; paintRest(fwd ? pair[1] : pair[0], to); curlEnd();
}
async function swap(to, instant) {
  const im = await img(to);
  if (!instant && painted) await rest.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out' }).finished;
  frameFor(to, instant ? 0 : 380); cur = to; paintRest(im, to); painted = true;
  if (!instant) rest.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
}
async function go(to, o) {
  o = o || {};
  to = Math.max(0, Math.min(LAST, to | 0));
  if (mode === 'pages') { scrollToItem(itemOfSheet(to), o.instant); return; }
  if (busy) { pending = to; return; }
  if (to === cur && painted && !o.force) return;
  busy = true; heading = to; foot.classList.add('loading');
  let failed = false;
  try {
    if (painted && Math.abs(to - cur) === 1 && !reduced && !o.instant) await turn(to, !!o.fast);
    else await swap(to, !painted || !!o.instant || reduced);
  } catch (e) { failed = true; flip.hidden = true; rest.style.visibility = ''; }
  busy = false; heading = null; foot.classList.remove('loading'); settle();
  if (failed) where.textContent = 'That page did not load. Try again.';
  if (pending !== null) { const p = pending; pending = null; if (p !== cur) go(p, { fast: true }); }
}
function settle() {
  const l = leftPage(cur);
  pnum.textContent = cur === 0 ? 'Cover' : (cur === LAST ? 'Back' : l + ' – ' + (l + 1));
  where.textContent = cur === 0 ? 'Cover' : (cur === LAST ? 'Back cover' : labelFor(l));
  prog.style.width = (cur / LAST * 100) + '%';
  prevBtn.disabled = cur === 0; nextBtn.disabled = cur === LAST;
  trim();
  [cur + 1, cur - 1, cur + 2].forEach(i => { if (i >= 0 && i <= LAST) img(i).catch(() => {}); });
  if (Curl.ok && mode === 'spreads') setTimeout(() => { if (busy) return; [cur, cur + 1, cur - 1].forEach(i => { const im = ready.get('s' + i); if (im) Curl.warm(i, im); }); }, 180);   // textures ready before the next turn
  clearTimeout(upT);
  if (mode === 'spreads') {                             // once the spread has settled, redraw it from the image that has pixels to spare
    const i = cur, need = (isSingle(i) ? sheetW / 2 : sheetW) * Math.min(window.devicePixelRatio || 1, 2);
    const tier = (isSingle(i) ? 1400 : 2800) >= need * 1.8 ? 's' : 'z';
    upT = setTimeout(() => {
      img(i, tier).then(im => {
        if (i !== cur || busy || mode !== 'spreads' || !open) return;
        paintRest(im, i, true);
        if (tier === 'z' && i < LAST) { const warm = new Image(); warm.src = url(i + 1, 'z'); }      // the next spread's large image, fetched ahead
      }, () => {});
    }, 240);
  }
}

/* ---- one page per row for narrow, upright screens */
let pagesBuilt = false, io = null, scrollT = 0;
function buildPages() {
  if (pagesBuilt) return; pagesBuilt = true;
  io = new IntersectionObserver(es => es.forEach(e => {
    const d = e.target, s = +d.dataset.s, side = d.dataset.side;
    if (e.isIntersecting) {
      d.style.backgroundImage = 'url("' + url(s, 's') + '")';
      d.style.backgroundSize = side === 'F' ? '100% 100%' : '200% 100%';
      d.style.backgroundPosition = side === 'R' ? 'right top' : 'left top';
    } else d.style.backgroundImage = '';
  }), { root: scroller, rootMargin: '160% 0px' });
  const frag = document.createDocumentFragment();
  for (let k = 0; k < ITEMS; k++) {                     // row 0 is the cover, the last row the back cover, the rest the selected pages
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'pg'; d.dataset.k = k;
    if (k === 0 || k === ITEMS - 1) {
      d.dataset.s = k === 0 ? 0 : LAST; d.dataset.side = 'F';
      d.setAttribute('aria-label', k === 0 ? 'Zoom into the cover' : 'Zoom into the back cover');
    } else {
      const n = PAGE0 + k - 1;
      d.dataset.s = Math.floor((n - PAGE0) / 2) + 1; d.dataset.side = (n - PAGE0) % 2 === 0 ? 'L' : 'R'; d.dataset.n = n;
      d.setAttribute('aria-label', 'Zoom into page ' + n);
    }
    frag.appendChild(d);
  }
  scroller.appendChild(frag);
  scroller.querySelectorAll('.pg').forEach(d => io.observe(d));
  scroller.addEventListener('click', e => {
    const d = e.target.closest('.pg'); if (!d) return;
    const b = d.getBoundingClientRect(), lx = (e.clientX - b.left) / b.width, ly = (e.clientY - b.top) / b.height, s = +d.dataset.s, side = d.dataset.side;
    openZoom(s, side === 'F' ? (s === 0 ? 0.5 + lx / 2 : lx / 2) : (side === 'L' ? lx / 2 : 0.5 + lx / 2), ly);
  });
  scroller.addEventListener('scroll', () => { if (!scrollT) scrollT = requestAnimationFrame(trackScroll); }, { passive: true });
}
function trackScroll() {
  scrollT = 0; if (mode !== 'pages' || !open) return;
  /* the page being read is the one under a line near the top of the list, so a page brought to the top is the one
     named. The last pages cannot be scrolled up that far: from where the last page that can reach the top does, the
     line slides down to the bottom edge, and the last page is named at the end. */
  const kids = scroller.children, H = scroller.clientHeight, max = Math.max(0, scroller.scrollHeight - H), top = Math.max(0, Math.min(max, scroller.scrollTop));
  let from = 0; for (let k = kids.length - 1; k >= 0; k--) { if (kids[k].offsetTop - 6 <= max) { from = kids[k].offsetTop - 6; break; } }
  const line = Math.min(H * 0.3, 6 + (kids.length ? kids[0].offsetHeight : 0) * 0.6);
  const mid = top + line + (H - line) * (top <= from ? 0 : Math.min(1, (top - from) / Math.max(1, max - from)));
  let best = null, bd = 1e9;
  for (const d of kids) { const c = d.offsetTop + d.offsetHeight / 2, dist = Math.abs(c - mid); if (dist < bd) { bd = dist; best = d; } }
  if (!best) return;
  const k = +best.dataset.k, n = +best.dataset.n; cur = +best.dataset.s;
  pnum.textContent = k === 0 ? 'Cover' : (k === ITEMS - 1 ? 'Back' : String(n));
  where.textContent = k === 0 ? 'Cover' : (k === ITEMS - 1 ? 'Back cover' : labelFor(n));
  prog.style.width = (k / (ITEMS - 1) * 100) + '%';
}
function scrollToItem(k, instant) {
  k = Math.max(0, Math.min(ITEMS - 1, k));
  const d = scroller.children[k];
  if (d) { scroller.scrollTo({ top: d.offsetTop - 6, behavior: instant || reduced ? 'auto' : 'smooth' }); cur = +d.dataset.s; }
  trackScroll();
}
/* spreads on wide screens, the page list on narrow or upright ones; returns true when the mode or the size changed */
function layout() {
  const want = (window.innerWidth < 720 || (window.innerWidth < 1000 && window.innerHeight > window.innerWidth)) ? 'pages' : 'spreads';
  const changed = want !== mode; mode = want;
  const pages = mode === 'pages';
  sheet.hidden = pages; prevBtn.hidden = pages; nextBtn.hidden = pages; scroller.hidden = !pages;
  $('#hint').textContent = (Curl.ok && !pages && !reduced ? 'Drag a page to turn · ' : '') + (matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click') + ' to zoom';
  if (pages) { buildPages(); return changed; }
  const b = stage.getBoundingClientRect(), availW = b.width - 12, availH = b.height - 16;
  const w = Math.max(120, Math.floor(Math.min(availW, availH * RATIO))), h = Math.round(w / RATIO);
  if (w === sheetW && h === sheetH && !changed) return false;
  sheetW = w; sheetH = h; sheet.style.setProperty('--sw', w + 'px'); sheet.style.setProperty('--sh', h + 'px');
  return true;
}
new ResizeObserver(() => {
  if (!open || !layout()) return;
  if (mode === 'pages') scrollToItem(itemOfSheet(cur), true);
  else if (!busy) { painted = false; go(cur, { instant: true, force: true }); }
}).observe(stage);

/* ---- opening and closing */
const outside = () => [document.querySelector('.skip'), document.querySelector('.hero'), document.getElementById('main'), document.querySelector('.site-foot')].filter(Boolean);
function show(t) {
  const first = !open, s = sheetOf(t);
  if (first) {
    open = true; Curl.start();
    reader.hidden = false; root.classList.add('reading');
    outside().forEach(el => { el.inert = true; });
  }
  layout();
  if (mode === 'pages') scrollToItem(itemOf(t), first);
  else go(s, first || !painted ? { instant: true, force: true } : {});
  if (first) closeBtn.focus({ preventScroll: true });
}
function hide() {
  if (!open) return;
  open = false; closeZoom(); clearTimeout(upT);
  reader.hidden = true; root.classList.remove('reading');
  outside().forEach(el => { el.inert = false; });
  const o = opener; opener = null;
  if (o && document.contains(o)) o.focus({ preventScroll: true });
}
function requestOpen(t, el) {
  opener = el || null;
  const h = t === 'cover' ? '#cover' : '#p' + t;
  if (location.hash === h) { show(t); return; }
  fromPage = true;
  location.hash = h;                                    // the hashchange opens it; Back closes it again
}
function closeReader() {
  if (!open) return;
  if (fromPage) { fromPage = false; history.back(); return; }      // the hashchange that follows hides it
  hide();
  history.replaceState(null, '', location.pathname + location.search);
}
function route() {
  if (location.hash === '#cover') { show('cover'); return; }
  const m = /^#p(\d{1,3})$/.exec(location.hash), n = m ? +m[1] : 0;
  if (m && n >= PAGE0 && n < PAGE0 + PAGES) { show(n); return; }
  if (open) { fromPage = false; hide(); }
}
window.addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-page]');
  if (!b || reader.contains(b)) return;
  e.preventDefault();
  requestOpen(target(b.dataset.page), b);
});
document.addEventListener('pointerover', e => {             // fetch a project's first spread as soon as the pointer is on its button
  const b = e.target.closest && e.target.closest('[data-page]');
  if (b && !reader.contains(b)) img(sheetOf(target(b.dataset.page))).catch(() => {});
}, { passive: true });
closeBtn.addEventListener('click', closeReader);
prevBtn.addEventListener('click', () => go(aim() - 1));
nextBtn.addEventListener('click', () => go(aim() + 1));
rest.addEventListener('click', e => {
  if (busy || performance.now() - swiped < 400) return;
  const b = sheet.getBoundingClientRect();
  openZoom(cur, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
});
(function swipe() {                                     // without the curl: a sideways swipe turns the page
  let sx = 0, sy = 0, id = null;
  stage.addEventListener('pointerdown', e => { if (Curl.ok || e.pointerType === 'mouse' || mode !== 'spreads') return; id = e.pointerId; sx = e.clientX; sy = e.clientY; });
  stage.addEventListener('pointerup', e => {
    if (e.pointerId !== id) return; id = null;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) { swiped = performance.now(); go(cur + (dx < 0 ? 1 : -1)); }
  });
  stage.addEventListener('pointercancel', () => { id = null; });
})();
/* with the curl: take a page and pull it across. The fold follows the pointer; let go past a fifth of the way and it
   completes, otherwise it falls back. A press without movement is still a click, which zooms. */
(function dragTurn() {
  let g = null;
  const across = e => { const b = sheet.getBoundingClientRect(); return ((e.clientX - b.left) / b.width - 0.5) * 2; };   // -1 .. 1 over the spread, 0 at the spine
  const clamp01 = v => Math.max(0, Math.min(1, v));
  rest.addEventListener('pointerdown', e => {
    if (!Curl.ok || busy || reduced || mode !== 'spreads' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: across(e), on: false, t: 0 };
  });
  window.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id || g.dead) return;
    if (!g.on) {
      const dx = e.clientX - g.x0;
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - g.y0)) return;
      const fwd = dx < 0, to = cur + (fwd ? 1 : -1), lo = Math.min(cur, to), hi = Math.max(cur, to), A = ready.get('s' + lo), B = ready.get('s' + hi);
      if (busy || to < 0 || to > LAST || !A || !B) { g.dead = true; return; }      // nothing to turn to: still a drag, so no zoom on release
      busy = true; heading = to; foot.classList.add('loading');
      g.on = true; g.fwd = fwd; g.to = to; g.lo = lo; g.hi = hi; g.A = A; g.B = B; g.p0 = across(e);
      curlBegin(lo, hi, A, B, fwd ? 0 : 1);
    }
    const p = across(e);
    g.t = g.fwd ? clamp01((g.p0 - p) / (g.p0 + 1.02)) : 1 - clamp01((p - g.p0) / (1.02 - g.p0));
    curlFrame(g.lo, g.hi, g.t);
  });
  async function drop(cancel) {
    const m = g; g = null;
    if (!m || !m.on) return;
    swiped = performance.now();
    const commit = !cancel && (m.fwd ? m.t > 0.2 : m.t < 0.8), end = commit === m.fwd ? 1 : 0;
    await curlRun(m.lo, m.hi, m.t, end, 240 + 620 * Math.abs(end - m.t), true);
    if (commit) { cur = m.to; paintRest(m.fwd ? m.B : m.A, m.to); }
    curlEnd(); swiped = performance.now();
    busy = false; heading = null; foot.classList.remove('loading'); settle();
    if (pending !== null) { const q = pending; pending = null; if (q !== cur) go(q, { fast: true }); }
  }
  window.addEventListener('pointerup', e => { if (!g || e.pointerId !== g.id) return; if (g.dead) { g = null; swiped = performance.now(); } else drop(false); });
  window.addEventListener('pointercancel', e => { if (g && e.pointerId === g.id) drop(true); });
})();

/* ---- zoom: the spread at reading size, panned by scrolling or dragging. fx, fy are fractions of the whole sheet; a
   cover is one page, so it is shown at half the width. */
const zoom = $('#zoom'), zimg = $('#zoomImg');
let zToken = 0, dragged = false, zFrom = null;
function openZoom(i, fx, fy) {
  const single = isSingle(i), vw = window.innerWidth, vh = window.innerHeight, token = ++zToken;
  let zw = mode === 'pages' ? vw * (single ? 2.6 : 5.2) : Math.max(sheetW * 2.3, vw * 1.5) * (single ? 0.5 : 1);
  zw = Math.round(Math.min(zw, (single ? 2800 : 5600) * 1.1));
  const ar = single ? RATIO / 2 : RATIO, zh = zw / ar;
  if (single) fx = i === 0 ? (fx - 0.5) * 2 : fx * 2;
  zimg.style.setProperty('--zw', zw + 'px'); zimg.style.aspectRatio = String(ar);
  zimg.src = url(i, 's');
  zFrom = document.activeElement;
  zoom.hidden = false;
  zoom.scrollLeft = Math.max(0, fx * zw - vw / 2); zoom.scrollTop = Math.max(0, fy * zh - vh / 2);
  $('#zoomClose').focus({ preventScroll: true });
  img(i, 'z').then(im => { if (token === zToken && !zoom.hidden) zimg.src = im.src; }, () => {});
}
function closeZoom() {
  if (zoom.hidden) return;
  zoom.hidden = true; zToken++; zimg.removeAttribute('src');
  const f = zFrom; zFrom = null;
  if (f && open && reader.contains(f)) f.focus({ preventScroll: true });
}
(function pan() {
  let on = false, lx = 0, ly = 0, moved = 0;
  zoom.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0) return; on = true; moved = 0; dragged = false; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointermove', e => {
    if (!on) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) { dragged = true; zoom.classList.add('drag'); zoom.scrollLeft -= dx; zoom.scrollTop -= dy; }
  });
  window.addEventListener('pointerup', () => { on = false; zoom.classList.remove('drag'); });
  zoom.addEventListener('click', () => { if (dragged) { dragged = false; return; } closeZoom(); });
})();

/* ---- keys: Escape closes, the arrows turn, Tab stays inside the book while it is open */
document.addEventListener('keydown', e => {
  if (!open) return;
  if (e.key === 'Escape') { e.preventDefault(); if (!zoom.hidden) closeZoom(); else closeReader(); return; }
  if (e.key === 'Tab') {
    const layer = zoom.hidden ? reader : zoom;
    const items = Array.from(layer.querySelectorAll('button')).filter(el => !el.disabled && el.getClientRects().length);
    if (!items.length) return;
    const a = items[0], z = items[items.length - 1];
    if (!layer.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
    else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    return;
  }
  if (!zoom.hidden || mode !== 'spreads' || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === ' ' && e.target.closest && e.target.closest('button')) return;
  const base = aim();
  if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(base + 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(base - 1); }
  else if (e.key === 'Home') { e.preventDefault(); go(0); }
  else if (e.key === 'End') { e.preventDefault(); go(LAST); }
});
if (location.hash) route();
})();
