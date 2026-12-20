// physics.js — arcade flight model: throttle, stall, wind, ground effect, landing grading.
import { WORLD } from './config.js';
import { terrainHeight, riverDistance } from './terrain.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function newFlight(plane, upgrades) {
  const tank = plane.tank * (1 + 0.25 * upgrades.tank);
  const hull = plane.hull * (1 + 0.3 * upgrades.armor);
  return {
    x: WORLD.runway.x, y: WORLD.runway.elev + 2.2, z: WORLD.runway.z + 250,
    heading: Math.PI, pitch: 0, roll: 0, speed: 0, vy: 0,
    throttle: 0, fuel: tank, fuelMax: tank, hull, hullMax: hull,
    bucket: 0, gear: true, brakes: false, onGround: true, stalled: false,
    airborneOnce: false, touchdown: null, splash: 0,
  };
}

// input: {throttleDelta, pitch, roll, rudder, brakes}
export function stepFlight(f, plane, upgrades, input, wind, dt, time) {
  const engineBoost = 1 + 0.08 * upgrades.engine;
  const wingBoost = 1 + 0.09 * upgrades.wings;
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (f.fuel <= 0) f.throttle = Math.max(0, f.throttle - dt * 0.4);
  f.fuel = Math.max(0, f.fuel - dt * (0.22 + f.throttle * 1.15) * (plane.tank / 110));

  const stallSpeed = 21 / wingBoost;
  const authority = clamp(f.speed / 34, 0.12, 1) * (f.onGround ? 0.25 : 1);
  f.roll += (input.roll * 1.5 * plane.turn * wingBoost - f.roll * 2.1) * dt * (f.onGround ? 0.4 : 1);
  f.roll = clamp(f.roll, -1.25, 1.25);
  f.pitch += (input.pitch * 0.62 - f.pitch * 1.35) * dt * authority * 2.2;
  f.pitch = clamp(f.pitch, -0.62, 0.58);
  if (!f.onGround) {
    f.heading -= (Math.tan(f.roll) * 9.81 / Math.max(f.speed, 18)) * dt
      + input.rudder * 0.22 * dt;
  } else if (f.speed > 4) {
    f.heading -= input.rudder * 0.35 * dt * clamp(f.speed / 20, 0, 1);
  }

  const top = plane.topSpeed * engineBoost;
  const thrust = f.throttle * 15.5 * engineBoost * plane.climb;
  const drag = 0.0038 * f.speed * f.speed + Math.abs(f.roll) * 1.1
    + (f.gear ? 0.5 : 0) + (f.bucket > 0 ? f.bucket / plane.bucket * 0.7 : 0);
  const gravityAlong = -Math.sin(f.pitch) * 9.81 * 0.82;
  f.speed = clamp(f.speed + (thrust - drag + gravityAlong) * dt, 0, top + 26);
  if (f.onGround && input.brakes) f.speed = Math.max(0, f.speed - 13 * dt);
  if (f.onGround && f.throttle < 0.05 && f.speed < 9) f.speed = Math.max(0, f.speed - 4 * dt);

  f.stalled = !f.onGround && f.speed < stallSpeed;
  const liftSink = f.stalled ? -(stallSpeed - f.speed) * 0.55 : 0;
  const groundH = terrainHeight(f.x, f.z);
  const agl = f.y - groundH;
  const groundEffect = agl < 14 && !f.onGround ? (14 - agl) * 0.045 : 0;
  if (f.onGround) {
    f.vy = 0;
    if (f.speed > stallSpeed + 6 && f.pitch > 0.06) {
      f.onGround = false; f.airborneOnce = true; f.vy = f.speed * Math.sin(f.pitch) * 0.5;
    }
  } else {
    const targetVy = f.speed * Math.sin(f.pitch) * 0.86 + liftSink + groundEffect
      + (f.throttle - 0.42) * 3.2 * plane.climb;
    f.vy += (targetVy - f.vy) * Math.min(1, dt * 2.4);
  }

  // Wind: steady crosswind plus gusts that grow with the sortie's wind rating.
  const gust = Math.sin(time * 0.7 + f.z / 300) * wind * 0.35 + Math.sin(time * 2.3) * wind * 0.12;
  const windX = (wind + gust) * 0.55, windZ = gust * 0.3;
  const vx = Math.sin(f.heading) * f.speed * Math.cos(f.pitch) + (f.onGround ? 0 : windX);
  const vz = Math.cos(f.heading) * f.speed * Math.cos(f.pitch) + (f.onGround ? 0 : windZ);
  f.x = clamp(f.x + vx * dt, -WORLD.size / 2, WORLD.size / 2);
  f.z = clamp(f.z + vz * dt, -WORLD.size / 2, WORLD.size / 2);
  f.y += f.vy * dt;
  if (f.y > WORLD.ceiling) { f.y = WORLD.ceiling; f.vy = Math.min(f.vy, 0); }

  // Scooping: skim the river low and slow-ish and the bucket fills.
  f.splash = Math.max(0, f.splash - dt);
  if (!f.onGround && riverDistance(f.x, f.z) < 58 && agl < 16 && f.speed > 24) {
    f.bucket = Math.min(plane.bucket, f.bucket + dt * plane.bucket * 0.55);
    f.splash = 0.25;
    f.speed = Math.max(stallSpeed + 2, f.speed - dt * 2.2);
  }

  const floorY = groundH + 2.2;
  if (f.y <= floorY) {
    const wasAirborne = !f.onGround;
    f.y = floorY;
    if (wasAirborne) {
      f.touchdown = gradeTouchdown(f, groundH);
      const hard = f.vy < -7.5 || Math.abs(f.roll) > 0.5;
      if (hard) f.hull -= Math.min(60, (-f.vy - 4) * 7 + Math.abs(f.roll) * 26);
      if (!f.gear && f.speed > 12) f.hull -= 34;
      f.onGround = true;
    }
    f.vy = 0; f.pitch *= 0.6; f.roll *= 0.55;
    if (f.speed > 26 && groundH > WORLD.runway.elev + 26 && !onStrip(f)) f.hull -= dt * 9;
  }
  return f;
}

