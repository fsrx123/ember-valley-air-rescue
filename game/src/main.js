// main.js — Ember Valley Air Rescue: game state, sorties, scoring and the main loop.
import { AIRCRAFT, MISSIONS, UPGRADES, WORLD } from './config.js';
import { scatterProps, terrainHeight } from './terrain.js';
import { newFlight, stepFlight, onStrip, stripFrame, clamp } from './physics.js';
import { renderScene } from './render.js';
import { drawHud, drawTitle, drawBriefing, drawDebrief, drawHangar, drawHelp } from './hud.js';
import { initInput, readFlightInput, consumePressed, clearPressed } from './input.js';
import { ensureAudio, setFlightSound, chime, toggleMute } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const saved = (() => {
  try { return JSON.parse(localStorage.getItem('ember-valley-rescue') || '{}'); }
  catch { return {}; }
})();

const state = {
  screen: 'title',            // title | briefing | flying | debrief | hangar
  showHelp: false, paused: false,
  planeIndex: saved.planeIndex ?? 0,
  plane: AIRCRAFT[saved.planeIndex ?? 0],
  credits: saved.credits ?? 120,
  upgrades: saved.upgrades ?? { engine: 0, wings: 0, tank: 0, armor: 0 },
  completed: saved.completed ?? {},
  mission: MISSIONS[0], rings: [], ringIndex: 0, fires: [], drops: [],
  rescue: null, phase: 'objectives', flight: null, camera: 'chase',
  score: 0, timeLeft: 0, elapsed: 0, toast: null, target: null,
  debrief: null, hangarIndex: 0, finished: false, scenery: scatterProps(),
  rescueTimer: 0, lowFuelWarned: false,
};
state.flight = newFlight(state.plane, state.upgrades);

function persist() {
  try {
    localStorage.setItem('ember-valley-rescue', JSON.stringify({
      planeIndex: state.planeIndex, credits: state.credits,
      upgrades: state.upgrades, completed: state.completed,
    }));
  } catch { /* private mode: play on without saving */ }
}
function toast(text, ms = 3400) { state.toast = { text, until: performance.now() + ms }; }

function startMission(index) {
  state.mission = MISSIONS[clamp(index, 0, MISSIONS.length - 1)];
  state.plane = AIRCRAFT[state.planeIndex];
  state.flight = newFlight(state.plane, state.upgrades);
  state.rings = state.mission.rings.map(([x, y, z]) => ({ x, y, z, done: false }));
  state.ringIndex = 0;
  state.fires = state.mission.fires.map(([x, z]) => ({ x, z, h: terrainHeight(x, z), hp: 100, out: false }));
  state.rescue = (state.mission.kind === 'rescue' || state.mission.kind === 'finale')
    ? { aboard: false, delivered: false } : null;
  state.drops = []; state.phase = 'objectives'; state.score = 0;
  state.timeLeft = state.mission.time; state.elapsed = 0;
  state.finished = false; state.paused = false; state.camera = 'chase';
  state.rescueTimer = 0; state.lowFuelWarned = false;
  state.screen = 'briefing';
  updateTarget();
}

function objectivesDone() {
  return state.rings.every((r) => r.done)
    && state.fires.every((f) => f.out)
    && (!state.rescue || state.rescue.aboard);
}

function updateTarget() {
  const f = state.flight;
  if (state.phase === 'return' || objectivesDone()) {
    state.target = { x: WORLD.runway.x, z: WORLD.runway.z, label: 'EMBER FIELD' };
  } else if (state.fires.some((x) => !x.out) && f.bucket > 8) {
    const fire = state.fires.find((x) => !x.out);
    state.target = { x: fire.x, z: fire.z, label: 'FIRE' };
  } else if (state.ringIndex < state.rings.length && !state.rings[state.ringIndex].done) {
    const r = state.rings[state.ringIndex];
    state.target = { x: r.x, z: r.z, label: `RING ${state.ringIndex + 1}` };
  } else if (state.fires.some((x) => !x.out)) {
    state.target = { x: 0, z: f.z - 400, label: 'RIVER — SCOOP' };
  } else if (state.rescue && !state.rescue.aboard) {
    state.target = { x: WORLD.mesaStrip.x, z: WORLD.mesaStrip.z, label: 'MESA STRIP' };
  } else {
    state.target = { x: WORLD.runway.x, z: WORLD.runway.z, label: 'EMBER FIELD' };
  }
}

