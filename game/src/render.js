// render.js — software-3D chase/cockpit/tower renderer for Ember Valley (canvas, no assets).
import { WORLD } from './config.js';
import { terrainHeight, groundColor, riverCenterX } from './terrain.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Dusk palette keyframes: [skyTop, skyMid, horizon, fog, sun]
const PALETTES = [
  [[74, 144, 196], [168, 205, 226], [252, 224, 178], [226, 205, 180], [255, 244, 200]],
  [[52, 74, 140], [196, 120, 110], [255, 166, 88], [232, 160, 120], [255, 190, 110]],
  [[16, 20, 58], [74, 52, 104], [196, 96, 84], [110, 76, 92], [255, 150, 90]],
  [[4, 6, 26], [18, 22, 54], [64, 44, 74], [34, 32, 56], [240, 240, 255]],
];
export function palette(dusk) {
  const t = clamp(dusk, 0, 1) * (PALETTES.length - 1);
  const i = Math.min(PALETTES.length - 2, Math.floor(t)), f = t - i;
  return PALETTES[i].map((c, k) => mix(c, PALETTES[i + 1][k], f));
}

export function makeCamera(state) {
  const f = state.flight;
  const fx = Math.sin(f.heading) * Math.cos(f.pitch);
  const fy = Math.sin(f.pitch);
  const fz = Math.cos(f.heading) * Math.cos(f.pitch);
  let cam;
  if (state.camera === 'cockpit') {
    cam = { x: f.x + fx * 3, y: f.y + 2.4, z: f.z + fz * 3 };
  } else if (state.camera === 'tower') {
    cam = { x: WORLD.runway.x + 260, y: WORLD.runway.elev + 150, z: WORLD.runway.z + 420 };
  } else {
    const back = 34 + f.speed * 0.12;
    cam = { x: f.x - fx * back, y: f.y - fy * back + 10.5, z: f.z - fz * back };
    cam.y = Math.max(cam.y, terrainHeight(cam.x, cam.z) + 6);
  }
  // Look direction: toward a point ahead of the aircraft (tower tracks it).
  const look = state.camera === 'tower'
    ? { x: f.x, y: f.y, z: f.z }
    : { x: f.x + fx * 220, y: f.y + fy * 220 - 6, z: f.z + fz * 220 };
  let dx = look.x - cam.x, dy = look.y - cam.y, dz = look.z - cam.z;
  const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
  // Right = forward x worldUp-ish, then true up; roll the horizon with the aircraft.
  let rx = -dz, rz = dx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  let ux = -rz * dy, uy = rz * dx - rx * dz, uz = rx * dy;
  const rollAmt = state.camera === 'tower' ? 0 : f.roll * 0.82;
  const cr = Math.cos(rollAmt), sr = Math.sin(rollAmt);
  const right = { x: rx * cr + ux * sr, y: uy * sr, z: rz * cr + uz * sr };
  const up = { x: ux * cr - rx * sr, y: uy * cr, z: uz * cr - rz * sr };
  return { ...cam, fwd: { x: dx, y: dy, z: dz }, right, up };
}

export function projector(cam, w, h) {
  const focal = h * 1.05;
  return (x, y, z) => {
    const px = x - cam.x, py = y - cam.y, pz = z - cam.z;
    const cz = px * cam.fwd.x + py * cam.fwd.y + pz * cam.fwd.z;
    if (cz < 2) return null;
    const cx = px * cam.right.x + py * cam.right.y + pz * cam.right.z;
    const cy = px * cam.up.x + py * cam.up.y + pz * cam.up.z;
    return { x: w / 2 + (cx / cz) * focal, y: h / 2 - (cy / cz) * focal, z: cz, s: focal / cz };
  };
}

