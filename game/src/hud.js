// hud.js — lit instruments, mission panel, minimap and menu/debrief screens.
import { WORLD, AIRCRAFT, MISSIONS, UPGRADES, KEYS_HELP } from './config.js';
import { terrainHeight, riverCenterX } from './terrain.js';
import { drawAircraft } from './render.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(16,12,20,${alpha})`;
  ctx.strokeStyle = 'rgba(255,209,140,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}
function text(ctx, s, x, y, size, color = '#ffe9c9', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function bar(ctx, x, y, w, frac, color, label, value) {
  text(ctx, label, x, y - 4, 11, 'rgba(255,233,201,0.85)');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 9, 4); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, w * clamp(frac, 0, 1), 9, 4); ctx.fill(); }
  text(ctx, value, x + w + 8, y + 9, 11.5, '#ffe9c9');
}

function gauge(ctx, cx, cy, r, frac, label, value, color) {
  ctx.fillStyle = 'rgba(12,10,16,0.78)';
  ctx.strokeStyle = 'rgba(255,209,140,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,240,215,0.75)'; ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#ffd98c'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill();
  text(ctx, value, cx, cy + r * 0.52, r * 0.34, '#fff3da', 'center', 800);
  text(ctx, label, cx, cy + r * 0.78, 10.5, 'rgba(255,233,201,0.8)', 'center', 700);
}

function compass(ctx, w, heading) {
  const cx = w / 2, y = 34, width = 430;
  panel(ctx, cx - width / 2, 12, width, 42, 0.55);
  const deg = ((180 - heading * 180 / Math.PI) % 360 + 360) % 360;  // north is -z
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - width / 2 + 6, 14, width - 12, 38); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const world = ((Math.round(deg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (world - deg + ((deg - world + 540) % 360) - 180 + (world - deg)) * 0 + d * 3.4
      - ((deg % 5) * 3.4);
    ctx.strokeStyle = 'rgba(255,240,215,0.8)'; ctx.lineWidth = world % 45 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x, world % 45 === 0 ? 30 : 25); ctx.stroke();
    if (names[world] !== undefined) text(ctx, names[world], x, 47, 14, '#ffe9c9', 'center', 800);
    else if (world % 30 === 0) text(ctx, String(world / 10), x, 47, 11, 'rgba(255,233,201,0.7)', 'center', 700);
  }
  ctx.restore();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath(); ctx.moveTo(cx - 7, 12); ctx.lineTo(cx + 7, 12); ctx.lineTo(cx, 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(16,12,20,0.85)'; ctx.fillRect(cx + width / 2 - 62, 16, 56, 34);
  text(ctx, `${String(Math.round(deg)).padStart(3, '0')}°`, cx + width / 2 - 34, 40, 15, '#ffd98c', 'center', 800);
}

function attitude(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-roll);
  const py = pitch * r * 1.15;
  ctx.fillStyle = '#3d7ea6'; ctx.fillRect(-r * 1.6, -r * 1.6 + py, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a3b'; ctx.fillRect(-r * 1.6, py, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff3da'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, py); ctx.lineTo(r * 1.6, py); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,243,218,0.75)';
  for (const d of [-0.35, -0.18, 0.18, 0.35]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.32, py + d * r * 1.15);
    ctx.lineTo(r * 0.32, py + d * r * 1.15); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,209,140,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx - r * 0.1, cy + r * 0.12);
  ctx.moveTo(cx + r * 0.55, cy); ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.1, cy + r * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fill();
  text(ctx, 'ATTITUDE', cx, cy + r + 15, 10.5, 'rgba(255,233,201,0.8)', 'center', 700);
}