function finishSortie(success, note) {
  if (state.finished) return;
  state.finished = true;
  const f = state.flight, m = state.mission;
  const landing = f.touchdown;
  const timeBonus = success ? Math.round(state.timeLeft) * 2 : 0;
  const hullBonus = success ? Math.round(f.hull) : 0;
  const landingBonus = landing ? landing.score * 3 : 0;
  const score = state.score + timeBonus + hullBonus + landingBonus;
  const earned = success ? m.reward + Math.round(score / 12) : Math.round(state.score / 25);
  state.credits += earned;
  const grade = !success ? 'D'
    : score >= 1500 ? 'S' : score >= 1150 ? 'A' : score >= 800 ? 'B' : 'C';
  const ringsDone = state.rings.filter((r) => r.done).length;
  const firesOut = state.fires.filter((x) => x.out).length;
  const parts = [];
  if (state.rings.length) parts.push(`${ringsDone}/${state.rings.length} rings`);
  if (state.fires.length) parts.push(`${firesOut}/${state.fires.length} fires doused`);
  if (state.rescue) parts.push(state.rescue.aboard ? 'climbers brought home' : 'climbers not collected');
  state.debrief = {
    success, grade, score, earned, note,
    objectives: parts.join(' · ') || '—',
    landing: landing ? `${landing.grade} — ${landing.words} (sink ${landing.sink.toFixed(1)} m/s)`
      : 'no landing recorded',
    timeText: `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`
      + ` of ${Math.floor(m.time / 60)}:${String(m.time % 60).padStart(2, '0')}`,
  };
  if (success) {
    const prev = state.completed[m.id];
    if (!prev || score > prev.score) state.completed[m.id] = { grade, score };
    chime('done');
  }
  persist();
  state.screen = 'debrief';
}

function dropWater() {
  const f = state.flight;
  if (f.bucket < 8 || f.onGround) { toast('Bucket is empty — skim the river low to scoop.'); return; }
  const amount = f.bucket; f.bucket = 0;
  state.drops.push({
    x: f.x, y: f.y - 6, z: f.z, vy: -4,
    vx: Math.sin(f.heading) * f.speed * 0.82, vz: Math.cos(f.heading) * f.speed * 0.82,
    r: 12 + amount / 6, amount,
  });
  chime('drop');
}

function updateFlying(dt, t) {
  const f = state.flight, m = state.mission;
  state.elapsed += dt; state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    finishSortie(false, 'The light ran out. The valley keeps its secrets until tomorrow dusk.');
    return;
  }
  const input = readFlightInput();
  const prevTouchdown = f.touchdown;
  stepFlight(f, state.plane, state.upgrades, input, m.wind, dt, t);
  if (f.touchdown && f.touchdown !== prevTouchdown) {
    chime(f.touchdown.score >= 62 ? 'ring' : 'thud');
    toast(`Touchdown: ${f.touchdown.grade} — ${f.touchdown.words} (${f.touchdown.score}/100)`);
    state.score += f.touchdown.score;
  }
  if (consumePressed('Space')) dropWater();
  if (consumePressed('KeyG')) { f.gear = !f.gear; toast(f.gear ? 'Gear down.' : 'Gear up — cleaner, faster.'); }
  if (consumePressed('KeyC')) {
    state.camera = state.camera === 'chase' ? 'cockpit' : state.camera === 'cockpit' ? 'tower' : 'chase';
  }
  if (consumePressed('KeyM')) toast(toggleMute() ? 'Sound off.' : 'Sound on.');
  if (f.fuel / f.fuelMax < 0.2 && !state.lowFuelWarned && !f.onGround) {
    state.lowFuelWarned = true; chime('alarm'); toast('Fuel low — plan the glide home.');
  }
  // Rings: pass within the hoop radius while airborne.
  const ring = state.rings[state.ringIndex];
  if (ring && !f.onGround) {
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (d < 40) {
      ring.done = true; state.ringIndex++;
      const bonus = 150 + Math.max(0, 60 - Math.round(d));
      state.score += bonus; chime('ring');
      toast(`Ring ${state.ringIndex} threaded! +${bonus}`);
    }
  }
  // Water drops fall, drift with wind, and douse fires.
  for (const d of state.drops) {
    d.vy -= 22 * dt; d.x += (d.vx + m.wind * 0.5) * dt;
    d.z += d.vz * dt; d.y += d.vy * dt;
    const ground = terrainHeight(d.x, d.z);
    if (d.y <= ground + 4) {
      d.dead = true;
      for (const fire of state.fires) {
        if (fire.out) continue;
        const dist = Math.hypot(d.x - fire.x, d.z - fire.z);
        if (dist < 130) {
          const hit = clamp(d.amount * (1.25 - dist / 130), 8, 130);
          fire.hp -= hit; state.score += Math.round(hit * 2);
          if (fire.hp <= 0) {
            fire.out = true; state.score += 250; chime('rescue');
            toast('Fire out! The ridge crew sends its thanks. +250');
          } else toast(`Good drop — fire at ${Math.max(0, Math.round(fire.hp))}% strength.`);
        }
      }
    }
  }
  state.drops = state.drops.filter((d) => !d.dead);
  // Rescue pickup: stop on the mesa strip near the beacon.
  if (state.rescue && !state.rescue.aboard && f.onGround && f.speed < 3
      && onStrip(f, WORLD.mesaStrip)) {
    state.rescueTimer += dt;
    if (state.rescueTimer > 1.6) {
      state.rescue.aboard = true; state.score += 300; chime('rescue');
      toast('Climbers aboard, wrapped in blankets. Fly them home. +300', 4200);
    } else toast('Loading the climbers… hold still.', 900);
  } else state.rescueTimer = 0;
  if (state.phase === 'objectives' && objectivesDone()) {
    state.phase = 'return';
    toast('All objectives complete — land at Ember Field and stop on the runway.', 4600);
    chime('rescue');
  }
  // Finish: stopped on the home runway after objectives, or wrecked / stranded.
  if (f.hull <= 0) {
    finishSortie(false, 'The airframe gave up before the valley did. The crew walks home; the plane does not.');
    return;
  }
  if (state.phase === 'return' && f.onGround && f.speed < 2.5 && onStrip(f)) {
    finishSortie(true, state.mission.id === 5
      ? 'Runway lights, a quiet engine, and the whole valley asleep below. That is the job.'
      : 'Another dusk, another safe return. The kettle at Ember Field is already on.');
    return;
  }
  if (f.onGround && f.speed < 1 && f.fuel <= 0 && !onStrip(f)) {
    finishSortie(false, 'Out of fuel and out of runway. A long walk, but a fine sunset for it.');
    return;
  }
  updateTarget();
  setFlightSound(f.throttle, f.speed, true);
}