function drawSky(ctx, w, h, pal, dusk, cam, project, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, css(pal[0])); g.addColorStop(0.52, css(pal[1]));
  g.addColorStop(0.78, css(pal[2])); g.addColorStop(1, css(pal[3]));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (dusk > 0.45) {  // stars fade in
    ctx.fillStyle = `rgba(255,255,255,${(dusk - 0.45) * 1.4})`;
    for (let i = 0; i < 160; i++) {
      const sx = ((i * 7919) % 1280) / 1280 * w, sy = ((i * 104729) % 420) / 720 * h;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  }
  // Sun low in the west, moon rising opposite at night.
  const sun = project(cam.x - 6000, cam.y + lerp(900, -500, dusk), cam.z - 2600);
  if (sun && dusk < 0.92) {
    const r = 40 * (1 - dusk * 0.3);
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, r * 4.2);
    glow.addColorStop(0, css(pal[4], 0.85)); glow.addColorStop(1, css(pal[4], 0));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sun.x, sun.y, r * 4.2, 0, 7); ctx.fill();
    ctx.fillStyle = css(pal[4]); ctx.beginPath(); ctx.arc(sun.x, sun.y, r, 0, 7); ctx.fill();
  }
  if (dusk > 0.55) {
    const moon = project(cam.x + 5600, cam.y + 2900, cam.z - 3000);
    if (moon) {
      ctx.fillStyle = 'rgba(238,242,255,0.95)';
      ctx.beginPath(); ctx.arc(moon.x, moon.y, 30, 0, 7); ctx.fill();
      ctx.fillStyle = css(pal[0], 0.55);
      ctx.beginPath(); ctx.arc(moon.x + 12, moon.y - 6, 25, 0, 7); ctx.fill();
    }
  }
  // Drifting cloud banks.
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 1733 + t * (6 + i % 5)) % 5600) - 2800;
    const cz = ((i * 2903) % 5600) - 2800, cy = 640 + (i % 6) * 70;
    const p = project(cx, cy, cz);
    if (!p || p.z > 5200) continue;
    const rw = 150 * p.s * 0.55, rh = rw * 0.3;
    ctx.fillStyle = css(mix(pal[2], [255, 255, 255], 0.3), 0.2);
    for (const [ox, oy, s] of [[0, 0, 1], [-0.55, 0.3, 0.72], [0.58, 0.26, 0.8], [0.08, -0.42, 0.66], [-0.28, -0.3, 0.55], [0.34, -0.34, 0.58]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * rw, p.y + oy * rh * 1.6, rw * s * 0.62, rh * s, 0, 0, 7); ctx.fill();
    }
  }
}