function minimap(ctx, state, x, y, size) {
  panel(ctx, x, y, size, size + 24, 0.6);
  text(ctx, 'EMBER VALLEY', x + size / 2, y + 17, 11.5, '#ffd98c', 'center', 800);
  const map = (wx, wz) => [x + 10 + (wx / WORLD.size + 0.5) * (size - 20),
    y + 26 + (wz / WORLD.size + 0.5) * (size - 34)];
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 8, y + 24, size - 16, size - 30); ctx.clip();
  ctx.fillStyle = 'rgba(146,96,64,0.55)'; ctx.fillRect(x + 8, y + 24, size - 16, size - 30);
  ctx.strokeStyle = 'rgba(96,190,225,0.95)'; ctx.lineWidth = 3.4; ctx.beginPath();
  for (let z = -2600; z <= 2600; z += 160) {
    const [mx, my] = map(riverCenterX(z), z);
    z === -2600 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  }
  ctx.stroke();
  for (const [strip, col] of [[WORLD.runway, '#f5f5f0'], [WORLD.mesaStrip, '#ffd166']]) {
    const [mx, my] = map(strip.x, strip.z);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(-strip.heading);
    ctx.fillStyle = col; ctx.fillRect(-2.4, -11, 4.8, 22); ctx.restore();
  }
  for (const fire of state.fires) {
    if (fire.out) continue;
    const [mx, my] = map(fire.x, fire.z);
    ctx.fillStyle = '#ff7a3c'; ctx.beginPath(); ctx.arc(mx, my, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(mx, my, 2.4, 0, 7); ctx.fill();
  }
  state.rings.forEach((ring, i) => {
    if (ring.done) return;
    const [mx, my] = map(ring.x, ring.z);
    ctx.strokeStyle = i === state.ringIndex ? '#ffd166' : 'rgba(150,220,255,0.8)';
    ctx.lineWidth = i === state.ringIndex ? 2.6 : 1.6;
    ctx.beginPath(); ctx.arc(mx, my, i === state.ringIndex ? 6 : 4.4, 0, 7); ctx.stroke();
  });
  if (state.rescue && !state.rescue.aboard) {
    const [mx, my] = map(WORLD.mesaStrip.x + 60, WORLD.mesaStrip.z + 90);
    ctx.fillStyle = '#ff6e5a'; ctx.beginPath(); ctx.arc(mx, my, 4.6, 0, 7); ctx.fill();
  }
  const f = state.flight, [px, py] = map(f.x, f.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(Math.sin(f.heading), -Math.cos(f.heading)));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.4, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.4, 6);
  ctx.closePath(); ctx.fill(); ctx.restore();
  text(ctx, 'N', x + size - 16, y + 38, 11, '#ffe9c9', 'center', 800);
  ctx.restore();
}

export function objectiveText(state) {
  const m = state.mission;
  if (!m) return '';
  const ringsLeft = state.rings.filter((r) => !r.done).length;
  const firesLeft = state.fires.filter((f) => !f.out).length;
  if (state.phase === 'return') return 'All objectives done — approach Ember Field from the north, land heading south, and stop on the runway.';
  if (firesLeft && ringsLeft) return `Douse ${firesLeft} fire${firesLeft > 1 ? 's' : ''} · fly ${ringsLeft} ring${ringsLeft > 1 ? 's' : ''} · then land home.`;
  if (firesLeft) return state.flight.bucket > 8
    ? `Bucket full — drop on a fire with SPACE (${firesLeft} burning).`
    : `Scoop water low over the river, then douse ${firesLeft} fire${firesLeft > 1 ? 's' : ''}.`;
  if (state.rescue && !state.rescue.aboard && !ringsLeft)
    return 'Land on the Mesa Strip, stop beside the beacon, then fly home.';
  if (ringsLeft) return `Fly through ring ${state.ringIndex + 1} of ${state.rings.length} (gold ring).`;
  return 'Approach from the north, land heading south, stop on the runway.';
}