export function stripFrame(f, strip) {
  const dx = f.x - strip.x, dz = f.z - strip.z;
  return {
    along: dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading),
    across: dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading),
  };
}
export function onStrip(f, strip = WORLD.runway) {
  const { along, across } = stripFrame(f, strip);
  return Math.abs(along) < strip.length / 2 && Math.abs(across) < strip.width / 2;
}

export function gradeTouchdown(f, groundH) {
  const sink = -f.vy;
  const strips = [WORLD.runway, WORLD.mesaStrip];
  let best = null;
  for (const s of strips) {
    const { along, across } = stripFrame(f, s);
    if (Math.abs(along) < s.length / 2 + 60 && Math.abs(across) < 90) {
      const align = Math.abs(wrapAngle(f.heading - s.heading));
      const align2 = Math.min(align, Math.abs(Math.PI - align));
      best = { strip: s, across, align: align2 };
    }
  }
  let score = 100;
  score -= clamp((sink - 1.2) * 11, 0, 55);
  score -= clamp(Math.abs(f.roll) * 55, 0, 30);
  if (best) {
    score -= clamp(Math.abs(best.across) * 0.55, 0, 22);
    score -= clamp(best.align * 38, 0, 26);
  } else score -= 34;
  if (!f.gear) score -= 30;
  score = Math.round(clamp(score, 0, 100));
  const grade = score >= 90 ? 'S' : score >= 78 ? 'A' : score >= 62 ? 'B' : score >= 42 ? 'C' : 'D';
  const words = { S: 'butter-smooth', A: 'a tidy arrival', B: 'firm but honest',
    C: 'the gear felt that', D: 'more arrival than landing' };
  return { score, grade, words: words[grade], sink, onRunway: !!best, at: performance.now() };
}