function updateMenus() {
  if (state.screen === 'title') {
    if (consumePressed('ArrowLeft')) state.planeIndex = (state.planeIndex + 2) % 3;
    if (consumePressed('ArrowRight')) state.planeIndex = (state.planeIndex + 1) % 3;
    state.plane = AIRCRAFT[state.planeIndex];
    if (consumePressed('Enter')) { ensureAudio(); startMission(0); }
  } else if (state.screen === 'briefing') {
    if (consumePressed('Enter')) { ensureAudio(); state.screen = 'flying'; toast(state.mission.brief, 5200); }
  } else if (state.screen === 'debrief') {
    if (consumePressed('KeyR')) startMission(state.mission.id - 1);
    else if (consumePressed('Enter')) state.screen = 'hangar';
  } else if (state.screen === 'hangar') {
    if (consumePressed('ArrowUp')) state.hangarIndex = (state.hangarIndex + 3) % 4;
    if (consumePressed('ArrowDown')) state.hangarIndex = (state.hangarIndex + 1) % 4;
    if (consumePressed('ArrowLeft')) state.planeIndex = (state.planeIndex + 2) % 3;
    if (consumePressed('ArrowRight')) state.planeIndex = (state.planeIndex + 1) % 3;
    state.plane = AIRCRAFT[state.planeIndex];
    if (consumePressed('Enter')) {
      const up = UPGRADES[state.hangarIndex];
      if (state.upgrades[up.id] < up.max && state.credits >= up.cost) {
        state.credits -= up.cost; state.upgrades[up.id]++;
        chime('rescue'); persist();
      } else chime('alarm');
    }
    if (consumePressed('Space')) {
      const next = state.debrief && state.debrief.success
        ? Math.min(5, state.mission.id + 1) : state.mission.id;
      startMission(next - 1);
    }
  }
  if (consumePressed('KeyH')) state.showHelp = !state.showHelp;
  if (consumePressed('Escape')) { state.showHelp = false; state.paused = false; }
  if (state.screen === 'flying' && consumePressed('KeyP')) state.paused = !state.paused;
  persist();
}