export function drawHud(ctx, state, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height, f = state.flight;
  compass(ctx, w, f.heading);
  // Mission panel, top-left.
  panel(ctx, 18, 14, 348, 118);
  text(ctx, `SORTIE ${state.mission.id} · ${state.mission.name.toUpperCase()}`, 34, 40, 15, '#ffd98c', 'left', 800);
  const mins = Math.max(0, Math.floor(state.timeLeft / 60)), secs = Math.max(0, Math.floor(state.timeLeft % 60));
  text(ctx, `⏱ ${mins}:${String(secs).padStart(2, '0')}`, 350, 40, 15,
    state.timeLeft < 45 ? '#ff8a7a' : '#ffe9c9', 'right', 800);
  wrapText(ctx, objectiveText(state), 34, 64, 316, 14.5, 19, '#fff3da');
  text(ctx, `SCORE ${state.score}   CREDITS ¢${state.credits}`, 34, 118, 13, 'rgba(255,233,201,0.9)', 'left', 700);
  minimap(ctx, state, w - 196, 14, 178);
  // Instruments, bottom centre.
  const baseY = h - 86;
  panel(ctx, w / 2 - 356, h - 158, 712, 144, 0.5);
  gauge(ctx, w / 2 - 272, baseY, 52, f.speed / 110, 'SPEED m/s', String(Math.round(f.speed)), '#7ce0ff');
  attitude(ctx, w / 2 - 128, baseY - 4, 52, f.pitch, f.roll);
  gauge(ctx, w / 2 + 24, baseY, 52, f.y / 700, 'ALTITUDE m', String(Math.round(f.y)), '#ffd166');
  const agl = Math.max(0, f.y - terrainHeight(f.x, f.z));
  gauge(ctx, w / 2 + 168, baseY, 52, (f.vy + 12) / 24, 'CLIMB m/s',
    (f.vy >= 0 ? '+' : '') + f.vy.toFixed(1), f.vy < -5 ? '#ff8a7a' : '#9dff9d');
  // Right-hand bars inside the instrument panel.
  const bx = w / 2 + 248;
  bar(ctx, bx, h - 132, 62, f.throttle, '#ffb454', 'THROTTLE', `${Math.round(f.throttle * 100)}%`);
  bar(ctx, bx, h - 100, 62, f.fuel / f.fuelMax, f.fuel / f.fuelMax < 0.22 ? '#ff8a7a' : '#ffd166',
    'FUEL', `${Math.round(f.fuel)}`);
  bar(ctx, bx, h - 68, 62, f.hull / f.hullMax, f.hull / f.hullMax < 0.35 ? '#ff8a7a' : '#9dff9d',
    'HULL', `${Math.round(f.hull)}`);
  if (state.mission.fires.length) {
    bar(ctx, bx, h - 36, 62, f.bucket / state.plane.bucket, '#6ecbff', 'BUCKET',
      `${Math.round(f.bucket)}`);
  }
  text(ctx, `AGL ${Math.round(agl)} m`, w / 2 - 272, h - 20, 12, 'rgba(255,233,201,0.9)', 'center', 700);
  text(ctx, f.gear ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP', w / 2 + 24, h - 20, 12.5,
    f.gear ? '#9dff9d' : '#ffd166', 'center', 800);
  text(ctx, state.camera.toUpperCase() + ' CAM · C', w / 2 + 168, h - 20, 12,
    'rgba(255,233,201,0.9)', 'center', 700);
  // Target direction arrow.
  const target = state.target;
  if (target && !f.onGround) {
    const bearing = Math.atan2(target.x - f.x, target.z - f.z);
    let rel = bearing - f.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const dist = Math.hypot(target.x - f.x, target.z - f.z);
    ctx.save(); ctx.translate(w / 2, 92); ctx.rotate(rel);
    ctx.fillStyle = 'rgba(255,209,102,0.95)';
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9, 8); ctx.lineTo(0, 3); ctx.lineTo(-9, 8);
    ctx.closePath(); ctx.fill(); ctx.restore();
    text(ctx, `${target.label} · ${Math.round(dist)} m`, w / 2, 128, 13, '#ffd98c', 'center', 800);
  }
  // Warnings and toast messages.
  const warn = f.stalled ? '⚠ STALL — nose down, add power'
    : f.fuel <= 0 ? '⚠ FUEL EMPTY — glide for the runway'
    : f.hull / f.hullMax < 0.3 ? '⚠ HULL CRITICAL — land gently'
    : (!f.gear && agl < 60 && f.vy < -1) ? '⚠ GEAR UP — press G' : '';
  if (warn && (t % 1) < 0.72) {
    panel(ctx, w / 2 - 230, 140, 460, 38, 0.66);
    text(ctx, warn, w / 2, 165, 16.5, '#ffb0a0', 'center', 800);
  }
  if (state.toast && performance.now() < state.toast.until) {
    panel(ctx, w / 2 - 300, h - 214, 600, 40, 0.66);
    text(ctx, state.toast.text, w / 2, h - 188, 16, '#fff3da', 'center', 700);
  }
  if (f.onGround && !state.finished) {
    text(ctx, f.speed < 2
      ? 'Throttle up with W, steer with Q/E, lift off gently with ↓'
      : 'Keep her straight — ease back (↓) past 28 m/s',
      w / 2, h - 176, 14.5, 'rgba(255,243,218,0.92)', 'center', 700);
  }
}