function drawTerrain(ctx, w, h, pal, dusk, cam, project) {
  const step = 95, radius = 2500;
  const x0 = Math.floor((cam.x - radius) / step) * step, x1 = cam.x + radius;
  const z0 = Math.floor((cam.z - radius) / step) * step, z1 = cam.z + radius;
  const quads = [];
  for (let x = x0; x < x1; x += step) {
    for (let z = z0; z < z1; z += step) {
      const cx = x + step / 2, cz = z + step / 2;
      const dist = Math.hypot(cx - cam.x, cz - cam.z);
      if (dist > radius) continue;
      quads.push({ x, z, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  const shade = lerp(1, 0.34, dusk);
  for (const q of quads) {
    const pts = [];
    let ok = true;
    for (const [ox, oz] of [[0, 0], [step, 0], [step, step], [0, step]]) {
      const wx = q.x + ox, wz = q.z + oz;
      const p = project(wx, terrainHeight(wx, wz), wz);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const cx = q.x + step / 2, cz = q.z + step / 2, ch = terrainHeight(cx, cz);
    let col = groundColor(cx, cz, ch);
    const slope = clamp((terrainHeight(cx + step, cz) - terrainHeight(cx - step, cz)) / 90, -0.5, 0.5);
    const tint = 0.94 + 0.1 * Math.abs(Math.sin(cx * 12.9898 + cz * 78.233));
    const lit = shade * (1 - slope * 0.55) * tint;
    col = [col[0] * lit, col[1] * lit, col[2] * lit];
    const fogT = clamp((q.dist - 900) / 1750, 0, 0.92);
    col = mix(col, pal[3], fogT);
    ctx.fillStyle = css(col);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fill();
  }
  // River glints: bright dashes along the water at dusk.
  ctx.strokeStyle = `rgba(255,${190 - dusk * 60 | 0},120,${0.25 + dusk * 0.4})`;
  ctx.lineWidth = 2;
  for (let z = -2400; z < 2400; z += 170) {
    const a = project(riverCenterX(z), 16, z), b = project(riverCenterX(z + 90), 16, z + 90);
    if (a && b && a.z < 2600) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
}

function drawStrip(ctx, strip, pal, dusk, project, t, label) {
  const corners = [];
  for (const [along, across] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
    const x = strip.x + Math.sin(strip.heading) * along * strip.length
      + Math.cos(strip.heading) * across * strip.width;
    const z = strip.z + Math.cos(strip.heading) * along * strip.length
      - Math.sin(strip.heading) * across * strip.width;
    corners.push(project(x, strip.elev + 0.6, z));
  }
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = css(mix([58, 56, 62], pal[3], dusk * 0.25));
  ctx.beginPath(); corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  // Threshold bars and centreline dashes.
  ctx.fillStyle = 'rgba(245,245,240,0.92)';
  for (let i = -2; i <= 2; i++) {
    const along = -strip.length / 2 + 26;
    const x = strip.x + Math.sin(strip.heading) * along + Math.cos(strip.heading) * i * 7.5;
    const z = strip.z + Math.cos(strip.heading) * along - Math.sin(strip.heading) * i * 7.5;
    const p = project(x, strip.elev + 0.9, z);
    if (p) ctx.fillRect(p.x - 2.2 * p.s * 0.4, p.y - 1, 4.4 * p.s * 0.4, Math.max(1.4, 9 * p.s * 0.32));
  }
  for (let along = -strip.length / 2 + 70; along < strip.length / 2 - 40; along += 64) {
    const a = project(strip.x + Math.sin(strip.heading) * along, strip.elev + 0.9,
      strip.z + Math.cos(strip.heading) * along);
    const b = project(strip.x + Math.sin(strip.heading) * (along + 30), strip.elev + 0.9,
      strip.z + Math.cos(strip.heading) * (along + 30));
    if (a && b) {
      ctx.strokeStyle = 'rgba(250,250,245,0.9)'; ctx.lineWidth = Math.max(1, 1.6 * a.s * 0.35);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Edge lights, brighter as dusk deepens; sequenced approach flashers.
  for (let along = -strip.length / 2; along <= strip.length / 2; along += 52) {
    for (const side of [-1, 1]) {
      const x = strip.x + Math.sin(strip.heading) * along
        + Math.cos(strip.heading) * side * (strip.width / 2 + 3);
      const z = strip.z + Math.cos(strip.heading) * along
        - Math.sin(strip.heading) * side * (strip.width / 2 + 3);
      const p = project(x, strip.elev + 1.4, z);
      if (!p) continue;
      const glow = 0.35 + dusk * 0.65;
      ctx.fillStyle = `rgba(255,214,120,${glow})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, 1.1 * p.s * 0.4), 0, 7); ctx.fill();
    }
  }
  const mid = project(strip.x, strip.elev + 26, strip.z);
  if (mid && mid.z < 1900) {
    ctx.font = `700 ${clamp(15 * mid.s * 0.22, 9, 17)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,240,210,0.92)';
    ctx.fillText(label, mid.x, mid.y);
  }
}

function drawProps(ctx, state, pal, dusk, project) {
  const items = [];
  for (const p of state.scenery.props) {
    const pt = project(p.x, p.h, p.z);
    if (pt && pt.z < 2100) items.push({ ...p, pt });
  }
  for (const b of state.scenery.town) {
    const pt = project(b.x, b.h, b.z);
    if (pt && pt.z < 2400) items.push({ kind: 'house', ...b, pt });
  }
  items.sort((a, b) => b.pt.z - a.pt.z);
  const shade = lerp(1, 0.36, dusk);
  for (const it of items) {
    const { pt } = it, s = pt.s;
    if (it.kind === 'pine') {
      const hgt = 17 * it.s * s * 0.42, wid = 6.5 * it.s * s * 0.42;
      if (hgt < 2) continue;
      ctx.fillStyle = css(mix([34, 74, 48], pal[3], clamp(pt.z / 2400, 0, 0.7)).map((v) => v * shade + 12));
      for (let i = 0; i < 3; i++) {
        const yy = pt.y - hgt * (0.32 + i * 0.26), ww = wid * (1 - i * 0.26);
        ctx.beginPath();
        ctx.moveTo(pt.x + it.lean * hgt, yy - hgt * 0.34);
        ctx.lineTo(pt.x - ww, yy); ctx.lineTo(pt.x + ww, yy); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = css([92, 62, 40].map((v) => v * shade));
      ctx.fillRect(pt.x - 1, pt.y - hgt * 0.3, 2, hgt * 0.3);
    } else if (it.kind === 'cactus') {
      const hgt = 7 * it.s * s * 0.42;
      if (hgt < 2) continue;
      ctx.strokeStyle = css([52, 110, 66].map((v) => v * shade + 8));
      ctx.lineWidth = Math.max(1.4, hgt * 0.16); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x, pt.y - hgt); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y - hgt * 0.55);
      ctx.lineTo(pt.x - hgt * 0.3, pt.y - hgt * 0.55); ctx.lineTo(pt.x - hgt * 0.3, pt.y - hgt * 0.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y - hgt * 0.42);
      ctx.lineTo(pt.x + hgt * 0.28, pt.y - hgt * 0.42); ctx.lineTo(pt.x + hgt * 0.28, pt.y - hgt * 0.66); ctx.stroke();
    } else if (it.kind === 'rock') {
      const r = 4.5 * it.s * s * 0.42;
      if (r < 1.4) continue;
      ctx.fillStyle = css([128, 96, 84].map((v) => v * shade));
      ctx.beginPath();
      ctx.moveTo(pt.x - r, pt.y); ctx.lineTo(pt.x - r * 0.4, pt.y - r * 0.9);
      ctx.lineTo(pt.x + r * 0.5, pt.y - r * 0.7); ctx.lineTo(pt.x + r, pt.y);
      ctx.closePath(); ctx.fill();
    } else {  // town house with lit windows
      const wpx = it.w * s * 0.42, hpx = it.tall * s * 0.42;
      if (wpx < 2.5) continue;
      ctx.fillStyle = css([196, 150, 116].map((v) => v * shade));
      ctx.fillRect(pt.x - wpx / 2, pt.y - hpx, wpx, hpx);
      ctx.fillStyle = css([128, 66, 52].map((v) => v * shade));
      ctx.beginPath();
      ctx.moveTo(pt.x - wpx * 0.58, pt.y - hpx); ctx.lineTo(pt.x, pt.y - hpx - wpx * 0.34);
      ctx.lineTo(pt.x + wpx * 0.58, pt.y - hpx); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,${196 + it.warm * 40 | 0},110,${0.35 + dusk * 0.6})`;
      const cols = Math.max(1, Math.floor(wpx / 7)), rows = Math.max(1, Math.floor(hpx / 9));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if ((i * 7 + j * 13 + (it.x | 0)) % 3 === 0) continue;
        ctx.fillRect(pt.x - wpx / 2 + 3 + i * 7, pt.y - hpx + 4 + j * 9, 3.4, 4.4);
      }
    }
  }
}

function drawRings(ctx, state, project, t) {
  state.rings.forEach((ring, i) => {
    if (ring.done) return;
    const p = project(ring.x, ring.y, ring.z);
    if (!p) return;
    const active = i === state.ringIndex;
    const r = 40 * p.s * 0.42;
    if (r < 3) return;
    ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.strokeStyle = active ? 'rgba(255,209,102,0.98)' : 'rgba(140,220,255,0.55)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = active ? 'rgba(255,240,190,0.75)' : 'rgba(200,240,255,0.3)';
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.86, 0, 7); ctx.stroke();
    // Lanterns around the rim.
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + t * (active ? 0.7 : 0.15);
      ctx.fillStyle = active ? '#ffe9a8' : 'rgba(190,230,255,0.8)';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(1.6, r * 0.055), 0, 7);
      ctx.fill();
    }
    if (active) {
      ctx.font = '700 13px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,236,190,0.95)';
      ctx.fillText(`RING ${i + 1}`, p.x, p.y - r - 10);
    }
  });
}

function drawFires(ctx, state, project, t) {
  for (const fire of state.fires) {
    if (fire.out) continue;
    const p = project(fire.x, fire.h, fire.z);
    if (!p) continue;
    const s = p.s * 0.42, base = 62 * s;
    if (base < 3) continue;
    // Scorched patch and smoke column.
    ctx.fillStyle = 'rgba(30,20,18,0.55)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, base * 1.5, base * 0.34, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const rise = ((t * 0.24 + i / 7) % 1);
      ctx.fillStyle = `rgba(70,62,70,${0.34 * (1 - rise)})`;
      ctx.beginPath();
      ctx.ellipse(p.x + rise * base * 1.6 + Math.sin(t + i) * 4, p.y - base * (0.8 + rise * 3.4),
        base * (0.4 + rise * 0.9), base * (0.26 + rise * 0.5), 0, 0, 7);
      ctx.fill();
    }
    // Layered flames.
    for (const [col, scale, wob] of [['#e4572e', 1, 0], ['#f4842c', 0.72, 2.1], ['#ffd166', 0.44, 4.2]]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      const fh = base * 1.7 * scale * (1 + Math.sin(t * 9 + wob) * 0.14);
      ctx.moveTo(p.x - base * 0.62 * scale, p.y);
      ctx.quadraticCurveTo(p.x - base * 0.2 * scale, p.y - fh * 0.7,
        p.x + Math.sin(t * 7 + wob) * base * 0.16, p.y - fh);
      ctx.quadraticCurveTo(p.x + base * 0.34 * scale, p.y - fh * 0.62, p.x + base * 0.62 * scale, p.y);
      ctx.closePath(); ctx.fill();
    }
    // Health pips.
    const wpx = Math.max(34, base * 1.7);
    ctx.fillStyle = 'rgba(20,12,10,0.65)';
    ctx.fillRect(p.x - wpx / 2, p.y - base * 2.15, wpx, 6);
    ctx.fillStyle = '#ff9e57';
    ctx.fillRect(p.x - wpx / 2 + 1, p.y - base * 2.15 + 1, (wpx - 2) * clamp(fire.hp / 100, 0, 1), 4);
  }
}

export function drawAircraft(ctx, state, x, y, scale, t) {
  const f = state.flight, plane = state.plane;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(f.roll * 0.92);
  const s = scale;
  // Soft shadow blob is drawn by caller; here the airframe, seen from behind-above.
  const wingY = 6 * s, wingSpan = 118 * s;
  ctx.fillStyle = plane.wing;
  ctx.beginPath();  // main wing with tapered tips
  ctx.moveTo(-wingSpan, wingY + 13 * s); ctx.lineTo(-30 * s, wingY - 8 * s);
  ctx.lineTo(30 * s, wingY - 8 * s); ctx.lineTo(wingSpan, wingY + 13 * s);
  ctx.lineTo(wingSpan - 12 * s, wingY + 24 * s); ctx.lineTo(-wingSpan + 12 * s, wingY + 24 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = plane.trim;  // wingtip stripes
  ctx.fillRect(-wingSpan + 4 * s, wingY + 10 * s, 20 * s, 7 * s);
  ctx.fillRect(wingSpan - 24 * s, wingY + 10 * s, 20 * s, 7 * s);
  // Fuselage.
  const body = ctx.createLinearGradient(0, -46 * s, 0, 44 * s);
  body.addColorStop(0, plane.body); body.addColorStop(1, plane.trim);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -52 * s);
  ctx.bezierCurveTo(17 * s, -40 * s, 19 * s, -6 * s, 14 * s, 26 * s);
  ctx.bezierCurveTo(10 * s, 42 * s, 5 * s, 50 * s, 0, 52 * s);
  ctx.bezierCurveTo(-5 * s, 50 * s, -10 * s, 42 * s, -14 * s, 26 * s);
  ctx.bezierCurveTo(-19 * s, -6 * s, -17 * s, -40 * s, 0, -52 * s);
  ctx.fill();
  // Canopy glass with dusk reflection.
  const glass = ctx.createLinearGradient(0, -38 * s, 0, -6 * s);
  glass.addColorStop(0, '#bfe8ff'); glass.addColorStop(0.55, '#2c5f7c'); glass.addColorStop(1, '#17384d');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -20 * s, 10.5 * s, 17 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,120,0.65)';
  ctx.beginPath(); ctx.ellipse(-3.5 * s, -27 * s, 4 * s, 8 * s, -0.4, 0, 7); ctx.fill();
  // Tailplane and fin.
  ctx.fillStyle = plane.wing;
  ctx.beginPath();
  ctx.moveTo(-44 * s, 40 * s); ctx.lineTo(44 * s, 40 * s);
  ctx.lineTo(38 * s, 50 * s); ctx.lineTo(-38 * s, 50 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = plane.trim;
  ctx.beginPath();
  ctx.moveTo(-3 * s, 30 * s); ctx.lineTo(3 * s, 30 * s); ctx.lineTo(5 * s, 52 * s);
  ctx.lineTo(-5 * s, 52 * s); ctx.closePath(); ctx.fill();
  // Propeller blur disc at the nose.
  if (f.throttle > 0.03 || f.speed > 8) {
    ctx.strokeStyle = `rgba(240,240,245,${0.16 + f.throttle * 0.3})`;
    ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.ellipse(0, -53 * s, 34 * s, 7 * s, 0, 0, 7); ctx.stroke();
    const a = t * (14 + f.throttle * 46);
    ctx.strokeStyle = 'rgba(30,30,36,0.75)'; ctx.lineWidth = 4.4 * s;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 33 * s, -53 * s + Math.sin(a) * 6.4 * s);
    ctx.lineTo(-Math.cos(a) * 33 * s, -53 * s - Math.sin(a) * 6.4 * s);
    ctx.stroke();
  }
  // Water bucket slung underneath.
  if (state.mission && state.mission.fires.length) {
    ctx.strokeStyle = 'rgba(40,36,40,0.8)'; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(0, 18 * s); ctx.lineTo(0, 40 * s); ctx.stroke();
    ctx.fillStyle = f.bucket > 4 ? '#2e7fa8' : '#8a6d4b';
    ctx.beginPath();
    ctx.moveTo(-13 * s, 40 * s); ctx.lineTo(13 * s, 40 * s);
    ctx.lineTo(9 * s, 56 * s); ctx.lineTo(-9 * s, 56 * s); ctx.closePath(); ctx.fill();
    if (f.bucket > 4) {
      ctx.fillStyle = 'rgba(160,225,255,0.9)';
      ctx.fillRect(-12 * s, 41 * s, 24 * s, 3.4 * s);
    }
  }
  // Gear legs and wheels.
  if (f.gear) {
    ctx.strokeStyle = '#2b2b31'; ctx.lineWidth = 3.4 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 10 * s, 16 * s); ctx.lineTo(side * 17 * s, 36 * s); ctx.stroke();
      ctx.fillStyle = '#17171c';
      ctx.beginPath(); ctx.ellipse(side * 17 * s, 39 * s, 4.6 * s, 6.4 * s, 0, 0, 7); ctx.fill();
    }
  }
  // Navigation lights: red left, green right, strobing tail.
  const blink = (t % 1.1) < 0.09;
  ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(-wingSpan + 3 * s, wingY + 15 * s, 3.4 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#51ff8a'; ctx.beginPath(); ctx.arc(wingSpan - 3 * s, wingY + 15 * s, 3.4 * s, 0, 7); ctx.fill();
  if (blink) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 52 * s, 4 * s, 0, 7); ctx.fill(); }
  ctx.restore();
}

function drawCockpitFrame(ctx, w, h, state) {
  ctx.fillStyle = '#1d161c';
  ctx.beginPath();  // glareshield
  ctx.moveTo(0, h); ctx.lineTo(0, h * 0.86);
  ctx.quadraticCurveTo(w / 2, h * 0.74, w, h * 0.86);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a1f26';
  ctx.fillRect(0, 0, w, 26);
  ctx.beginPath();  // pillars
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.075, 0); ctx.lineTo(w * 0.028, h * 0.9); ctx.lineTo(0, h * 0.9);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.925, 0); ctx.lineTo(w * 0.972, h * 0.9); ctx.lineTo(w, h * 0.9);
  ctx.closePath(); ctx.fill();
  // Prop arc hint.
  ctx.strokeStyle = `rgba(240,240,245,${0.1 + state.flight.throttle * 0.16})`;
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.ellipse(w / 2, h * 0.66, w * 0.11, h * 0.028, 0, 0, 7); ctx.stroke();
}

export function renderScene(ctx, state, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const dusk = state.mission ? state.mission.dusk : 0.4;
  const pal = palette(dusk);
  const cam = makeCamera(state);
  const project = projector(cam, w, h);
  drawSky(ctx, w, h, pal, dusk, cam, project, t);
  drawTerrain(ctx, w, h, pal, dusk, cam, project);
  drawStrip(ctx, WORLD.runway, pal, dusk, project, t, 'EMBER FIELD');
  drawStrip(ctx, WORLD.mesaStrip, pal, dusk, project, t, 'MESA STRIP');
  drawProps(ctx, state, pal, dusk, project);
  drawFires(ctx, state, project, t);
  drawRings(ctx, state, project, t);
  // Rescue party beacon on the mesa.
  if (state.rescue && !state.rescue.aboard) {
    const p = project(WORLD.mesaStrip.x + 60, WORLD.mesaStrip.elev + 4, WORLD.mesaStrip.z + 90);
    if (p) {
      const pulse = 1 + Math.sin(t * 5) * 0.25;
      ctx.fillStyle = 'rgba(255,110,90,0.95)';
      ctx.beginPath(); ctx.arc(p.x, p.y - 14 * p.s * 0.42, Math.max(3, 7 * p.s * 0.42 * pulse), 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,140,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 34 * p.s * 0.42); ctx.stroke();
      ctx.font = '700 12px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,225,205,0.95)'; ctx.fillText('RESCUE', p.x, p.y - 40 * p.s * 0.42);
    }
  }
  // Water drops and splash particles.
  for (const d of state.drops) {
    const p = project(d.x, d.y, d.z);
    if (!p) continue;
    ctx.fillStyle = 'rgba(140,215,255,0.85)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(2, d.r * p.s * 0.42), Math.max(3, d.r * 1.5 * p.s * 0.42), 0, 0, 7); ctx.fill();
  }
  // Aircraft shadow on the ground.
  const f = state.flight;
  const shadow = project(f.x + 14, terrainHeight(f.x, f.z) + 1, f.z + 8);
  if (shadow && state.camera !== 'cockpit') {
    const agl = f.y - terrainHeight(f.x, f.z);
    ctx.fillStyle = `rgba(20,10,14,${clamp(0.42 - agl / 900, 0.05, 0.42)})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, Math.max(6, 42 * shadow.s * 0.42), Math.max(2, 12 * shadow.s * 0.42), 0, 0, 7);
    ctx.fill();
  }
  if (state.camera === 'cockpit') drawCockpitFrame(ctx, w, h, state);
  else if (state.camera === 'tower') {
    const p = project(f.x, f.y, f.z);
    if (p) drawAircraft(ctx, state, p.x, p.y, clamp(p.s * 0.42, 0.14, 1.5), t);
  } else {
    drawAircraft(ctx, state, w / 2, h * 0.585, 1.06, t);
  }
  // Splash spray when scooping.
  if (f.splash > 0 && state.camera === 'chase') {
    ctx.fillStyle = 'rgba(190,235,255,0.8)';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI - Math.PI / 2;
      const r = 60 + (i % 5) * 16;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * r * 1.7, h * 0.66 + Math.sin(a) * r * 0.4 + 26, 2.6, 0, 7);
      ctx.fill();
    }
  }
  return { cam, project };
}
