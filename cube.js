/* The flock in its cube, from the cover of the main portfolio: thin arrows in three dimensions, held in a volume that
   turns slowly. The rules are those of the Grasshopper script supplied with the brief (K. Elashry 2019, after A. Turner
   2009 and D. Shiffman, The Nature of Code): every boid keeps a unit direction; alignment, cohesion, separation and an
   attraction point each add a unit vector times a factor; the sum is unitized and the boid moves at its speed.
   Cube (first): the boids fly free and the bounds wrap around, as in the script. Ball (the Bounds switch): each boid's
   attraction point travels on its own great circle, in seven streams, so the flock keeps the shape of a ball. The
   cursor over the cube is one more attraction point, a click on it pushes the arrows out, and a frame pointed at
   gathers a small swarm that circles inside it. The cube stands at the centre of #cubeSlot, behind the menu, and is sized
   from the screen as on the main site; the canvas lies under the whole opening screen. It runs only while that screen
   is in view and the book is closed. */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const hero = $('#top'), cv = $('#flock'), slot = $('#cubeSlot');
if (!hero || !cv || !slot || !cv.getContext) return;
const ctx = cv.getContext('2d');
if (!ctx) return;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tokens = getComputedStyle(root);
const tok = (n, d) => (tokens.getPropertyValue(n) || '').trim() || d;
const caps = Array.from(hero.querySelectorAll('.cap'));
const hudA = $('#hudA'), hudB = $('#hudB'), boundsBtn = $('#bounds');

const K = { neigh: 46, sepDist: 15, sep: 0.16, tether: 0.13, pointer: 0.05, speed: 1.45, orbit: 76 };
const BALL = { ali: 0.06, coh: 0.012 }, CUBE = { ali: 0.09, coh: 0.03 };
const MAX = 1800, HEAD = 2.7, CA = 0.883, SA = 0.469, FOCAL = 1150;       // arrow head: 2.7 px strokes at 28 degrees
const AXES = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, -1]];
const A = n => new Float32Array(n);
const X = A(MAX), Y = A(MAX), Z = A(MAX), DX = A(MAX), DY = A(MAX), DZ = A(MAX), SP = A(MAX), LEN = A(MAX), BOOST = A(MAX);
const UX = A(MAX), UY = A(MAX), UZ = A(MAX), VX = A(MAX), VY = A(MAX), VZ = A(MAX), ORAD = A(MAX), OTH = A(MAX), OSG = A(MAX);
const PA = A(MAX), PR = A(MAX), PW = A(MAX), PZ = A(MAX);
const SX0 = A(MAX), SY0 = A(MAX), SX1 = A(MAX), SY1 = A(MAX), SS = A(MAX);
const HELD = new Uint8Array(MAX), CURIOUS = new Uint8Array(MAX), BUCK = new Uint8Array(MAX);
const next = new Int32Array(MAX);
let head = new Int32Array(1), gn = 1, B = 1;
let W = 0, H = 0, CX = 0, CY = 0, SW = 1, SH = 1, R = 200, dpr = 1, N = 0, raf = 0, last = 0, on = false, tick = 0, heldCap = -1, lenses = [];
let yaw = 0.6, pitch = 0.2, cyw = 1, syw = 0, cpt = 1, spt = 0, shape = 'cube', cubeFade = 0;   // every visit opens with the cube; the ball is the Bounds switch's second option
const t0 = performance.now();
const pointer = { x: 0, y: 0, seen: -1e9 };
const burstS = { x: 0, y: 0, z: 0, sx: 0, sy: 0, r: 0, start: -1e9 };
const colA = tok('--accent', '#5e35b1'), colS = tok('--accent-soft', '#b7a5e1');
const out = [0, 0, 0];