// --- Screenshot presets: real game states, posed for the dossier stills. ---
function poseShot(name) {
  const f = () => state.flight;
  if (name === 'cover') {
    startMission(0); state.screen = 'flying';
    state.rings[0].done = true; state.ringIndex = 1;
    Object.assign(f(), { x: -70, y: 258, z: 660, heading: Math.atan2(-350, -410) + 0.24,
      pitch: 0.03, roll: -0.22, speed: 56, throttle: 0.78, gear: false, onGround: false,
      fuel: 82, hull: 100, vy: 1.4 });
    state.score = 420; state.timeLeft = 196; state.elapsed = 44;
  } else if (name === 'bucket') {
    startMission(1); state.screen = 'flying'; state.planeIndex = 1; state.plane = AIRCRAFT[1];
    state.flight = newFlight(state.plane, state.upgrades);
    Object.assign(f(), { x: -790, y: 272, z: -70, heading: Math.atan2(-260, -280) + 0.2,
      pitch: -0.17, roll: 0.26, speed: 49, throttle: 0.66, gear: false, onGround: false,
      fuel: 118, hull: 132, bucket: 140, vy: -1.2 });
    state.score = 610; state.timeLeft = 244; state.elapsed = 86;
  } else if (name === 'night') {
    startMission(4); state.screen = 'flying'; state.camera = 'chase';
    state.rings[0].done = true; state.ringIndex = 1;
    Object.assign(f(), { x: 30, y: 348, z: -680, heading: Math.atan2(270, -520) - 0.2,
      pitch: 0.02, roll: 0.18, speed: 63, throttle: 0.82, gear: false, onGround: false,
      fuel: 74, hull: 96, bucket: 52, vy: 0.8 });
    state.score = 1180; state.timeLeft = 287; state.elapsed = 133;
  } else if (name === 'debrief') {
    startMission(2); state.screen = 'flying';
    Object.assign(f(), { x: 0, y: WORLD.runway.elev + 2.2, z: 1680, heading: Math.PI,
      pitch: 0, roll: 0, speed: 0, throttle: 0, gear: true, onGround: true,
      fuel: 41, hull: 88, vy: 0,
      touchdown: { score: 94, grade: 'S', words: 'butter-smooth', sink: 0.8, onRunway: true } });
    state.rings.forEach((r) => { r.done = true; }); state.ringIndex = state.rings.length;
    if (state.rescue) state.rescue.aboard = true;
    state.phase = 'return'; state.score = 750; state.timeLeft = 118; state.elapsed = 182;
    finishSortie(true, 'Climbers home, kettle on, and a landing the tower applauded.');
  } else if (name === 'title') {
    state.screen = 'title';
    Object.assign(f(), { x: -500, y: 300, z: 500, heading: -0.5, pitch: 0.02, roll: -0.2,
      speed: 54, throttle: 0.7, gear: false, onGround: false });
    state.mission = MISSIONS[1];
  }
  updateTarget();
  clearPressed();
}
if (shotMode) poseShot(shotMode);

initInput(canvas, () => ensureAudio());
canvas.addEventListener('pointerdown', () => ensureAudio());

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const t = now / 1000;
  if (!shotMode) {
    if (state.screen === 'flying' && !state.paused && !state.showHelp) updateFlying(dt, t);
    else { updateMenus(); setFlightSound(0, 0, false); }
    clearPressed();
  }
  // Title backdrop: gentle autopilot circle over the valley.
  if (state.screen === 'title' && !shotMode) {
    const f = state.flight;
    f.heading += dt * 0.07; f.roll = -0.28; f.pitch = 0.02; f.speed = 54; f.throttle = 0.7;
    f.x += Math.sin(f.heading) * f.speed * dt;
    f.z += Math.cos(f.heading) * f.speed * dt;
    f.y = 300 + Math.sin(t * 0.4) * 26;
    if (Math.hypot(f.x, f.z) > 1700) { f.x *= 0.6; f.z *= 0.6; }
    state.mission = MISSIONS[1];
  }
  renderScene(ctx, state, t);
  if (state.screen === 'title') drawTitle(ctx, state, t);
  else if (state.screen === 'briefing') { drawHud(ctx, state, t); drawBriefing(ctx, state); }
  else if (state.screen === 'flying') {
    drawHud(ctx, state, t);
    if (state.paused) {
      ctx.fillStyle = 'rgba(14,8,18,0.55)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '800 40px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff3da'; ctx.fillText('PAUSED — P to resume', canvas.width / 2, canvas.height / 2);
    }
  } else if (state.screen === 'debrief') { drawHud(ctx, state, t); drawDebrief(ctx, state); }
  else if (state.screen === 'hangar') drawHangar(ctx, state);
  if (state.showHelp) drawHelp(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