export function wrapText(ctx, s, x, y, maxW, size, lineH, color) {
  ctx.font = `600 ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = 'left';
  const words = s.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, yy); line = ''; yy += lineH;
    }
    line += word + ' ';
  }
  if (line) ctx.fillText(line.trim(), x, yy);
  return yy;
}

export function drawTitle(ctx, state, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(20,10,26,0.25)'); grad.addColorStop(1, 'rgba(20,10,26,0.72)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  text(ctx, 'EMBER VALLEY', w / 2, 118, 76, '#fff3da', 'center', 900);
  text(ctx, 'A I R   R E S C U E', w / 2, 164, 30, '#ffb454', 'center', 800);
  text(ctx, 'Five dusk sorties over a canyon river: rings, wildfires, a mesa rescue and one long ember night.',
    w / 2, 198, 16.5, 'rgba(255,243,218,0.92)', 'center', 600);
  // Aircraft cards.
  AIRCRAFT.forEach((plane, i) => {
    const x = w / 2 - 470 + i * 322, y = 226, cw = 296, ch = 266;
    const sel = state.planeIndex === i;
    panel(ctx, x, y, cw, ch, sel ? 0.82 : 0.58);
    if (sel) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 12); ctx.stroke(); }
    const fake = { flight: { roll: Math.sin(t * 0.9 + i) * 0.16, throttle: 0.55, speed: 40, gear: true, bucket: plane.bucket * 0.7 },
      plane, mission: { fires: [1] } };
    drawAircraft(ctx, fake, x + cw / 2, y + 86, 0.92, t + i);
    text(ctx, plane.name, x + cw / 2, y + 168, 21, '#fff3da', 'center', 800);
    text(ctx, plane.role.toUpperCase(), x + cw / 2, y + 190, 12, '#ffb454', 'center', 800);
    wrapText(ctx, plane.blurb, x + 24, y + 210, cw - 48, 13.5, 17, 'rgba(255,243,218,0.9)');
    text(ctx, `SPD ${plane.topSpeed} · TANK ${plane.tank} · HULL ${plane.hull}`,
      x + cw / 2, y + ch - 12, 12, 'rgba(255,233,201,0.85)', 'center', 700);
  });
  text(ctx, '← → choose aircraft      ENTER  fly sortie 1      H  controls',
    w / 2, 536, 17, '#ffd98c', 'center', 800);
  // Sortie list.
  panel(ctx, w / 2 - 470, 560, 940, 128, 0.6);
  MISSIONS.forEach((m, i) => {
    const x = w / 2 - 446 + i * 188;
    const done = state.completed[m.id];
    text(ctx, `${m.id}. ${m.name}`, x, 592, 13.5, done ? '#9dff9d' : '#ffe9c9', 'left', 800);
    text(ctx, done ? `best ${done.grade} · ${done.score}` : `reward ¢${m.reward}`,
      x, 614, 12, 'rgba(255,233,201,0.8)', 'left', 600);
    text(ctx, ['rings', 'fires', 'rescue', 'slalom', 'finale'][i], x, 634, 12,
      'rgba(255,180,84,0.9)', 'left', 700);
  });
  text(ctx, `Credits ¢${state.credits} · upgrades carry between sorties · progress saves on this device`,
    w / 2, 668, 13, 'rgba(255,233,201,0.85)', 'center', 600);
}

export function drawBriefing(ctx, state) {
  const w = ctx.canvas.width, h = ctx.canvas.height, m = state.mission;
  ctx.fillStyle = 'rgba(14,8,18,0.55)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 400, 120, 800, 430, 0.88);
  text(ctx, `SORTIE ${m.id} OF 5`, w / 2, 172, 15, '#ffb454', 'center', 800);
  text(ctx, m.name, w / 2, 216, 42, '#fff3da', 'center', 900);
  wrapText(ctx, m.brief, w / 2 - 330, 262, 660, 17.5, 25, '#fff3da');
  const rows = [
    ['Aircraft', `${state.plane.name} (${state.plane.role})`],
    ['Time limit', `${Math.floor(m.time / 60)}:${String(m.time % 60).padStart(2, '0')}`],
    ['Wind', m.wind < 3 ? 'light valley breeze' : m.wind < 6 ? 'fresh crosswind' : 'gusting storm front'],
    ['Reward', `¢${m.reward} plus landing and speed bonuses`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, w / 2 - 330, 348 + i * 34, 15.5, 'rgba(255,209,140,0.9)', 'left', 700);
    text(ctx, v, w / 2 - 120, 348 + i * 34, 15.5, '#fff3da', 'left', 600);
  });
  text(ctx, 'ENTER  take off', w / 2, 522, 19, '#ffd98c', 'center', 800);
}

export function drawDebrief(ctx, state) {
  const w = ctx.canvas.width, h = ctx.canvas.height, d = state.debrief;
  ctx.fillStyle = 'rgba(14,8,18,0.58)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 390, 86, 780, 548, 0.9);
  text(ctx, d.success ? 'SORTIE COMPLETE' : 'SORTIE OVER', w / 2, 140, 17, '#ffb454', 'center', 800);
  text(ctx, state.mission.name, w / 2, 184, 38, '#fff3da', 'center', 900);
  // Big grade stamp.
  ctx.save(); ctx.translate(w / 2 + 302, 248); ctx.rotate(0.16);
  ctx.strokeStyle = d.grade === 'S' || d.grade === 'A' ? '#9dff9d' : '#ffd166'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, 7); ctx.stroke();
  text(ctx, d.grade, 0, 24, 62, d.grade === 'S' || d.grade === 'A' ? '#9dff9d' : '#ffd166', 'center', 900);
  ctx.restore();
  const lines = [
    ['Objectives', d.objectives],
    ['Landing', d.landing],
    ['Hull remaining', `${Math.round(state.flight.hull)} / ${Math.round(state.flight.hullMax)}`],
    ['Fuel remaining', `${Math.round(state.flight.fuel)}`],
    ['Time', d.timeText],
    ['Score', String(d.score)],
    ['Credits earned', `¢${d.earned}  (balance ¢${state.credits})`],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, w / 2 - 330, 244 + i * 38, 16, 'rgba(255,209,140,0.92)', 'left', 700);
    text(ctx, v, w / 2 - 60, 244 + i * 38, 16, '#fff3da', 'left', 600);
  });
  if (d.note) wrapText(ctx, d.note, w / 2 - 330, 526, 660, 15, 21, 'rgba(255,243,218,0.9)');
  text(ctx, state.mission.id < 5 && d.success
    ? 'ENTER  hangar & next sortie      R  refly this sortie'
    : 'ENTER  back to hangar      R  refly this sortie',
    w / 2, 606, 16.5, '#ffd98c', 'center', 800);
}

export function drawHangar(ctx, state) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.fillStyle = 'rgba(14,8,18,0.6)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 430, 104, 860, 500, 0.9);
  text(ctx, 'EMBER FIELD HANGAR', w / 2, 156, 30, '#fff3da', 'center', 900);
  text(ctx, `Credits ¢${state.credits} · flying the ${state.plane.name} · next: sortie ${Math.min(5, state.mission.id + (state.debrief?.success ? 1 : 0))}`,
    w / 2, 188, 15.5, 'rgba(255,233,201,0.92)', 'center', 600);
  UPGRADES.forEach((up, i) => {
    const y = 232 + i * 82, level = state.upgrades[up.id];
    const sel = state.hangarIndex === i;
    if (sel) { ctx.fillStyle = 'rgba(255,209,102,0.13)';
      ctx.beginPath(); ctx.roundRect(w / 2 - 380, y - 30, 760, 68, 10); ctx.fill(); }
    text(ctx, `${i + 1}. ${up.name}`, w / 2 - 350, y, 19, sel ? '#ffd98c' : '#fff3da', 'left', 800);
    text(ctx, up.blurb, w / 2 - 350, y + 24, 13.5, 'rgba(255,243,218,0.85)', 'left', 600);
    for (let p = 0; p < up.max; p++) {
      ctx.fillStyle = p < level ? '#ffb454' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.roundRect(w / 2 + 96 + p * 34, y - 16, 26, 14, 4); ctx.fill();
    }
    text(ctx, level >= up.max ? 'MAX' : `¢${up.cost}`, w / 2 + 350, y, 17,
      level >= up.max ? '#9dff9d' : state.credits >= up.cost ? '#ffd98c' : '#ff8a7a', 'right', 800);
  });
  text(ctx, '↑ ↓ choose · ENTER buy · SPACE launch next sortie · ← → change aircraft',
    w / 2, 578, 15.5, '#ffd98c', 'center', 800);
}

export function drawHelp(ctx) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.fillStyle = 'rgba(14,8,18,0.66)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 360, 92, 720, 536, 0.92);
  text(ctx, 'HOW TO FLY', w / 2, 146, 30, '#fff3da', 'center', 900);
  KEYS_HELP.forEach(([k, v], i) => {
    const y = 192 + i * 34;
    text(ctx, k, w / 2 - 300, y, 15.5, '#ffd98c', 'left', 800);
    text(ctx, v, w / 2 - 40, y, 15.5, '#fff3da', 'left', 600);
  });
  wrapText(ctx, 'Watch the stall: below about 21 m/s the wing quits. Scoop water by skimming the river, ' +
    'drop it upwind of a fire, and land slow, flat and centred for an S-grade arrival.',
    w / 2 - 300, 576, 600, 14.5, 20, 'rgba(255,243,218,0.9)');
  text(ctx, 'H or ESC  close', w / 2, 612, 15, '#ffd98c', 'center', 800);
}