function camToWorld(x2, y2, z2) {
  const y1 = y2 * cpt + z2 * spt, z1 = -y2 * spt + z2 * cpt;
  out[0] = x2 * cyw - z1 * syw; out[1] = y1; out[2] = x2 * syw + z1 * cyw;
}
function worldToCam(x, y, z) {
  const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
  out[0] = x1; out[1] = y * cpt - z1 * spt; out[2] = y * spt + z1 * cpt;
}
function anchor(i, tt) {                              // where boid i's own attraction point is on its great circle
  const ang = OTH[i] + OSG[i] * K.orbit / (R * ORAD[i]) * tt, c = Math.cos(ang) * R * ORAD[i], s = Math.sin(ang) * R * ORAD[i];
  out[0] = UX[i] * c + VX[i] * s; out[1] = UY[i] * c + VY[i] * s; out[2] = UZ[i] * c + VZ[i] * s;
}
function seed(i) {
  const g = i % AXES.length, a = AXES[g];
  let nx = a[0] + (Math.random() - 0.5) * 0.7, ny = a[1] + (Math.random() - 0.5) * 0.7, nz = a[2] + (Math.random() - 0.5) * 0.7, m = Math.hypot(nx, ny, nz);
  nx /= m; ny /= m; nz /= m;
  let ux = ny * 0.31 - nz * 0.77, uy = nz * 0.55 - nx * 0.31, uz = nx * 0.77 - ny * 0.55;      // any vector across the axis
  m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
  UX[i] = ux; UY[i] = uy; UZ[i] = uz; VX[i] = ny * uz - nz * uy; VY[i] = nz * ux - nx * uz; VZ[i] = nx * uy - ny * ux;
  ORAD[i] = 0.4 + 0.56 * Math.pow(Math.random(), 0.55); OTH[i] = Math.random() * 6.2832; OSG[i] = g % 2 ? 1 : -1;
  anchor(i, 0);
  X[i] = out[0] + (Math.random() - 0.5) * 24; Y[i] = out[1] + (Math.random() - 0.5) * 24; Z[i] = out[2] + (Math.random() - 0.5) * 24;
  const t = OTH[i], c = -Math.sin(t) * OSG[i], s = Math.cos(t) * OSG[i];
  DX[i] = ux * c + VX[i] * s; DY[i] = uy * c + VY[i] * s; DZ[i] = uz * c + VZ[i] * s;
  SP[i] = 0.86 + Math.random() * 0.34; LEN[i] = 6 + Math.random() * 4;
  BOOST[i] = 0; HELD[i] = 0; CURIOUS[i] = Math.random() < 0.5 ? 1 : 0;
}
/* positions on the canvas, which scrolls with the page: everything is measured from its top left corner */
function local(x, y) { const c = cv.getBoundingClientRect(); return [x - c.left, y - c.top]; }
function readLenses() {
  const c = cv.getBoundingClientRect();
  lenses = caps.map(el => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height, cx: b.left - c.left + b.width / 2, cy: b.top - c.top + b.height / 2 }; });
}
function resize() {
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const first = !W;
  W = w; H = h; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const c = cv.getBoundingClientRect(), s = slot.getBoundingClientRect();
  SW = Math.max(1, s.width); SH = Math.max(1, s.height);
  CX = s.left - c.left + SW / 2; CY = s.top - c.top + SH / 2;
  R = Math.max(80, Math.min(340, Math.max(Math.min(W, H) * 0.34, Math.min(W * 0.44, H * 0.26))));   // a little smaller than the main site's; a phone: just round the four frames
  B = R * 1.35; gn = Math.ceil(2 * B / K.neigh) + 1; head = new Int32Array(gn * gn * gn);
  const want = Math.max(520, Math.min(MAX, Math.round(4.19 * R * R * R / 52000)));
  for (let i = N; i < want; i++) seed(i);
  N = want;
  if (first) { cubeFade = shape === 'cube' ? 1 : 0; for (let k = 0; k < 200; k++) step(1, t0 + k * 16); }
  readLenses(); draw(); hud(performance.now());
}
const gi = v => { const q = ((v + B) / K.neigh) | 0; return q < 0 ? 0 : (q >= gn ? gn - 1 : q); };
function step(f, now) {
  const live = now - pointer.seen < 2600, tt = (now - t0) * 0.001;
  const blend = 1 - Math.pow(0.92, f);
  yaw += (0.6 + tt * 0.1 + (live ? (pointer.x - CX) / SW * 0.7 : 0) - yaw) * blend;      // the cube turns a little towards the cursor
  pitch += (0.2 + (live ? (pointer.y - CY) / SH * 0.45 : 0) - pitch) * blend;
  cyw = Math.cos(yaw); syw = Math.sin(yaw); cpt = Math.cos(pitch); spt = Math.sin(pitch);
  cubeFade += ((shape === 'cube' ? 1 : 0) - cubeFade) * (1 - Math.pow(0.9, f));
  let hx = 0, hy = 0, hz = 0;
  if (live) { camToWorld(pointer.x - CX, pointer.y - CY, 0); hx = out[0]; hy = out[1]; hz = out[2]; }
  const reach = R * 0.8;
  const bt = Math.max(0, 1 - (now - burstS.start) / 760), relax = 1 - bt * 0.92;
  const L = heldCap >= 0 ? lenses[heldCap] : null;
  const cube = shape === 'cube', half = R * 0.74, kAli = cube ? CUBE.ali : BALL.ali, kCoh = cube ? CUBE.coh : BALL.coh, far = half * 1.12;
  head.fill(-1);
  for (let i = 0; i < N; i++) { const c = gi(X[i]) + gn * (gi(Y[i]) + gn * gi(Z[i])); next[i] = head[c]; head[c] = i; }
  const n2 = K.neigh * K.neigh, s2 = K.sepDist * K.sepDist, ease = 1 - Math.pow(0.88, f), decay = Math.pow(0.955, f);
  for (let i = 0; i < N; i++) {
    const xi = X[i], yi = Y[i], zi = Z[i];
    if (HELD[i]) {                                   // circling inside a frame, in the picture plane
      if (!L) { HELD[i] = 0; continue; }
      PA[i] += PW[i] * f;
      worldToCam(xi, yi, zi);
      const tx = L.cx - CX + Math.cos(PA[i]) * Math.max(6, L.w / 2 - 11) * PR[i], ty = L.cy - CY + Math.sin(PA[i]) * Math.max(3, L.h / 2 - 8) * PR[i];
      camToWorld(out[0] + (tx - out[0]) * ease, out[1] + (ty - out[1]) * ease, out[2] + (PZ[i] - out[2]) * ease);
      const mx = out[0] - xi, my = out[1] - yi, mz = out[2] - zi, mm = Math.hypot(mx, my, mz);
      X[i] = out[0]; Y[i] = out[1]; Z[i] = out[2];
      if (mm > 0.04) { DX[i] += (mx / mm - DX[i]) * 0.35; DY[i] += (my / mm - DY[i]) * 0.35; DZ[i] += (mz / mm - DZ[i]) * 0.35; const q = Math.hypot(DX[i], DY[i], DZ[i]) || 1; DX[i] /= q; DY[i] /= q; DZ[i] /= q; }
      continue;
    }
    let ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, n = 0, sx = 0, sy = 0, sz = 0;
    const gx = gi(xi), gy = gi(yi), gz = gi(zi);
    for (let oz = -1; oz <= 1; oz++) {
      const rz = gz + oz; if (rz < 0 || rz >= gn) continue;
      for (let oy = -1; oy <= 1; oy++) {
        const ry = gy + oy; if (ry < 0 || ry >= gn) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const rx = gx + ox; if (rx < 0 || rx >= gn) continue;
          for (let j = head[rx + gn * (ry + gn * rz)]; j !== -1; j = next[j]) {
            if (j === i || HELD[j]) continue;
            const dx = X[j] - xi, dy = Y[j] - yi, dz = Z[j] - zi, d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= n2) continue;
            ax += DX[j]; ay += DY[j]; az += DZ[j]; cx += X[j]; cy += Y[j]; cz += Z[j]; n++;
            if (d2 > 0 && d2 < s2) { const d = Math.sqrt(d2); sx -= dx / d; sy -= dy / d; sz -= dz / d; }
          }
        }
      }
    }
    let fx = 0, fy = 0, fz = 0, m;
    m = Math.hypot(ax, ay, az); if (m > 0) { fx += ax / m * kAli; fy += ay / m * kAli; fz += az / m * kAli; }                       // alignment
    if (n) { const vx = cx / n - xi, vy = cy / n - yi, vz = cz / n - zi; m = Math.hypot(vx, vy, vz); if (m > 0) { fx += vx / m * kCoh; fy += vy / m * kCoh; fz += vz / m * kCoh; } }   // cohesion
    m = Math.hypot(sx, sy, sz); if (m > 0) { fx += sx / m * K.sep; fy += sy / m * K.sep; fz += sz / m * K.sep; }                    // separation
    if (!cube) {                                                                                                                   // its own attraction point, on the ball
      anchor(i, tt);
      const vx = out[0] - xi, vy = out[1] - yi, vz = out[2] - zi; m = Math.hypot(vx, vy, vz);
      if (m > 0.5) { const k = K.tether * Math.min(1, m / 70) * relax; fx += vx / m * k; fy += vy / m * k; fz += vz / m * k; }
    }
    /* here the frames lie outside the cube, so an arrow let go by one is well outside it: it hurries home instead of
       jumping across the cube by the wrap, or taking its time back to the ball */
    const ex = cube ? Math.max(Math.abs(xi), Math.abs(yi), Math.abs(zi)) - far : Math.hypot(xi, yi, zi) - R * 1.6, lost = ex > 0;
    if (lost && cube) { m = Math.hypot(xi, yi, zi) || 1; fx -= xi / m * 0.3; fy -= yi / m * 0.3; fz -= zi / m * 0.3; }
    if (live && CURIOUS[i]) { const vx = hx - xi, vy = hy - yi, vz = hz - zi; m = Math.hypot(vx, vy, vz);                           // attraction point: the cursor
      if (m > 1 && m < reach) { fx += vx / m * K.pointer; fy += vy / m * K.pointer; fz += vz / m * K.pointer; } }
    if (bt > 0) { const vx = xi - burstS.x, vy = yi - burstS.y, vz = zi - burstS.z; m = Math.hypot(vx, vy, vz);                      // a click pushes them out
      if (m < burstS.r && m > 0.01) { const w = (1 - m / burstS.r) * bt * 1.9; fx += vx / m * w; fy += vy / m * w; fz += vz / m * w; } }
    let dx = DX[i] + fx * f, dy = DY[i] + fy * f, dz = DZ[i] + fz * f; m = Math.hypot(dx, dy, dz) || 1; dx /= m; dy /= m; dz /= m;
    DX[i] = dx; DY[i] = dy; DZ[i] = dz;
    const sp = SP[i] * K.speed * (1 + BOOST[i] + (lost ? Math.min(5, ex / (R * 0.3)) : 0)) * f; BOOST[i] *= decay;
    let nx = xi + dx * sp, ny = yi + dy * sp, nz = zi + dz * sp;
    if (cube && !lost) {                                                                                                           // bounds wrap around
      if (nx > half) nx -= 2 * half; else if (nx < -half) nx += 2 * half;
      if (ny > half) ny -= 2 * half; else if (ny < -half) ny += 2 * half;
      if (nz > half) nz -= 2 * half; else if (nz < -half) nz += 2 * half;
    }
    X[i] = nx; Y[i] = ny; Z[i] = nz;
  }
}
function draw() {
  const now = performance.now();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (cubeFade > 0.02) {                                                // the cube's twelve edges, as a hairline
    const a = R * 0.74, P = [];
    for (let k = 0; k < 8; k++) { worldToCam(k & 1 ? a : -a, k & 2 ? a : -a, k & 4 ? a : -a); const s = FOCAL / (FOCAL + out[2]); P.push(CX + out[0] * s, CY + out[1] * s); }
    ctx.strokeStyle = colA; ctx.globalAlpha = 0.55 * cubeFade; ctx.lineWidth = 0.6; ctx.beginPath();
    for (let k = 0; k < 8; k++) for (let b = 1; b < 8; b <<= 1) if (!(k & b)) { const j = k | b; ctx.moveTo(P[2 * k], P[2 * k + 1]); ctx.lineTo(P[2 * j], P[2 * j + 1]); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.lineWidth = 1;
  if (now - pointer.seen < 2600 && heldCap < 0) {                       // the attraction point and its neighbourhood radius
    ctx.strokeStyle = colS; ctx.globalAlpha = 0.75; ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, K.neigh, 0, 6.2832);
    for (let q = 0; q < 4; q++) { const a = q * 1.5708, c = Math.cos(a), s = Math.sin(a); ctx.moveTo(pointer.x + c * (K.neigh - 4), pointer.y + s * (K.neigh - 4)); ctx.lineTo(pointer.x + c * (K.neigh + 4), pointer.y + s * (K.neigh + 4)); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  const bt = (now - burstS.start) / 760;
  if (bt >= 0 && bt < 1) {                                              // the push travels outwards as a ring
    ctx.strokeStyle = colA; ctx.globalAlpha = (1 - bt) * 0.5; ctx.beginPath();
    ctx.arc(burstS.sx, burstS.sy, 22 + (1 - Math.pow(1 - bt, 3)) * burstS.r * 0.8, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1;
  }
  const nearZ = -R * 0.3, farZ = R * 0.3;                               // project every arrow; depth decides its tone
  for (let i = 0; i < N; i++) {
    worldToCam(X[i], Y[i], Z[i]);
    const xc = out[0], yc = out[1], zc = out[2];
    if (zc < -FOCAL * 0.6) { BUCK[i] = 9; continue; }
    worldToCam(DX[i], DY[i], DZ[i]);
    const l = LEN[i] * 0.5, s0 = FOCAL / (FOCAL + zc - out[2] * l), s1 = FOCAL / (FOCAL + zc + out[2] * l);
    SX0[i] = CX + (xc - out[0] * l) * s0; SY0[i] = CY + (yc - out[1] * l) * s0;
    SX1[i] = CX + (xc + out[0] * l) * s1; SY1[i] = CY + (yc + out[1] * l) * s1;
    SS[i] = FOCAL / (FOCAL + zc);
    BUCK[i] = HELD[i] ? 2 : (zc > farZ ? 0 : (zc < nearZ ? 2 : 1));
  }
  for (let pass = 0; pass < 3; pass++) {                                // far: pale and finer; near: full purple
    ctx.strokeStyle = pass ? colA : colS; ctx.globalAlpha = pass === 1 ? 0.58 : 1; ctx.lineWidth = pass === 0 ? 0.7 : (pass === 1 ? 0.8 : 0.9);
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      if (BUCK[i] !== pass) continue;
      const x0 = SX0[i], y0 = SY0[i], x1 = SX1[i], y1 = SY1[i];
      let ux = x1 - x0, uy = y1 - y0; const m = Math.hypot(ux, uy);
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      if (m < 1.3) continue;                                            // seen end-on: a dot
      ux /= m; uy /= m; const hs = HEAD * SS[i];
      ctx.moveTo(x1 - (ux * CA - uy * SA) * hs, y1 - (uy * CA + ux * SA) * hs); ctx.lineTo(x1, y1);
      ctx.lineTo(x1 - (ux * CA + uy * SA) * hs, y1 - (uy * CA - ux * SA) * hs);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function hud(now) {
  if (!hudA || !hudB) return;
  const pad = (v, n) => String(Math.max(0, Math.round(v))).padStart(n, '0');
  const live = now - pointer.seen < 2600, P = shape === 'cube' ? CUBE : BALL;
  const state = now - burstS.start < 760 ? 'Repel' : (live ? 'Cursor' : 'Drift');
  hudA.textContent = 'Flock  n ' + N + '   align ' + P.ali.toFixed(3) + '   cohere ' + P.coh.toFixed(3) + '   separate ' + K.sep.toFixed(3);
  hudB.textContent = 'Attractor  ' + state + (live ? '   x ' + pad(pointer.x, 4) + '   y ' + pad(pointer.y, 4) : '');
}
function frame(now) {
  raf = 0; if (!on) return;
  const f = Math.min(2.5, (now - last) / 16.667) || 1; last = now;
  readLenses(); step(f, now); draw();
  if (++tick % 6 === 0) hud(now);
  raf = requestAnimationFrame(frame);
}
function start() { if (reduced || on) return; on = true; last = performance.now(); raf = requestAnimationFrame(frame); }
function stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
function release(kick) {
  heldCap = -1;
  for (let i = 0; i < N; i++) if (HELD[i]) { HELD[i] = 0; BOOST[i] = kick || 0.5; }
}
/* the arrows nearest on screen swarm into frame k */
function hold(k) {
  if (reduced || !on || k === heldCap) return;
  release(0.2); readLenses();
  const L = lenses[k]; if (!L) return;
  const count = Math.max(10, Math.min(60, Math.round(L.w * L.h / 420), Math.round(N * 0.2))), idx = [];
  const dist = i => { const x = (SX0[i] + SX1[i]) / 2 - L.cx, y = (SY0[i] + SY1[i]) / 2 - L.cy; return x * x + y * y; };
  for (let i = 0; i < N; i++) if (BUCK[i] !== 9) idx.push(i);
  idx.sort((a, b) => dist(a) - dist(b));
  const spin = Math.random() < 0.5 ? -1 : 1;
  for (let q = 0; q < count && q < idx.length; q++) {
    const i = idx[q]; HELD[i] = 1;
    PA[i] = Math.atan2((SY0[i] + SY1[i]) / 2 - L.cy, (SX0[i] + SX1[i]) / 2 - L.cx); PR[i] = 0.3 + 0.68 * Math.sqrt(Math.random());
    PW[i] = spin * (0.012 + Math.random() * 0.014); PZ[i] = (Math.random() - 0.5) * 30;
  }
  heldCap = k;
}
function burst(x, y, scale) {
  if (reduced) return;
  release(0);
  camToWorld(x - CX, y - CY, 0);
  burstS.x = out[0]; burstS.y = out[1]; burstS.z = out[2]; burstS.sx = x; burstS.sy = y;
  const r = burstS.r = R * 1.5 * (scale || 1);
  burstS.start = performance.now(); pointer.seen = -1e9;
  for (let i = 0; i < N; i++) {
    const vx = X[i] - burstS.x, vy = Y[i] - burstS.y, vz = Z[i] - burstS.z, m = Math.hypot(vx, vy, vz);
    if (m < r) { const w = Math.pow(1 - m / r, 1.25); BOOST[i] = Math.max(BOOST[i], 5.2 * w * (scale || 1)); if (m > 0.01 && w > 0.25) { DX[i] = vx / m; DY[i] = vy / m; DZ[i] = vz / m; } }
  }
}
function setShape(s) {
  shape = s === 'cube' ? 'cube' : 'sphere';
  if (!on) { cubeFade = shape === 'cube' ? 1 : 0; for (let k = 0; k < 160; k++) step(1, performance.now() + k * 16); draw(); }
  hud(performance.now());
}
const away = () => { pointer.seen = -1e9; };

/* ---- the cursor and clicks: only over the cube, so reading the text beside it leaves the flock alone */
const overCube = (x, y) => Math.abs(x - CX) < SW * 0.55 && Math.abs(y - CY) < SH * 0.55;
hero.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const p = local(e.clientX, e.clientY);
  if (overCube(p[0], p[1])) { pointer.x = p[0]; pointer.y = p[1]; pointer.seen = performance.now(); } else away();
});
hero.addEventListener('pointerleave', away);
hero.addEventListener('pointerdown', e => {
  if (e.target.closest('a,button,p,h1,nav')) return;
  const p = local(e.clientX, e.clientY);
  if (overCube(p[0], p[1])) burst(p[0], p[1], 0.6);
});
caps.forEach((cap, k) => {
  const act = cap.querySelector('.act') || cap;      // the frame's own link or button (not the links in the contact card)
  cap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold(k); });
  cap.addEventListener('pointerleave', () => release(0.5));
  act.addEventListener('pointerdown', () => hold(k));
  act.addEventListener('focus', () => { if (act.matches(':focus-visible')) hold(k); });
  act.addEventListener('blur', () => release(0.5));
  act.addEventListener('click', () => { readLenses(); const L = lenses[k]; if (L) burst(L.cx, L.cy); });
});
/* the menu's links within the page (About me, the projects): the push plays for a moment, then the page glides there */
hero.querySelectorAll('a.act[href^="#"]').forEach(link => {
  const to = document.getElementById(link.getAttribute('href').slice(1));
  if (to) link.addEventListener('click', e => {
    e.preventDefault();
    setTimeout(() => {
      to.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      to.focus({ preventScroll: true });
    }, reduced ? 0 : 280);
  });
});
function syncBounds() {
  if (!boundsBtn) return;
  boundsBtn.textContent = 'Bounds: ' + shape;
  boundsBtn.setAttribute('aria-label', 'Bounds: ' + shape + '. Switches the flock between a cube and a ball');
}
if (boundsBtn) boundsBtn.addEventListener('click', () => { setShape(shape === 'cube' ? 'sphere' : 'cube'); syncBounds(); });
syncBounds();

/* ---- runs while the opening screen is in view, the tab is shown and the book is closed */
let inView = false;
function sync() { if (inView && !document.hidden && !root.classList.contains('reading')) start(); else stop(); }
new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; sync(); }).observe(hero);
document.addEventListener('visibilitychange', sync);
new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
const ro = new ResizeObserver(resize);
ro.observe(hero); ro.observe(slot);
resize();
})();
